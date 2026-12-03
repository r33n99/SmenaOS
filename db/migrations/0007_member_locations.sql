create function private.manage_member_locations(p_business uuid,p_member uuid,p_active boolean,p_locations uuid[])
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_locations is null or cardinality(p_locations) not between 1 and 100 or
 (select count(distinct l.id) from public.locations l where l.id=any(p_locations) and l.business_id=p_business and l.is_active)<>cardinality(p_locations)
 then raise exception 'INVALID_INPUT'; end if;
 perform private.manage_member(p_business,p_member,p_active,p_locations[1]);
 insert into public.member_locations(business_id,member_id,location_id)
 select p_business,p_member,u.id from unnest(p_locations) with ordinality as u(id,n) where n>1;
end; $$;
create function public.manage_member_locations(p_business uuid,p_member uuid,p_active boolean,p_locations uuid[])
returns void language sql security invoker set search_path='' as $$ select private.manage_member_locations(p_business,p_member,p_active,p_locations); $$;
revoke all on function private.manage_member_locations(uuid,uuid,boolean,uuid[]),public.manage_member_locations(uuid,uuid,boolean,uuid[]) from public,smena_anon;
grant execute on function private.manage_member_locations(uuid,uuid,boolean,uuid[]),public.manage_member_locations(uuid,uuid,boolean,uuid[]) to smena_app;
