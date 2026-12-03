-- Better Auth stores rate counters directly, without the normal adapter ID hook.
alter table identity.rate_limits alter column id set default extensions.gen_random_uuid()::text;
