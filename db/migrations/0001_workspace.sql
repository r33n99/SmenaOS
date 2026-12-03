-- Portable PostgreSQL migration. Identity and tenant context are owned by SmenaOS.
create schema if not exists private;
revoke all on schema private from public, smena_anon, smena_app;

create type public.member_role as enum ('OWNER', 'MANAGER', 'EMPLOYEE');
create type public.shift_status as enum ('OPEN', 'CLOSED');
create type public.payment_method as enum ('CASH', 'CARD', 'OTHER');
create type public.inventory_movement_type as enum ('SALE', 'RESTOCK', 'MANUAL_CORRECTION');
create type public.currency_code as enum ('KGS', 'KZT', 'USD', 'RUB');

create table public.profiles (
  id uuid primary key references identity.users (id) on delete cascade,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_length check (char_length(full_name) <= 100)
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency public.currency_code not null default 'KGS',
  timezone text not null default 'Asia/Bishkek',
  created_by uuid not null references identity.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint businesses_name_length check (char_length(trim(name)) between 2 and 120)
);

create table public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references identity.users (id) on delete cascade,
  role public.member_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, user_id),
  unique (id, business_id)
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  constraint locations_name_length check (char_length(trim(name)) between 2 and 120)
);

create table public.member_locations (
  business_id uuid not null references public.businesses (id) on delete cascade,
  member_id uuid not null,
  location_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (member_id, location_id),
  foreign key (member_id, business_id) references public.business_members (id, business_id) on delete cascade,
  foreign key (location_id, business_id) references public.locations (id, business_id) on delete cascade
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  sku text,
  price numeric(14, 2) not null,
  cost_price numeric(14, 2),
  stock_tracking boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  constraint products_name_length check (char_length(trim(name)) between 1 and 160),
  constraint products_price_non_negative check (price >= 0),
  constraint products_cost_price_non_negative check (cost_price is null or cost_price >= 0),
  constraint products_sku_not_blank check (sku is null or char_length(trim(sku)) > 0)
);

create table public.location_products (
  business_id uuid not null references public.businesses (id) on delete cascade,
  location_id uuid not null,
  product_id uuid not null,
  stock_quantity numeric(14, 3) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (location_id, product_id),
  unique (location_id, product_id, business_id),
  foreign key (location_id, business_id) references public.locations (id, business_id) on delete cascade,
  foreign key (product_id, business_id) references public.products (id, business_id) on delete cascade,
  constraint location_products_stock_non_negative check (stock_quantity >= 0)
);

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  location_id uuid not null,
  employee_member_id uuid not null,
  status public.shift_status not null default 'OPEN',
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  opening_cash numeric(14, 2) not null,
  expected_cash numeric(14, 2),
  actual_cash numeric(14, 2),
  difference numeric(14, 2),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  unique (id, business_id, location_id, employee_member_id),
  foreign key (location_id, business_id) references public.locations (id, business_id) on delete restrict,
  foreign key (employee_member_id, business_id) references public.business_members (id, business_id) on delete restrict,
  constraint shifts_opening_cash_non_negative check (opening_cash >= 0),
  constraint shifts_expected_cash_non_negative check (expected_cash is null or expected_cash >= 0),
  constraint shifts_actual_cash_non_negative check (actual_cash is null or actual_cash >= 0),
  constraint shifts_close_state check (
    (status = 'OPEN' and closed_at is null and expected_cash is null and actual_cash is null and difference is null)
    or
    (status = 'CLOSED' and closed_at is not null and expected_cash is not null and actual_cash is not null and difference = actual_cash - expected_cash)
  )
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  shift_id uuid not null,
  location_id uuid not null,
  employee_member_id uuid not null,
  total_amount numeric(14, 2) not null,
  payment_method public.payment_method not null,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, idempotency_key),
  foreign key (shift_id, business_id, location_id, employee_member_id)
    references public.shifts (id, business_id, location_id, employee_member_id) on delete restrict,
  constraint sales_total_positive check (total_amount > 0)
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  sale_id uuid not null,
  product_id uuid not null,
  quantity numeric(14, 3) not null,
  unit_price numeric(14, 2) not null,
  subtotal numeric(14, 2) generated always as (round(quantity * unit_price, 2)) stored,
  created_at timestamptz not null default now(),
  foreign key (sale_id, business_id) references public.sales (id, business_id) on delete cascade,
  foreign key (product_id, business_id) references public.products (id, business_id) on delete restrict,
  constraint sale_items_quantity_positive check (quantity > 0),
  constraint sale_items_price_non_negative check (unit_price >= 0)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  shift_id uuid not null,
  location_id uuid not null,
  employee_member_id uuid not null,
  title text not null,
  comment text,
  amount numeric(14, 2) not null,
  payment_method public.payment_method not null,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (business_id, idempotency_key),
  foreign key (shift_id, business_id, location_id, employee_member_id)
    references public.shifts (id, business_id, location_id, employee_member_id) on delete restrict,
  constraint expenses_title_length check (char_length(trim(title)) between 1 and 160),
  constraint expenses_amount_positive check (amount > 0),
  constraint expenses_payment_method check (payment_method in ('CASH', 'CARD'))
);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  location_id uuid not null,
  product_id uuid not null,
  type public.inventory_movement_type not null,
  quantity numeric(14, 3) not null,
  reference_id uuid,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (location_id, business_id) references public.locations (id, business_id) on delete restrict,
  foreign key (product_id, business_id) references public.products (id, business_id) on delete restrict,
  foreign key (created_by, business_id) references public.business_members (id, business_id) on delete restrict,
  constraint inventory_movements_quantity_non_zero check (quantity <> 0)
);

