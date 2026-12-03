create schema identity;
revoke all on schema identity from public;
create table identity.users (
 id uuid primary key, name text not null, email text not null unique, email_verified boolean not null default false,
 image text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table identity.sessions (
 id uuid primary key, token text not null unique, expires_at timestamptz not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 ip_address text, user_agent text, user_id uuid not null references identity.users(id) on delete cascade
);
create index sessions_user_idx on identity.sessions(user_id);
create table identity.accounts (
 id uuid primary key, account_id text not null, provider_id text not null, user_id uuid not null references identity.users(id) on delete cascade,
 access_token text, refresh_token text, id_token text, access_token_expires_at timestamptz, refresh_token_expires_at timestamptz,
 scope text, password text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(provider_id, account_id)
);
create index accounts_user_idx on identity.accounts(user_id);
create table identity.verifications (
 id uuid primary key, identifier text not null, value text not null, expires_at timestamptz not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index verifications_identifier_idx on identity.verifications(identifier);
create table identity.rate_limits (id text primary key, key text not null unique, count integer not null, last_request bigint not null);

do $$ begin
 if not exists(select 1 from pg_roles where rolname='smena_app') then create role smena_app nologin; end if;
 if not exists(select 1 from pg_roles where rolname='smena_anon') then create role smena_anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='smena_admin') then create role smena_admin nologin; end if;
end $$;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
grant usage on schema public, extensions to smena_app;
create schema if not exists private;
create function private.current_user_id() returns uuid language sql stable set search_path='' as $$
 select nullif(current_setting('app.user_id', true), '')::uuid;
$$;
revoke all on function private.current_user_id() from public;
grant execute on function private.current_user_id() to smena_app;
