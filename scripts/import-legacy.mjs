import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
process.loadEnvFile('.env.local');
const source = JSON.parse(await readFile('.data/legacy-export.json','utf8'));
const backup = (source.rows ?? source.result ?? source.data)?.[0]?.backup;
if (!backup || backup.source !== 'ndmvyobdzlugabbzihez') throw new Error('Unexpected export format or source');
const client = postgres(process.env.DATABASE_ADMIN_URL, { max: 1 });
try {
 await client.begin(async tx => {
  for (const user of backup.users) {
   const existing = await tx`select id from identity.users where id=${user.id} or email=${user.email}`;
   if (existing.length) { if(existing[0].id !== user.id) throw new Error('Existing email belongs to a different identity'); continue; }
   await tx`insert into identity.users(id,name,email,email_verified,created_at,updated_at) values(${user.id},${user.name},${user.email},${user.email_verified},${user.created_at},${user.updated_at})`;
   if(user.password) await tx`insert into identity.accounts(id,account_id,provider_id,user_id,password) values(${randomUUID()},${user.id},'credential',${user.id},${user.password})`;
  }
  for(const table of ['businesses','business_members','locations','member_locations','products','location_products','shifts','sales','sale_items','expenses','inventory_movements','business_invitations']) {
   const rows = backup.tables[table] ?? [];
   for (const row of rows) {
    const values={...row};
    // Generated values are recalculated by PostgreSQL.
    if(table === 'sale_items') delete values.subtotal;
    await tx`insert into ${tx('public',table)} ${tx(values)} on conflict do nothing`;
   }
  }
 });
 console.log(JSON.stringify({ importedUsers: backup.users.length, sourceRows: Object.fromEntries(Object.entries(backup.tables).map(([table,rows])=>[table,rows.length])) }));
} finally { await client.end(); }
