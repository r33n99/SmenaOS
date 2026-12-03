import EmbeddedPostgres from 'embedded-postgres';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';

await mkdir('.data', { recursive: true });
const credentialsPath = '.data/postgres-credentials.json';
let credentials;
try { credentials = JSON.parse(await readFile(credentialsPath, 'utf8')); }
catch (error) {
  if (error.code !== 'ENOENT') throw error;
  credentials = { admin: randomBytes(32).toString('hex'), backend: randomBytes(32).toString('hex') };
  await writeFile(credentialsPath, JSON.stringify(credentials));
}
const pg = new EmbeddedPostgres({ databaseDir: resolve('.data/postgres'), user: 'postgres', password: credentials.admin, port: 55432, persistent: true, authMethod: 'scram-sha-256', postgresFlags: ['-c', 'listen_addresses=127.0.0.1'], onLog: () => {}, onError: (message) => console.error(message) });
try { await access('.data/postgres/PG_VERSION'); } catch { await pg.initialise(); }
await pg.start();
const admin = pg.getPgClient('postgres', '127.0.0.1');
await admin.connect();
if (!(await admin.query("select 1 from pg_database where datname='smenaos'")).rowCount) await admin.query('create database smenaos');
await admin.end();
let environment = await readFile('.env.local', 'utf8').catch(error => { if(error.code === 'ENOENT') return ''; throw error; });
const values = {
 DATABASE_ADMIN_URL: `postgres://postgres:${credentials.admin}@127.0.0.1:55432/smenaos`,
 DATABASE_URL: `postgres://smena_backend:${credentials.backend}@127.0.0.1:55432/smenaos`,
 BETTER_AUTH_URL: 'http://localhost:3010', BETTER_AUTH_SECRET: randomBytes(48).toString('hex'),
 BACKUP_KEY: randomBytes(48).toString('hex'), CRON_SECRET: randomBytes(48).toString('hex'),
 NEXT_PUBLIC_SITE_URL: 'http://localhost:3010', SMTP_HOST: '127.0.0.1', SMTP_PORT: '2525',
 MAIL_FROM: 'SmenaOS <no-reply@smenaos.local>', SMENA_DEMO_MODE: '0',
};
for (const [key, value] of Object.entries(values)) {
 if (['BETTER_AUTH_SECRET','BACKUP_KEY','CRON_SECRET'].includes(key) && new RegExp(`^${key}=`, 'm').test(environment)) continue;
 const line = `${key}=${value}`;
 environment = new RegExp(`^${key}=`, 'm').test(environment) ? environment.replace(new RegExp(`^${key}=[^\\r\\n]*`, 'm'), line) : environment + '\n' + line;
}
await writeFile('.env.local', environment);
console.log('Independent PostgreSQL ready on 127.0.0.1:55432. Data: .data/postgres.');
process.send?.('ready');
const stop = async () => { await pg.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
await new Promise(() => {});
