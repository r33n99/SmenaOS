-- A correction is an audit event; the original receipt and its lines remain.
alter table public.sales add column voided_at timestamptz;
alter table public.sales add column void_reason text;
alter table public.sales add column voided_by uuid references identity.users(id);
alter table public.sales add constraint sales_void_consistent check (
  (voided_at is null and void_reason is null and voided_by is null) or
  (voided_at is not null and char_length(trim(void_reason)) between 2 and 500 and voided_by is not null)
);

create function private.void_sale(p_business uuid, p_sale uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_member public.business_members; v_shift public.shifts; v_sale public.sales; v_shift_id uuid; v_cash numeric;
begin
  select * into v_member from public.business_members where business_id=p_business and user_id=private.current_user_id() and is_active for update;
  if not found then raise exception 'ACCESS_DENIED'; end if;
  if p_reason is null or char_length(trim(p_reason)) not between 2 and 500 then raise exception 'INVALID_INPUT'; end if;
  select shift_id into v_shift_id from public.sales where id=p_sale and business_id=p_business;
  if not found then raise exception 'ACCESS_DENIED'; end if;
  select * into v_shift from public.shifts where id=v_shift_id and business_id=p_business for update;
  if not private.can_access_location(p_business,v_shift.location_id) or
    (v_member.role='EMPLOYEE' and v_shift.employee_member_id<>v_member.id) then raise exception 'ACCESS_DENIED'; end if;
  select * into v_sale from public.sales where id=p_sale and business_id=p_business for update;
  if v_sale.voided_at is not null then return; end if;
  if v_shift.status<>'OPEN' then raise exception 'SHIFT_CLOSED'; end if;
  if v_sale.payment_method='CASH' then
    select v_shift.opening_cash + coalesce((select sum(total_amount) from public.sales where shift_id=v_shift.id and payment_method='CASH' and voided_at is null),0)
      - coalesce((select sum(amount) from public.expenses where shift_id=v_shift.id and payment_method='CASH'),0) into v_cash;
    if v_cash<v_sale.total_amount then raise exception 'INSUFFICIENT_CASH'; end if;
  end if;
  update public.sales set voided_at=now(),void_reason=trim(p_reason),voided_by=private.current_user_id() where id=p_sale;
end;
$$;
create function public.void_sale(p_business uuid,p_sale uuid,p_reason text)
returns void language sql security invoker set search_path = '' as $$ select private.void_sale(p_business,p_sale,p_reason); $$;
revoke all on function private.void_sale(uuid,uuid,text),public.void_sale(uuid,uuid,text) from public,smena_anon;
grant execute on function private.void_sale(uuid,uuid,text),public.void_sale(uuid,uuid,text) to smena_app;

create or replace function private.shift_command(p_business uuid, p_action text, p_payload jsonb)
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
      select v_shift.opening_cash + coalesce((select sum(total_amount) from public.sales where shift_id = v_shift.id and payment_method = 'CASH' and voided_at is null),0)
        - coalesce((select sum(amount) from public.expenses where shift_id = v_shift.id and payment_method = 'CASH'),0) into v_expected;
      if v_amount > v_expected then raise exception 'INSUFFICIENT_CASH'; end if;
    end if;
    insert into public.expenses(business_id, shift_id, location_id, employee_member_id, amount, payment_method, idempotency_key, title)
      values(p_business, v_shift.id, v_shift.location_id, v_member.id, v_amount, v_method, v_key, v_notes) returning id into v_id;
  else
    select v_shift.opening_cash + coalesce((select sum(total_amount) from public.sales where shift_id = v_shift.id and payment_method = 'CASH' and voided_at is null),0)
      - coalesce((select sum(amount) from public.expenses where shift_id = v_shift.id and payment_method = 'CASH'),0) into v_expected;
    if v_expected <> v_amount and v_notes is null then raise exception 'DIFFERENCE_NOTE_REQUIRED'; end if;
    update public.shifts set status = 'CLOSED', closed_at = now(), expected_cash = v_expected, actual_cash = v_amount,
      difference = v_amount - v_expected, notes = v_notes where id = v_shift.id;
    v_id := v_shift.id;
  end if;
  return v_id;
end;
$$;
create or replace function public.shift_report(p_business uuid, p_from timestamptz, p_to timestamptz, p_location uuid default null)
returns table(id uuid, location_id uuid, employee_member_id uuid, status public.shift_status, opened_at timestamptz, closed_at timestamptz,
  opening_cash numeric, expected_cash numeric, actual_cash numeric, difference numeric, notes text, revenue numeric, cash_sales numeric, card_sales numeric, other_sales numeric, expenses numeric, cash_expenses numeric, sale_count bigint)
language sql stable security invoker set search_path = '' as $$
  select s.id, s.location_id, s.employee_member_id, s.status, s.opened_at, s.closed_at, s.opening_cash, s.expected_cash, s.actual_cash, s.difference, s.notes,
    coalesce(sa.revenue,0), coalesce(sa.cash_sales,0), coalesce(sa.card_sales,0), coalesce(sa.other_sales,0), coalesce(ex.expenses,0), coalesce(ex.cash_expenses,0), coalesce(sa.sale_count,0)
  from public.shifts s
  left join lateral (select sum(total_amount) revenue, sum(total_amount) filter(where payment_method = 'CASH') cash_sales,
    sum(total_amount) filter(where payment_method = 'CARD') card_sales, sum(total_amount) filter(where payment_method = 'OTHER') other_sales, count(*) sale_count from public.sales where shift_id = s.id and business_id = p_business and voided_at is null) sa on true
  left join lateral (select sum(amount) expenses, sum(amount) filter(where payment_method = 'CASH') cash_expenses from public.expenses where shift_id = s.id and business_id = p_business) ex on true
  where s.business_id = p_business and s.opened_at >= p_from and s.opened_at < p_to and (p_location is null or s.location_id = p_location)
  order by s.opened_at desc, s.id desc;
$$;
create or replace function public.product_sales_report(
  p_business uuid, p_from timestamptz, p_to timestamptz, p_location uuid default null
)
returns table(product_id uuid, product_name text, quantity numeric, revenue numeric)
language sql stable security invoker set search_path = '' as $$
  select item.product_id, product.name, sum(item.quantity), sum(item.subtotal)
  from public.sale_items item
  join public.sales sale on sale.id = item.sale_id and sale.business_id = item.business_id
  join public.shifts shift on shift.id = sale.shift_id and shift.business_id = sale.business_id
  join public.products product on product.id = item.product_id and product.business_id = item.business_id
  where sale.voided_at is null and item.business_id = p_business and shift.opened_at >= p_from and shift.opened_at < p_to
    and (p_location is null or sale.location_id = p_location)
  group by item.product_id, product.name
  order by sum(item.subtotal) desc, product.name;
$$;
