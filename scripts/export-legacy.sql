select jsonb_build_object(
 'source','ndmvyobdzlugabbzihez',
 'users',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'email',email,'name',coalesce(raw_user_meta_data->>'full_name',''),'email_verified',email_confirmed_at is not null,'password',encrypted_password,'created_at',created_at,'updated_at',updated_at)),'[]'::jsonb) from auth.users),
 'tables',jsonb_build_object(
  'businesses',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.businesses t),
  'business_members',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.business_members t),
  'locations',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.locations t),
  'member_locations',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.member_locations t),
  'products',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.products t),
  'location_products',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.location_products t),
  'shifts',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.shifts t),
  'sales',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.sales t),
  'sale_items',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.sale_items t),
  'expenses',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.expenses t),
  'inventory_movements',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.inventory_movements t),
  'business_invitations',(select coalesce(jsonb_agg(t),'[]'::jsonb) from public.business_invitations t)
 )) as backup;
