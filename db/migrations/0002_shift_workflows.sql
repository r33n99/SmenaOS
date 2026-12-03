-- Portable PostgreSQL migration. Identity and tenant context are owned by SmenaOS.
-- All cash mutations go through checked, transactional commands. Raw writes would
-- otherwise allow stale close totals, edits to closed shifts and forged identities.
revoke insert, update, delete on public.shifts, public.sales, public.expenses from smena_app;
revoke insert, update, delete on public.business_members, public.member_locations, public.business_invitations from smena_app;
revoke update on public.businesses from smena_app;
grant update(name) on public.businesses to smena_app;
revoke insert, update, delete on public.sale_items, public.inventory_movements, public.products, public.location_products from smena_app;
-- BYPASSRLS does not grant table privileges. Backend maintenance still needs
-- explicit grants; the application itself always uses the user's session.
grant select, insert, update, delete on all tables in schema public to smena_admin;
alter table public.sales add column notes text check (char_length(notes) <= 500);
alter table public.business_invitations add column location_id uuid;
alter table public.business_invitations add foreign key (location_id, business_id) references public.locations(id, business_id);
create unique index shifts_one_open_per_location on public.shifts(business_id, location_id) where status = 'OPEN';

create function private.create_workspace(p_name text, p_location text, p_currency public.currency_code)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_business uuid; v_user uuid := private.current_user_id();
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if char_length(trim(p_name)) not between 2 and 120 or char_length(trim(p_location)) not between 2 and 120 or p_currency is null then raise exception 'INVALID_INPUT'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  if exists(select 1 from public.business_members where user_id = v_user and is_active) then raise exception 'ALREADY_MEMBER'; end if;
  insert into public.businesses(name, currency, created_by) values(trim(p_name), p_currency, v_user) returning id into v_business;
  insert into public.business_members(business_id, user_id, role) values(v_business, v_user, 'OWNER');
  insert into public.locations(business_id, name) values(v_business, trim(p_location));
  return v_business;
end;
$$;
create function public.create_workspace(p_name text, p_location text, p_currency public.currency_code)
returns uuid language sql security invoker set search_path = '' as $$ select private.create_workspace(p_name, p_location, p_currency); $$;

