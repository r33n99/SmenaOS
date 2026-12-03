create table public.product_images (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 data bytea not null check(octet_length(data) between 1 and 1048576),
 created_at timestamptz not null default now()
);
create index product_images_business_idx on public.product_images(business_id);
alter table public.product_images enable row level security;
create policy image_read on public.product_images for select to smena_app using(private.is_business_member(business_id));
create policy image_insert on public.product_images for insert to smena_app with check(private.has_business_role(business_id,array['OWNER','MANAGER']::public.member_role[]));
grant select,insert on public.product_images to smena_app;

alter table public.products drop constraint products_image_url_check;
alter table public.products add constraint products_image_url_check check(image_url is null or (length(image_url)<=2048 and (image_url ~ '^https://' or image_url ~ '^/api/product-images/[0-9a-f-]{36}$')));

create function private.save_product(p_business uuid,p_id uuid,p_name text,p_price numeric,p_category text,p_image text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_image text := nullif(trim(p_image),'');
begin
 if not private.has_business_role(p_business,array['OWNER','MANAGER']::public.member_role[]) then raise exception 'ACCESS_DENIED'; end if;
 if p_name is null or length(trim(p_name)) not between 1 and 160 or p_price is null or p_price<=0 or p_price>9999999999.99 or p_price<>round(p_price,2)
 or p_category is null or length(trim(p_category)) not between 1 and 60 then raise exception 'INVALID_INPUT'; end if;
 if v_image is not null then
  if v_image ~ '^/api/product-images/[0-9a-f-]{36}$' then
   if not exists(select 1 from public.product_images where id=split_part(v_image,'/',4)::uuid and business_id=p_business) then raise exception 'ACCESS_DENIED'; end if;
  elsif length(v_image)>2048 or v_image !~ '^https://[^[:space:]<>"'']+$' then raise exception 'INVALID_INPUT'; end if;
 end if;
 if p_id is null then
  insert into public.products(business_id,name,price,category,image_url) values(p_business,trim(p_name),p_price,trim(p_category),v_image) returning id into v_id;
 else
  update public.products set name=trim(p_name),price=p_price,category=trim(p_category),image_url=v_image where id=p_id and business_id=p_business returning id into v_id;
  if v_id is null then raise exception 'ACCESS_DENIED'; end if;
 end if;
 return v_id;
end; $$;
create or replace function private.create_product(p_business uuid,p_name text,p_price numeric,p_category text default 'Другое',p_image_url text default null)
returns uuid language sql security definer set search_path='' as $$ select private.save_product(p_business,null,p_name,p_price,p_category,p_image_url); $$;
create function public.update_product(p_business uuid,p_id uuid,p_name text,p_price numeric,p_category text,p_image text)
returns uuid language sql security invoker set search_path='' as $$ select private.save_product(p_business,p_id,p_name,p_price,p_category,p_image); $$;
create function private.set_product_active(p_business uuid,p_id uuid,p_active boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.has_business_role(p_business,array['OWNER','MANAGER']::public.member_role[]) then raise exception 'ACCESS_DENIED'; end if;
 update public.products set is_active=p_active where id=p_id and business_id=p_business;
 if not found or p_active is null then raise exception 'INVALID_INPUT'; end if;
end; $$;
create function public.set_product_active(p_business uuid,p_id uuid,p_active boolean)
returns void language sql security invoker set search_path='' as $$ select private.set_product_active(p_business,p_id,p_active); $$;
revoke all on function private.save_product(uuid,uuid,text,numeric,text,text),public.update_product(uuid,uuid,text,numeric,text,text),private.set_product_active(uuid,uuid,boolean),public.set_product_active(uuid,uuid,boolean) from public,smena_anon;
grant execute on function public.update_product(uuid,uuid,text,numeric,text,text),public.set_product_active(uuid,uuid,boolean) to smena_app;
-- The invoker wrapper needs access; the function still checks membership itself.
grant execute on function private.save_product(uuid,uuid,text,numeric,text,text),private.set_product_active(uuid,uuid,boolean) to smena_app;

alter table public.sale_items add column product_name text;
update public.sale_items i set product_name=p.name from public.products p where p.id=i.product_id and p.business_id=i.business_id;
alter table public.sale_items alter column product_name set not null;

create function private.manage_member(p_business uuid,p_member uuid,p_active boolean,p_location uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.has_business_role(p_business,array['OWNER']::public.member_role[]) then raise exception 'ACCESS_DENIED'; end if;
 perform 1 from public.business_members where id=p_member and business_id=p_business and role<>'OWNER' for update;
 if not found then raise exception 'ACCESS_DENIED'; end if;
 if exists(select 1 from public.shifts where business_id=p_business and employee_member_id=p_member and status='OPEN') then raise exception 'MEMBER_HAS_OPEN_SHIFT'; end if;
 if p_active is null or not exists(select 1 from public.locations where id=p_location and business_id=p_business and is_active) then raise exception 'INVALID_INPUT'; end if;
 update public.business_members set is_active=p_active where id=p_member and business_id=p_business;
 delete from public.member_locations where member_id=p_member and business_id=p_business;
 insert into public.member_locations(business_id,member_id,location_id) values(p_business,p_member,p_location);
end; $$;
create function public.manage_member(p_business uuid,p_member uuid,p_active boolean,p_location uuid)
returns void language sql security invoker set search_path='' as $$ select private.manage_member(p_business,p_member,p_active,p_location); $$;
revoke all on function private.manage_member(uuid,uuid,boolean,uuid),public.manage_member(uuid,uuid,boolean,uuid) from public,smena_anon;
grant execute on function private.manage_member(uuid,uuid,boolean,uuid),public.manage_member(uuid,uuid,boolean,uuid) to smena_app;

create or replace function private.record_product_sale(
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
  v_price numeric(14,2); v_name text; v_names text[] := array[]::text[];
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
    select price,name into v_price,v_name from public.products
      where id = v_ids[i] and business_id = p_business and is_active for share;
    if not found then raise exception 'INVALID_PRODUCT'; end if;
    v_prices := array_append(v_prices, v_price); v_names := array_append(v_names,v_name);
    v_total := v_total + v_price * v_quantities[i];
  end loop;
  if v_total <= 0 or v_total > 9999999999.99 then raise exception 'INVALID_AMOUNT'; end if;

  insert into public.sales(business_id, shift_id, location_id, employee_member_id,
    total_amount, payment_method, idempotency_key, notes)
    values(p_business, p_shift, v_shift.location_id, v_member.id,
      v_total, p_method, p_key, v_notes) returning id into v_id;
  for i in 1..array_length(v_ids, 1) loop
    insert into public.sale_items(business_id, sale_id, product_id, quantity, unit_price, product_name)
      values(p_business, v_id, v_ids[i], v_quantities[i], v_prices[i],v_names[i]);
  end loop;
  return v_id;
end;
$$;