create table public.business_invitations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  email text not null,
  role public.member_role not null,
  token_hash text not null unique,
  invited_by uuid not null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (invited_by, business_id) references public.business_members (id, business_id) on delete restrict,
  constraint invitations_role_not_owner check (role <> 'OWNER'),
  constraint invitations_expiry_after_creation check (expires_at > created_at)
);

create unique index products_business_sku_uidx on public.products (business_id, lower(sku)) where sku is not null;
create unique index shifts_one_open_per_employee_uidx on public.shifts (business_id, employee_member_id) where status = 'OPEN';
create index business_members_user_id_idx on public.business_members (user_id) where is_active;
create index locations_business_id_idx on public.locations (business_id);
create index member_locations_location_id_idx on public.member_locations (location_id);
create index products_business_active_idx on public.products (business_id, is_active);
create index location_products_product_id_idx on public.location_products (product_id);
create index shifts_business_opened_idx on public.shifts (business_id, opened_at desc);
create index shifts_location_opened_idx on public.shifts (location_id, opened_at desc);
create index shifts_employee_idx on public.shifts (employee_member_id);
create index sales_shift_created_idx on public.sales (shift_id, created_at desc);
create index sales_business_created_idx on public.sales (business_id, created_at desc);
create index sales_location_created_idx on public.sales (location_id, created_at desc);
create index sale_items_sale_id_idx on public.sale_items (sale_id);
create index sale_items_product_id_idx on public.sale_items (product_id);
create index expenses_shift_created_idx on public.expenses (shift_id, created_at desc);
create index expenses_business_created_idx on public.expenses (business_id, created_at desc);
create index inventory_movements_product_created_idx on public.inventory_movements (product_id, created_at desc);
create index inventory_movements_location_created_idx on public.inventory_movements (location_id, created_at desc);
create index business_invitations_business_id_idx on public.business_invitations (business_id);
create index business_invitations_email_idx on public.business_invitations (lower(email)) where accepted_at is null;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles for each row execute function private.set_updated_at();
create trigger businesses_set_updated_at before update on public.businesses for each row execute function private.set_updated_at();
create trigger locations_set_updated_at before update on public.locations for each row execute function private.set_updated_at();
create trigger products_set_updated_at before update on public.products for each row execute function private.set_updated_at();
create trigger location_products_set_updated_at before update on public.location_products for each row execute function private.set_updated_at();
create trigger shifts_set_updated_at before update on public.shifts for each row execute function private.set_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.name, ''), 100));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on identity.users
for each row execute function private.handle_new_user();

create or replace function private.is_business_member(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members member
    where member.business_id = target_business_id
      and member.user_id = (select private.current_user_id())
      and member.is_active
  );
$$;

