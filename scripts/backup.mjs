import postgres from 'postgres';
import {gzipSync,gunzipSync} from 'node:zlib';
import {randomBytes,scryptSync,createCipheriv,createDecipheriv} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {databaseTls} from '../src/server/db/connection-options.mjs';

const tables=['identity.users','identity.accounts','identity.sessions','identity.verifications','identity.rate_limits','identity.mail_outbox','public.profiles','public.businesses','public.business_members','public.locations','public.member_locations','public.product_images','public.products','public.location_products','public.shifts','public.sales','public.sale_items','public.expenses','public.inventory_movements','public.business_invitations'];
const ident=value=>{if(!/^[a-z_][a-z_0-9]*$/.test(value))throw new Error('Invalid schema identifier');return '"'+value+'"';};
const connect=url=>postgres(url,{...databaseTls(url),max:1,prepare:false,onnotice:()=>{}});
function encrypt(data,secret){const salt=randomBytes(16),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',scryptSync(secret,salt,32),iv);const body=Buffer.concat([cipher.update(gzipSync(JSON.stringify(data))),cipher.final()]);return Buffer.concat([Buffer.from('SMENA1'),salt,iv,cipher.getAuthTag(),body]);}
function decrypt(data,secret){if(data.subarray(0,6).toString()!=='SMENA1')throw new Error('Unknown backup format');const cipher=createDecipheriv('aes-256-gcm',scryptSync(secret,data.subarray(6,22),32),data.subarray(22,34));cipher.setAuthTag(data.subarray(34,50));return JSON.parse(gunzipSync(Buffer.concat([cipher.update(data.subarray(50)),cipher.final()])).toString());}

export async function createBackup(url,secret,file){
 if(!secret||secret.length<32)throw new Error('BACKUP_KEY must contain at least 32 characters');
 const db=connect(url);
 try{
  const snapshot=await db.begin('isolation level repeatable read read only',async tx=>{
   const migrations=await tx`select name,checksum from public.smena_migrations order by name`;
   const data={};for(const table of tables)data[table]=(await tx.unsafe('select to_jsonb(t) value from '+table+' t')).map(row=>row.value);
   return {version:1,createdAt:new Date().toISOString(),migrations,data};
  });
  await writeFile(file,encrypt(snapshot,secret),{flag:'wx',mode:0o600});
  return Object.fromEntries(tables.map(table=>[table,snapshot.data[table].length]));
 }finally{await db.end();}
}

export async function restoreBackup(url,secret,file){
 const snapshot=decrypt(await readFile(file),secret);
 if(snapshot.version!==1||tables.some(table=>!Array.isArray(snapshot.data?.[table])))throw new Error('Incomplete backup');
 const db=connect(url);
 try{
  return await db.begin(async tx=>{
   const migrations=await tx`select name,checksum from public.smena_migrations order by name`;
   if(JSON.stringify(migrations)!==JSON.stringify(snapshot.migrations))throw new Error('Apply exactly the backup schema migrations to the empty destination first');
   for(const table of tables){const [row]=await tx.unsafe('select exists(select 1 from '+table+') as populated');if(row.populated)throw new Error('Restore requires an empty destination: '+table);}
   await tx`alter table identity.users disable trigger user`;
   for(const table of tables){
    const [schema,name]=table.split('.');
    const columns=await tx`select a.attname from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname=${schema} and c.relname=${name} and a.attnum>0 and not a.attisdropped and a.attgenerated='' order by a.attnum`;
    const fields=columns.map(column=>ident(column.attname)).join(',');
    for(const row of snapshot.data[table])await tx.unsafe('insert into '+table+' ('+fields+') select '+fields+' from jsonb_populate_record(null::'+table+',$1::jsonb)',[row]);
   }
   await tx`alter table identity.users enable trigger user`;
   return Object.fromEntries(tables.map(table=>[table,snapshot.data[table].length]));
  });
 }finally{await db.end();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{process.loadEnvFile(process.env.SMENA_ENV_FILE??'.env.local');}catch(error){if(error.code!=='ENOENT')throw error;}
 const [command,file]=process.argv.slice(2);
 if(command==='create'){
  await mkdir('.data/backups',{recursive:true});
  const target=file??'.data/backups/smenaos-'+new Date().toISOString().replaceAll(':','-')+'.smena';
  await createBackup(process.env.DATABASE_ADMIN_URL,process.env.BACKUP_KEY,target);
  console.log('Encrypted application backup saved: '+target);
 }else if(command==='restore'&&file){
  if(!process.env.RESTORE_DATABASE_URL)throw new Error('Set RESTORE_DATABASE_URL to a new empty database; existing data is never overwritten');
  await restoreBackup(process.env.RESTORE_DATABASE_URL,process.env.BACKUP_KEY,file);
  console.log('Application data restored into the empty destination');
 }else throw new Error('Use: backup.mjs create [file] or restore <file>');
}
