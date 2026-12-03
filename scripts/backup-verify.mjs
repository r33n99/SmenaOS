import postgres from 'postgres';
import {spawn} from 'node:child_process';
import {mkdir,rm} from 'node:fs/promises';
import {randomBytes,createHash} from 'node:crypto';
import {createBackup,restoreBackup} from './backup.mjs';
process.loadEnvFile('.env.local');
const source=new URL(process.env.DATABASE_ADMIN_URL);
if(source.hostname!=='127.0.0.1'||source.port!=='55432'||source.pathname!=='/smenaos')throw new Error('Restore verification is limited to the local SmenaOS database');
const name='smena_restore_'+randomBytes(8).toString('hex');
const db=postgres(source.href,{max:1,prepare:false,onnotice:()=>{}});
const target=new URL(source);target.pathname='/'+name;
const runtime=new URL(process.env.DATABASE_URL);runtime.pathname='/'+name;
await mkdir('.data/backups',{recursive:true});
const backup='.data/backups/'+name+'.smena';
try{
 const expected=await createBackup(source.href,process.env.BACKUP_KEY,backup);
 await db.unsafe('create database '+name);
 await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['scripts/db-migrate.mjs'],{stdio:'ignore',env:{...process.env,DATABASE_ADMIN_URL:target.href,DATABASE_URL:runtime.href}});
  child.on('exit',code=>code===0?resolve():reject(new Error('Could not migrate the temporary restore database')));
 });
 const restored=await restoreBackup(target.href,process.env.BACKUP_KEY,backup);
 const restoredDb=postgres(target.href,{max:1,prepare:false});
 try{
  for(const table of Object.keys(expected)){
   const statement='select to_jsonb(t)::text value from '+table+' t order by to_jsonb(t)::text';
   const fingerprint=rows=>createHash('sha256').update(JSON.stringify(rows.map(row=>row.value))).digest('hex');
   if(fingerprint(await db.unsafe(statement))!==fingerprint(await restoredDb.unsafe(statement)))throw new Error('Restored content mismatch: '+table);
  }
 }finally{await restoredDb.end();}
 if(JSON.stringify(restored)!==JSON.stringify(expected))throw new Error('Restore count mismatch');
 console.log('Encrypted backup restored successfully in an isolated empty database. Source unchanged.');
}finally{
 // The database name is a literal prefix plus random hex; never supplied by a user.
 await db.unsafe('drop database if exists '+name+' with (force)');
 await db.end();
 await rm(backup,{force:true});
}