create function private.shift_command(p_business uuid, p_action text, p_payload jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_member public.business_members; v_shift public.shifts; v_amount numeric(14,2);
  v_method public.payment_method; v_key uuid; v_id uuid; v_expected numeric;
  v_previous record; v_location uuid; v_notes text;
begin
  select * into v_member from public.business_members where business_id = p_business and user_id = private.current_user_id() and is_active for update;
  if not found then raise exception 'ACCESS_DENIED'; end if;
  if p_action not in ('open', 'sale', 'expense', 'close') or p_action is null then raise exception 'INVALID_INPUT'; end if;
  if coalesce(p_payload->>'amount', '') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$' then raise exception 'INVALID_AMOUNT'; end if;
  v_amount := (p_payload->>'amount')::numeric;
  v_notes := nullif(trim(p_payload->>'notes'), '');
  if char_length(v_notes) > 500 then raise exception 'INVALID_INPUT'; end if;
  if p_action = 'open' then
    v_location := (p_payload->>'location_id')::uuid;
    if not private.can_access_location(p_business, v_location) or not exists(select 1 from public.locations where id = v_location and business_id = p_business and is_active) then raise exception 'ACCESS_DENIED'; end if;
    insert into public.shifts(business_id, location_id, employee_member_id, opening_cash)
      values(p_business, v_location, v_member.id, v_amount) returning id into v_id;
    return v_id;
  end if;
  -- Sale/expense and close acquire the same lock: nothing can be recorded after
  -- the closing balance has been calculated, even with concurrent requests.
  select * into v_shift from public.shifts where id = (p_payload->>'shift_id')::uuid and business_id = p_business for update;
  if not found or not private.can_access_location(p_business, v_shift.location_id) then raise exception 'ACCESS_DENIED'; end if;
  if v_shift.employee_member_id <> v_member.id and not (p_action = 'close' and v_member.role in ('OWNER','MANAGER')) then raise exception 'ACCESS_DENIED'; end if;
  if p_action in ('sale', 'expense') then
    if v_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;
    v_method := (p_payload->>'payment_method')::public.payment_method;
    v_key := (p_payload->>'idempotency_key')::uuid;
    if v_key is null or v_method is null or (p_action = 'expense' and v_method = 'OTHER') then raise exception 'INVALID_INPUT'; end if;
    if p_action = 'sale' then
      select id, shift_id, total_amount as amount, payment_method, notes into v_previous from public.sales where business_id = p_business and idempotency_key = v_key;
    else
      select id, shift_id, amount, payment_method, title as notes into v_previous from public.expenses where business_id = p_business and idempotency_key = v_key;
    end if;
    if found then
      if v_previous.shift_id <> v_shift.id or v_previous.amount <> v_amount or v_previous.payment_method <> v_method or v_previous.notes is distinct from v_notes then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
      return v_previous.id;
    end if;
  end if;
  if v_shift.status <> 'OPEN' then raise exception 'SHIFT_CLOSED'; end if;
  if p_action = 'sale' then
    insert into public.sales(business_id, shift_id, location_id, employee_member_id, total_amount, payment_method, idempotency_key, notes)
      values(p_business, v_shift.id, v_shift.location_id, v_member.id, v_amount, v_method, v_key, v_notes) returning id into v_id;
  elsif p_action = 'expense' then
    if v_notes is null or char_length(v_notes) > 160 then raise exception 'INVALID_INPUT'; end if;
    if v_method = 'CASH' then
      select v_shift.opening_cash + coalesce((select sum(total_amount) from public.sales where shift_id = v_shift.id and payment_method = 'CASH'),0)
        - coalesce((select sum(amount) from public.expenses where shift_id = v_shift.id and payment_method = 'CASH'),0) into v_expected;
      if v_amount > v_expected then raise exception 'INSUFFICIENT_CASH'; end if;
    end if;
    insert into public.expenses(business_id, shift_id, location_id, employee_member_id, amount, payment_method, idempotency_key, title)
      values(p_business, v_shift.id, v_shift.location_id, v_member.id, v_amount, v_method, v_key, v_notes) returning id into v_id;
  else
    select v_shift.opening_cash + coalesce((select sum(total_amount) from public.sales where shift_id = v_shift.id and payment_method = 'CASH'),0)
      - coalesce((select sum(amount) from public.expenses where shift_id = v_shift.id and payment_method = 'CASH'),0) into v_expected;
    if v_expected <> v_amount and v_notes is null then raise exception 'DIFFERENCE_NOTE_REQUIRED'; end if;
    update public.shifts set status = 'CLOSED', closed_at = now(), expected_cash = v_expected, actual_cash = v_amount,
      difference = v_amount - v_expected, notes = v_notes where id = v_shift.id;
    v_id := v_shift.id;
  end if;
  return v_id;
end;
$$;
create function public.shift_command(p_business uuid, p_action text, p_payload jsonb)
returns uuid language sql security invoker set search_path = '' as $$ select private.shift_command(p_business, p_action, p_payload); $$;

create function private.invite_employee(p_business uuid, p_email text, p_location uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_member uuid; v_token uuid := gen_random_uuid();
begin
  select id into v_member from public.business_members where business_id = p_business and user_id = private.current_user_id() and role = 'OWNER' and is_active;
  if not found then raise exception 'ACCESS_DENIED'; end if;
  if not exists(select 1 from public.locations where id = p_location and business_id = p_business and is_active) then raise exception 'ACCESS_DENIED'; end if;
  if p_email is null or char_length(p_email) > 254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'INVALID_INPUT'; end if;
  insert into public.business_invitations(business_id, email, role, token_hash, invited_by, expires_at, location_id)
    values(p_business, lower(trim(p_email)), 'EMPLOYEE', encode(extensions.digest(v_token::text, 'sha256'), 'hex'), v_member, now() + interval '7 days', p_location);
  return v_token;
end;
$$;
create function public.invite_employee(p_business uuid, p_email text, p_location uuid)
returns uuid language sql security invoker set search_path = '' as $$ select private.invite_employee(p_business, p_email, p_location); $$;

create function private.accept_invitation(p_token uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_invite public.business_invitations; v_member uuid; v_email text;
begin
  if private.current_user_id() is null then raise exception 'AUTH_REQUIRED'; end if;
  select email into v_email from identity.users where id = private.current_user_id() and email_verified = true;
  if v_email is null then raise exception 'EMAIL_NOT_CONFIRMED'; end if;
  select * into v_invite from public.business_invitations where token_hash = encode(extensions.digest(p_token::text, 'sha256'),'hex') for update;
  if not found or v_invite.accepted_at is not null or v_invite.expires_at <= now() or lower(v_email) <> v_invite.email then raise exception 'INVALID_INVITATION'; end if;
  if not exists(select 1 from public.locations where id = v_invite.location_id and business_id = v_invite.business_id and is_active) then raise exception 'INVALID_INVITATION'; end if;
  if not exists(select 1 from public.business_members where id = v_invite.invited_by and business_id = v_invite.business_id and role = 'OWNER' and is_active) then raise exception 'INVALID_INVITATION'; end if;
  insert into public.business_members(business_id, user_id, role) values(v_invite.business_id, private.current_user_id(), v_invite.role)
    on conflict (business_id, user_id) do nothing;
  select id into v_member from public.business_members where business_id = v_invite.business_id and user_id = private.current_user_id() and is_active;
  if v_member is null then raise exception 'ACCESS_DENIED'; end if;
  insert into public.member_locations(business_id, member_id, location_id) values(v_invite.business_id, v_member, v_invite.location_id) on conflict do nothing;
  update public.business_invitations set accepted_at = now() where id = v_invite.id;
  return v_invite.business_id;
end;
$$;
create function public.accept_invitation(p_token uuid)
returns uuid language sql security invoker set search_path = '' as $$ select private.accept_invitation(p_token); $$;

-- Aggregate in SQL rather than fetching an unbounded transaction history.
create function public.shift_report(p_business uuid, p_from timestamptz, p_to timestamptz, p_location uuid default null)
returns table(id uuid, location_id uuid, employee_member_id uuid, status public.shift_status, opened_at timestamptz, closed_at timestamptz,
  opening_cash numeric, expected_cash numeric, actual_cash numeric, difference numeric, notes text, revenue numeric, cash_sales numeric, card_sales numeric, other_sales numeric, expenses numeric, cash_expenses numeric, sale_count bigint)
language sql stable security invoker set search_path = '' as $$
  select s.id, s.location_id, s.employee_member_id, s.status, s.opened_at, s.closed_at, s.opening_cash, s.expected_cash, s.actual_cash, s.difference, s.notes,
    coalesce(sa.revenue,0), coalesce(sa.cash_sales,0), coalesce(sa.card_sales,0), coalesce(sa.other_sales,0), coalesce(ex.expenses,0), coalesce(ex.cash_expenses,0), coalesce(sa.sale_count,0)
  from public.shifts s
  left join lateral (select sum(total_amount) revenue, sum(total_amount) filter(where payment_method = 'CASH') cash_sales,
    sum(total_amount) filter(where payment_method = 'CARD') card_sales, sum(total_amount) filter(where payment_method = 'OTHER') other_sales, count(*) sale_count from public.sales where shift_id = s.id and business_id = p_business) sa on true
  left join lateral (select sum(amount) expenses, sum(amount) filter(where payment_method = 'CASH') cash_expenses from public.expenses where shift_id = s.id and business_id = p_business) ex on true
  where s.business_id = p_business and s.opened_at >= p_from and s.opened_at < p_to and (p_location is null or s.location_id = p_location)
  order by s.opened_at desc, s.id desc;
$$;

revoke all on function private.create_workspace(text,text,public.currency_code), public.create_workspace(text,text,public.currency_code),
  private.shift_command(uuid,text,jsonb), public.shift_command(uuid,text,jsonb), private.invite_employee(uuid,text,uuid), public.invite_employee(uuid,text,uuid),
  private.accept_invitation(uuid), public.accept_invitation(uuid), public.shift_report(uuid,timestamptz,timestamptz,uuid) from public, smena_anon, smena_app;
grant execute on function private.create_workspace(text,text,public.currency_code), public.create_workspace(text,text,public.currency_code),
  private.shift_command(uuid,text,jsonb), public.shift_command(uuid,text,jsonb), private.invite_employee(uuid,text,uuid), public.invite_employee(uuid,text,uuid),
  private.accept_invitation(uuid), public.accept_invitation(uuid), public.shift_report(uuid,timestamptz,timestamptz,uuid) to smena_app;

create function public.business_summary(p_business uuid, p_from timestamptz, p_to timestamptz, p_location uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('revenue', coalesce(sum(revenue),0), 'expenses', coalesce(sum(expenses),0),
    'difference', coalesce(sum(difference),0), 'shift_count', count(*),
    'open_count', (select count(*) from public.shifts where business_id = p_business and status = 'OPEN' and (p_location is null or location_id = p_location)))
  from public.shift_report(p_business, p_from, p_to, p_location);
$$;
create function private.team_directory(p_business uuid)
returns table(id uuid, full_name text, email text, role public.member_role, is_active boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_business_role(p_business, array['OWNER']::public.member_role[]) then raise exception 'ACCESS_DENIED'; end if;
  return query select m.id, p.full_name, u.email::text, m.role, m.is_active from public.business_members m
    join public.profiles p on p.id = m.user_id join identity.users u on u.id = m.user_id where m.business_id = p_business order by m.created_at;
end;
$$;
create function public.team_directory(p_business uuid)
returns table(id uuid, full_name text, email text, role public.member_role, is_active boolean)
language sql stable security invoker set search_path = '' as $$ select * from private.team_directory(p_business); $$;
create function private.deactivate_member(p_business uuid, p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_business_role(p_business, array['OWNER']::public.member_role[]) then raise exception 'ACCESS_DENIED'; end if;
  perform 1 from public.business_members where id = p_member and business_id = p_business and role <> 'OWNER' for update;
  if not found then raise exception 'ACCESS_DENIED'; end if;
  if exists(select 1 from public.shifts where business_id = p_business and employee_member_id = p_member and status = 'OPEN') then raise exception 'MEMBER_HAS_OPEN_SHIFT'; end if;
  update public.business_members set is_active = false where id = p_member and business_id = p_business;
end;
$$;
create function public.deactivate_member(p_business uuid, p_member uuid)
returns void language sql security invoker set search_path = '' as $$ select private.deactivate_member(p_business, p_member); $$;
revoke all on function public.business_summary(uuid,timestamptz,timestamptz,uuid), private.team_directory(uuid), public.team_directory(uuid),
  private.deactivate_member(uuid,uuid), public.deactivate_member(uuid,uuid) from public, smena_anon, smena_app;
grant execute on function public.business_summary(uuid,timestamptz,timestamptz,uuid), private.team_directory(uuid), public.team_directory(uuid),
  private.deactivate_member(uuid,uuid), public.deactivate_member(uuid,uuid) to smena_app;
