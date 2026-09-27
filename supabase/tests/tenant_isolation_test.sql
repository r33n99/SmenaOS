begin;
select plan(8);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('10000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'owner-a@example.com', crypt('password123', gen_salt('bf')), now(), now(), now()),
  ('20000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'owner-b@example.com', crypt('password123', gen_salt('bf')), now(), now(), now());

insert into public.businesses (id, name, created_by)
values
  ('a0000000-0000-0000-0000-000000000001', 'Tenant A', '10000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', 'Tenant B', '20000000-0000-0000-0000-000000000002');

insert into public.business_members (id, business_id, user_id, role)
values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'OWNER'),
  ('b2000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'OWNER');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select results_eq(
  'select id from public.businesses order by id',
  array['a0000000-0000-0000-0000-000000000001'::uuid],
  'a user can only read businesses they belong to'
);

select results_eq(
  'select user_id from public.business_members order by user_id',
  array['10000000-0000-0000-0000-000000000001'::uuid],
  'members from another tenant are hidden'
);

select results_eq(
  $$ update public.businesses set name = 'Tenant A updated' where id = 'a0000000-0000-0000-0000-000000000001' returning id $$,
  array['a0000000-0000-0000-0000-000000000001'::uuid],
  'an owner can update their business'
);

select results_eq(
  $$ update public.businesses set name = 'Compromised' where id = 'b0000000-0000-0000-0000-000000000002' returning id $$,
  array[]::uuid[],
  'an owner cannot update another business'
);

select results_eq(
  $$ update public.profiles set full_name = 'Owner A' where id = '10000000-0000-0000-0000-000000000001' returning id $$,
  array['10000000-0000-0000-0000-000000000001'::uuid],
  'a user can update their own profile'
);

select results_eq(
  $$ update public.profiles set full_name = 'Wrong' where id = '20000000-0000-0000-0000-000000000002' returning id $$,
  array[]::uuid[],
  'a user cannot update another profile'
);

select ok(
  not has_table_privilege('anon', 'public.businesses', 'select'),
  'anonymous users have no business table privileges'
);

select ok(
  has_table_privilege('authenticated', 'public.businesses', 'select'),
  'authenticated users have the intended select grant'
);

select * from finish();
rollback;
