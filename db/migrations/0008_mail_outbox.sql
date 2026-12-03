create table identity.mail_outbox (
 id uuid primary key default gen_random_uuid(),
 payload text not null,
 dedupe_key text not null unique,
 attempts integer not null default 0,
 next_attempt_at timestamptz not null default now(),
 lease_until timestamptz,
 expires_at timestamptz not null,
 sent_at timestamptz,
 last_error text,
 created_at timestamptz not null default now()
);
create index mail_outbox_pending_idx on identity.mail_outbox(next_attempt_at) where sent_at is null;
