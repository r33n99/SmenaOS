-- Portable PostgreSQL migration. Identity and tenant context are owned by SmenaOS.
-- Catalog writes and product sales are checked in the database. The browser
-- supplies product IDs and quantities; current prices are read here.
alter table public.products add column category text not null default 'Другое'
  check (char_length(trim(category)) between 1 and 60);
alter table public.products add column image_url text
  check (image_url is null or (char_length(image_url) <= 2048 and image_url ~ '^https://'));

create function private.create_product(
  p_business uuid, p_name text, p_price numeric,
  p_category text default 'Другое', p_image_url text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not private.has_business_role(p_business, array['OWNER', 'MANAGER']::public.member_role[]) then
    raise exception 'ACCESS_DENIED';
  end if;
  if p_name is null or char_length(trim(p_name)) not between 1 and 160
     or p_price is null or p_price <= 0 or p_price > 9999999999.99
     or p_price <> round(p_price, 2)
     or p_category is null or char_length(trim(p_category)) not between 1 and 60
     or (nullif(trim(p_image_url), '') is not null
       and (char_length(trim(p_image_url)) > 2048 or trim(p_image_url) !~ '^https://')) then
    raise exception 'INVALID_INPUT';
  end if;
  insert into public.products(business_id, name, price, category, image_url)
    values (p_business, trim(p_name), p_price, trim(p_category), nullif(trim(p_image_url), '')) returning id into v_id;
  return v_id;
end;
$$;

create function public.create_product(
  p_business uuid, p_name text, p_price numeric,
  p_category text default 'Другое', p_image_url text default null
)
returns uuid language sql security invoker set search_path = '' as $$
  select private.create_product(p_business, p_name, p_price, p_category, p_image_url);
$$;

create function private.record_product_sale(
  p_business uuid, p_shift uuid, p_items jsonb,
  p_method public.payment_method, p_key uuid, p_notes text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_member public.business_members;
  v_shift public.shifts;
  v_existing public.sales;
  v_item jsonb;
  v_product uuid;
  v_quantity integer;
  v_price numeric(14,2);
  v_total numeric := 0;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_quantities integer[] := '{}';
  v_prices numeric[] := '{}';
  v_requested jsonb := '{}'::jsonb;
  v_stored jsonb;
  v_notes text := nullif(trim(p_notes), '');
begin
  select * into v_member from public.business_members
    where business_id = p_business and user_id = private.current_user_id() and is_active for update;
  if not found then raise exception 'ACCESS_DENIED'; end if;
  select * into v_shift from public.shifts
    where id = p_shift and business_id = p_business for update;
  if not found
     or v_shift.employee_member_id <> v_member.id
     or not private.can_access_location(p_business, v_shift.location_id) then
    raise exception 'ACCESS_DENIED';
  end if;
  if p_method is null or p_key is null or char_length(v_notes) > 500
     or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'INVALID_INPUT';
  end if;
  if jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'INVALID_INPUT';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) is distinct from 'object'
       or coalesce(v_item->>'productId', '') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(v_item->>'quantity', '') !~ '^[1-9][0-9]?$' then
      raise exception 'INVALID_INPUT';
    end if;
    v_product := (v_item->>'productId')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    if v_product = any(v_ids) then raise exception 'INVALID_INPUT'; end if;
    v_ids := array_append(v_ids, v_product);
    v_quantities := array_append(v_quantities, v_quantity);
    v_requested := v_requested || jsonb_build_object(v_product::text, v_quantity);
  end loop;

  select * into v_existing from public.sales
    where business_id = p_business and idempotency_key = p_key;
  if found then
    select coalesce(jsonb_object_agg(product_id::text, quantity), '{}'::jsonb)
      into v_stored from public.sale_items where sale_id = v_existing.id and business_id = p_business;
    if v_existing.shift_id <> p_shift or v_existing.payment_method <> p_method
       or v_existing.notes is distinct from v_notes or v_stored <> v_requested then
      raise exception 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_existing.id;
  end if;
  if v_shift.status <> 'OPEN' then raise exception 'SHIFT_CLOSED'; end if;

  for i in 1..array_length(v_ids, 1) loop
    select price into v_price from public.products
      where id = v_ids[i] and business_id = p_business and is_active for share;
    if not found then raise exception 'INVALID_PRODUCT'; end if;
    v_prices := array_append(v_prices, v_price);
    v_total := v_total + v_price * v_quantities[i];
  end loop;
  if v_total <= 0 or v_total > 9999999999.99 then raise exception 'INVALID_AMOUNT'; end if;

  insert into public.sales(business_id, shift_id, location_id, employee_member_id,
    total_amount, payment_method, idempotency_key, notes)
    values(p_business, p_shift, v_shift.location_id, v_member.id,
      v_total, p_method, p_key, v_notes) returning id into v_id;
  for i in 1..array_length(v_ids, 1) loop
    insert into public.sale_items(business_id, sale_id, product_id, quantity, unit_price)
      values(p_business, v_id, v_ids[i], v_quantities[i], v_prices[i]);
  end loop;
  return v_id;
end;
$$;

create function public.record_product_sale(
  p_business uuid, p_shift uuid, p_items jsonb,
  p_method public.payment_method, p_key uuid, p_notes text
)
returns uuid language sql security invoker set search_path = '' as $$
  select private.record_product_sale(p_business, p_shift, p_items, p_method, p_key, p_notes);
$$;

-- Sale items must be visible only through a location the member can access.
drop policy sale_items_select_member on public.sale_items;
create policy sale_items_select_assigned on public.sale_items for select to smena_app
using (exists (
  select 1 from public.sales sale
  where sale.id = sale_items.sale_id and sale.business_id = sale_items.business_id
    and private.can_access_location(sale.business_id, sale.location_id)
));

revoke all on function private.create_product(uuid,text,numeric,text,text), public.create_product(uuid,text,numeric,text,text),
  private.record_product_sale(uuid,uuid,jsonb,public.payment_method,uuid,text),
  public.record_product_sale(uuid,uuid,jsonb,public.payment_method,uuid,text)
  from public, smena_anon, smena_app;
grant execute on function private.create_product(uuid,text,numeric,text,text), public.create_product(uuid,text,numeric,text,text),
  private.record_product_sale(uuid,uuid,jsonb,public.payment_method,uuid,text),
  public.record_product_sale(uuid,uuid,jsonb,public.payment_method,uuid,text)
  to smena_app;

create function public.product_sales_report(
  p_business uuid, p_from timestamptz, p_to timestamptz, p_location uuid default null
)
returns table(product_id uuid, product_name text, quantity numeric, revenue numeric)
language sql stable security invoker set search_path = '' as $$
  select item.product_id, product.name, sum(item.quantity), sum(item.subtotal)
  from public.sale_items item
  join public.sales sale on sale.id = item.sale_id and sale.business_id = item.business_id
  join public.shifts shift on shift.id = sale.shift_id and shift.business_id = sale.business_id
  join public.products product on product.id = item.product_id and product.business_id = item.business_id
  where item.business_id = p_business and shift.opened_at >= p_from and shift.opened_at < p_to
    and (p_location is null or sale.location_id = p_location)
  group by item.product_id, product.name
  order by sum(item.subtotal) desc, product.name;
$$;
revoke all on function public.product_sales_report(uuid,timestamptz,timestamptz,uuid)
  from public, smena_anon, smena_app;
grant execute on function public.product_sales_report(uuid,timestamptz,timestamptz,uuid)
  to smena_app;