create or replace function private.has_business_role(target_business_id uuid, allowed_roles public.member_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members member
    where member.business_id = target_business_id
      and member.user_id = (select private.current_user_id())
      and member.is_active
      and member.role = any(allowed_roles)
  );
$$;

create or replace function private.can_access_location(target_business_id uuid, target_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members member
    where member.business_id = target_business_id
      and member.user_id = (select private.current_user_id())
      and member.is_active
      and (
        member.role = 'OWNER'
        or exists (
          select 1 from public.member_locations assignment
          where assignment.member_id = member.id
            and assignment.location_id = target_location_id
            and assignment.business_id = target_business_id
        )
      )
  );
$$;

revoke all on function private.set_updated_at() from public, smena_anon, smena_app;
revoke all on function private.handle_new_user() from public, smena_anon, smena_app;
revoke all on function private.is_business_member(uuid) from public, smena_anon, smena_app;
revoke all on function private.has_business_role(uuid, public.member_role[]) from public, smena_anon, smena_app;
revoke all on function private.can_access_location(uuid, uuid) from public, smena_anon, smena_app;
grant usage on schema private to smena_app;
grant execute on function private.is_business_member(uuid) to smena_app;
grant execute on function private.has_business_role(uuid, public.member_role[]) to smena_app;
grant execute on function private.can_access_location(uuid, uuid) to smena_app;

alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.member_locations enable row level security;
alter table public.locations enable row level security;
alter table public.products enable row level security;
alter table public.location_products enable row level security;
alter table public.shifts enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.expenses enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.business_invitations enable row level security;

revoke all on all tables in schema public from smena_anon, smena_app;
grant select, update on public.profiles to smena_app;
grant select, update on public.businesses to smena_app;
grant select, insert, update, delete on public.business_members to smena_app;
grant select, insert, delete on public.member_locations to smena_app;
grant select, insert, update on public.locations to smena_app;
grant select, insert, update on public.products to smena_app;
grant select, insert, update on public.location_products to smena_app;
grant select, insert, update on public.shifts to smena_app;
grant select, insert on public.sales to smena_app;
grant select, insert on public.sale_items to smena_app;
grant select, insert on public.expenses to smena_app;
grant select, insert on public.inventory_movements to smena_app;
grant select, insert, update, delete on public.business_invitations to smena_app;

create policy profiles_select_own on public.profiles for select to smena_app using (id = (select private.current_user_id()));
create policy profiles_update_own on public.profiles for update to smena_app using (id = (select private.current_user_id())) with check (id = (select private.current_user_id()));

create policy businesses_select_member on public.businesses for select to smena_app using ((select private.is_business_member(id)));
create policy businesses_update_owner on public.businesses for update to smena_app
  using ((select private.has_business_role(id, array['OWNER']::public.member_role[])))
  with check ((select private.has_business_role(id, array['OWNER']::public.member_role[])));

create policy business_members_select_member on public.business_members for select to smena_app using ((select private.is_business_member(business_id)));
create policy business_members_insert_owner on public.business_members for insert to smena_app
  with check ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])) and role <> 'OWNER');
create policy business_members_update_owner on public.business_members for update to smena_app
  using ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])))
  with check ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])));
create policy business_members_delete_owner on public.business_members for delete to smena_app
  using ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])) and role <> 'OWNER');

create policy member_locations_select_member on public.member_locations for select to smena_app using ((select private.is_business_member(business_id)));
create policy member_locations_insert_owner on public.member_locations for insert to smena_app
  with check ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])));
create policy member_locations_delete_owner on public.member_locations for delete to smena_app
  using ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])));

create policy locations_select_assigned on public.locations for select to smena_app using ((select private.can_access_location(business_id, id)));
create policy locations_insert_owner on public.locations for insert to smena_app
  with check ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])));
create policy locations_update_owner on public.locations for update to smena_app
  using ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])))
  with check ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])));

create policy products_select_member on public.products for select to smena_app using ((select private.is_business_member(business_id)));
create policy products_insert_manager on public.products for insert to smena_app
  with check ((select private.has_business_role(business_id, array['OWNER', 'MANAGER']::public.member_role[])));
