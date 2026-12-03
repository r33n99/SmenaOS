begin;
select plan(9);

insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values
 ('70000000-0000-4000-8000-000000000001','authenticated','authenticated','catalog-owner@example.com',now(),now(),now()),
 ('70000000-0000-4000-8000-000000000002','authenticated','authenticated','catalog-outsider@example.com',now(),now(),now());
create temp table catalog_fixture(key text primary key, id uuid);
grant all on catalog_fixture to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);

insert into catalog_fixture values('business', public.create_workspace('Catalog business','Centre','KGS'));
insert into catalog_fixture values('product', public.create_product((select id from catalog_fixture where key='business'),'Cappuccino',220.50));
insert into catalog_fixture values('shift', public.shift_command((select id from catalog_fixture where key='business'),'open',jsonb_build_object('location_id',(select id from public.locations limit 1),'amount','1000')));
select is((select price from public.products where id = (select id from catalog_fixture where key='product')),220.50::numeric,'owner adds a priced product');

insert into catalog_fixture values('sale', public.record_product_sale(
  (select id from catalog_fixture where key='business'),
  (select id from catalog_fixture where key='shift'),
  jsonb_build_array(jsonb_build_object('productId',(select id from catalog_fixture where key='product'),'quantity',2)),
  'CASH', '70000000-0000-4000-8000-000000000010', null));
select is((select total_amount from public.sales where id = (select id from catalog_fixture where key='sale')),441::numeric,'server calculates sale total from catalog price');
select is((select quantity from public.sale_items where sale_id = (select id from catalog_fixture where key='sale')),2::numeric,'sale stores selected quantity');
select is(public.record_product_sale(
  (select id from catalog_fixture where key='business'),
  (select id from catalog_fixture where key='shift'),
  jsonb_build_array(jsonb_build_object('productId',(select id from catalog_fixture where key='product'),'quantity',2)),
  'CASH', '70000000-0000-4000-8000-000000000010', null),
  (select id from catalog_fixture where key='sale'),'retry returns the original sale');
select throws_ok($q$select public.record_product_sale(
  (select id from catalog_fixture where key='business'),
  (select id from catalog_fixture where key='shift'),
  jsonb_build_array(jsonb_build_object('productId',(select id from catalog_fixture where key='product'),'quantity',3)),
  'CASH', '70000000-0000-4000-8000-000000000010', null)$q$,
  'P0001','IDEMPOTENCY_CONFLICT','changed retry is rejected');
select throws_ok($q$select public.record_product_sale(
  (select id from catalog_fixture where key='business'),
  (select id from catalog_fixture where key='shift'),
  '[{"productId":"70000000-0000-4000-8000-000000000099","quantity":1}]'::jsonb,
  'CARD', '70000000-0000-4000-8000-000000000011', null)$q$,
  'P0001','INVALID_PRODUCT','unknown product is rejected');

select public.shift_command((select id from catalog_fixture where key='business'),'close',jsonb_build_object('shift_id',(select id from catalog_fixture where key='shift'),'amount','1441'));
select is(public.record_product_sale(
  (select id from catalog_fixture where key='business'),
  (select id from catalog_fixture where key='shift'),
  jsonb_build_array(jsonb_build_object('productId',(select id from catalog_fixture where key='product'),'quantity',2)),
  'CASH', '70000000-0000-4000-8000-000000000010', null),
  (select id from catalog_fixture where key='sale'),'a committed sale remains retryable after the shift closes');

select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000002',true);
select throws_ok($q$select public.create_product((select id from catalog_fixture where key='business'),'Forged',1)$q$,
  'P0001','ACCESS_DENIED','outsider cannot add a product');
select throws_ok($q$select public.record_product_sale(
  (select id from catalog_fixture where key='business'),
  (select id from catalog_fixture where key='shift'),
  jsonb_build_array(jsonb_build_object('productId',(select id from catalog_fixture where key='product'),'quantity',1)),
  'CASH', '70000000-0000-4000-8000-000000000012', null)$q$,
  'P0001','ACCESS_DENIED','outsider cannot record a sale');

select * from finish();
rollback;
