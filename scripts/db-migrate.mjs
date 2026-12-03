import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import postgres from 'postgres';
import {databaseTls} from '../src/server/db/connection-options.mjs';

try { process.loadEnvFile('.env.local'); } catch(error) { if(error.code !== 'ENOENT') throw error; }
if (!process.env.DATABASE_ADMIN_URL || !process.env.DATABASE_URL) throw new Error('Database URLs are required');
const client = postgres(process.env.DATABASE_ADMIN_URL, { ...databaseTls(process.env.DATABASE_ADMIN_URL), max: 1, prepare: false });
try {
  await client`create table if not exists public.smena_migrations (name text primary key, checksum text not null, applied_at timestamptz not null default now())`;
  const directory = new URL('../db/migrations/', import.meta.url);
  for (const name of (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()) {
    const source = await readFile(new URL(name, directory), 'utf8');
    const checksum = createHash('sha256').update(source).digest('hex');
    const existing = await client`select checksum from public.smena_migrations where name=${name}`;
    if (existing.length) { if(existing[0].checksum !== checksum) throw new Error(`Applied migration changed: ${name}`); continue; }
    await client.begin(async tx => { await tx.unsafe(source); await tx`insert into public.smena_migrations(name,checksum) values(${name},${checksum})`; });
    console.log(`Applied ${name}`);
  }
  const login = new URL(process.env.DATABASE_URL);
  if (login.username !== 'smena_backend') throw new Error('Runtime connection must use smena_backend');
  const password = decodeURIComponent(login.password);
  await client.unsafe(`do $$ begin if not exists(select 1 from pg_roles where rolname='smena_backend') then create role smena_backend login noinherit; end if; end $$`);
  await client.unsafe(`alter role smena_backend password '${password.replaceAll("'", "''")}'`);
  await client`grant smena_app to smena_backend`;
  await client`grant usage on schema identity to smena_backend`;
  await client`grant select, insert, update, delete on all tables in schema identity to smena_backend`;
  await client`revoke all on schema private from smena_backend`;
  console.log('Database migrations and runtime role ready.');
} finally { await client.end(); }