create policy products_update_manager on public.products for update to smena_app
  using ((select private.has_business_role(business_id, array['OWNER', 'MANAGER']::public.member_role[])))
  with check ((select private.has_business_role(business_id, array['OWNER', 'MANAGER']::public.member_role[])));

create policy location_products_select_assigned on public.location_products for select to smena_app using ((select private.can_access_location(business_id, location_id)));
create policy location_products_insert_manager on public.location_products for insert to smena_app
  with check ((select private.has_business_role(business_id, array['OWNER', 'MANAGER']::public.member_role[])) and (select private.can_access_location(business_id, location_id)));
create policy location_products_update_manager on public.location_products for update to smena_app
  using ((select private.has_business_role(business_id, array['OWNER', 'MANAGER']::public.member_role[])) and (select private.can_access_location(business_id, location_id)))
  with check ((select private.has_business_role(business_id, array['OWNER', 'MANAGER']::public.member_role[])) and (select private.can_access_location(business_id, location_id)));

create policy shifts_select_assigned on public.shifts for select to smena_app using ((select private.can_access_location(business_id, location_id)));
create policy shifts_insert_own on public.shifts for insert to smena_app with check (
  status = 'OPEN'
  and (select private.can_access_location(business_id, location_id))
  and exists (select 1 from public.business_members member where member.id = shifts.employee_member_id and member.user_id = (select private.current_user_id()) and member.business_id = shifts.business_id and member.is_active)
);
create policy shifts_update_authorized on public.shifts for update to smena_app
  using (
    (select private.has_business_role(business_id, array['OWNER', 'MANAGER']::public.member_role[]))
    or exists (select 1 from public.business_members member where member.id = shifts.employee_member_id and member.user_id = (select private.current_user_id()) and member.is_active)
  )
  with check ((select private.can_access_location(business_id, location_id)));

create policy sales_select_assigned on public.sales for select to smena_app using ((select private.can_access_location(business_id, location_id)));
create policy sales_insert_own_shift on public.sales for insert to smena_app with check (
  (select private.can_access_location(business_id, location_id))
  and exists (
    select 1 from public.business_members member
    join public.shifts shift on shift.employee_member_id = member.id and shift.id = sales.shift_id and shift.business_id = sales.business_id
    where member.user_id = (select private.current_user_id()) and member.is_active and shift.status = 'OPEN'
  )
);

create policy sale_items_select_member on public.sale_items for select to smena_app using ((select private.is_business_member(business_id)));
create policy sale_items_insert_own_sale on public.sale_items for insert to smena_app with check (
  exists (
    select 1 from public.sales sale
    join public.business_members member on member.id = sale.employee_member_id and member.business_id = sale.business_id
    where sale.id = sale_items.sale_id and sale.business_id = sale_items.business_id and member.user_id = (select private.current_user_id()) and member.is_active
  )
);

create policy expenses_select_assigned on public.expenses for select to smena_app using ((select private.can_access_location(business_id, location_id)));
create policy expenses_insert_own_shift on public.expenses for insert to smena_app with check (
  (select private.can_access_location(business_id, location_id))
  and exists (
    select 1 from public.business_members member
    join public.shifts shift on shift.employee_member_id = member.id and shift.id = expenses.shift_id and shift.business_id = expenses.business_id
    where member.user_id = (select private.current_user_id()) and member.is_active and shift.status = 'OPEN'
  )
);

create policy inventory_movements_select_assigned on public.inventory_movements for select to smena_app using ((select private.can_access_location(business_id, location_id)));
create policy inventory_movements_insert_authorized on public.inventory_movements for insert to smena_app with check (
  (select private.can_access_location(business_id, location_id))
  and exists (select 1 from public.business_members member where member.id = inventory_movements.created_by and member.user_id = (select private.current_user_id()) and member.business_id = inventory_movements.business_id and member.is_active)
);

create policy invitations_select_owner on public.business_invitations for select to smena_app using ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])));
create policy invitations_insert_owner on public.business_invitations for insert to smena_app with check ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])));
create policy invitations_update_owner on public.business_invitations for update to smena_app
  using ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])))
  with check ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])));
create policy invitations_delete_owner on public.business_invitations for delete to smena_app using ((select private.has_business_role(business_id, array['OWNER']::public.member_role[])));
