-- generateId: uuid delegates identity IDs to PostgreSQL.
alter table identity.users alter column id set default extensions.gen_random_uuid();
alter table identity.sessions alter column id set default extensions.gen_random_uuid();
alter table identity.accounts alter column id set default extensions.gen_random_uuid();
alter table identity.verifications alter column id set default extensions.gen_random_uuid();
