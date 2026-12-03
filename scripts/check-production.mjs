import postgres from 'postgres';
import nodemailer from 'nodemailer';
import {databaseTls} from '../src/server/db/connection-options.mjs';

// Use an explicitly named production file; never silently reuse local credentials.
if(process.env.SMENA_ENV_FILE)process.loadEnvFile(process.env.SMENA_ENV_FILE);
const local=host=>['localhost','127.0.0.1','[::1]','0.0.0.0','::'].includes(host);
function required(name,min=1){const value=process.env[name];if(!value||value.length<min||/change-me|replace-with/i.test(value))throw new Error('Configure '+name);return value;}
try{
 const origin=new URL(required('BETTER_AUTH_URL'));
 if(origin.protocol!=='https:'||local(origin.hostname)||origin.username||origin.password)throw new Error('Use a public canonical HTTPS origin');
 if(new URL(required('NEXT_PUBLIC_SITE_URL')).origin!==origin.origin)throw new Error('Application origins must match');
 if(process.env.SMENA_DEMO_MODE==='1'||process.env.ALLOW_LOCAL_MAIL==='1')throw new Error('Development modes cannot be used for public launch');
 required('BETTER_AUTH_SECRET',32);required('CRON_SECRET',32);required('BACKUP_KEY',32);required('TRUSTED_CLIENT_IP_HEADER');
 const url=new URL(required('DATABASE_URL'));
 if(url.username!=='smena_backend'||local(url.hostname)||!url.searchParams.has('sslmode')||url.searchParams.get('sslmode')==='disable')throw new Error('Use a restricted remote runtime connection with TLS');
 if(process.env.DATABASE_ADMIN_URL)throw new Error('Remove DATABASE_ADMIN_URL from the application environment after migrating');
 const host=required('SMTP_HOST'),from=required('MAIL_FROM'),port=Number(process.env.SMTP_PORT??587);
 if(local(host)||!from.match(/@[^>\s]+\.[^>\s]+/))throw new Error('Configure an external SMTP sender');
 const user=required('SMTP_USER'),pass=required('SMTP_PASSWORD');
 const client=postgres(url.href,{...databaseTls(url.href),max:1,prepare:false,connect_timeout:10});
 try{
  const [role]=await client`select rolsuper,rolbypassrls,rolcreaterole,rolcreatedb,rolinherit from pg_roles where rolname=current_user`;
  if(!role||Object.values(role).some(Boolean))throw new Error('Runtime role has excessive privileges');
  await client.begin(async tx=>{
   await tx`select set_config('app.user_id','',true)`;await tx`set local role smena_app`;
   const [row]=await tx`select count(*)::int n from public.businesses`;
   if(row.n!==0)throw new Error('Tenant isolation failed without an identity');
  });
 }finally{await client.end();}
 const smtp=nodemailer.createTransport({host,port,secure:port===465,requireTLS:port!==465,connectionTimeout:10000,socketTimeout:20000,auth:{user,pass}});
 try{await smtp.verify();}finally{smtp.close();}
 console.log('Production configuration, restricted DB role, anonymous isolation and SMTP connection verified. DNS and real inbox delivery still require a live test.');
}catch(error){console.error(error instanceof Error?error.message:'Production verification failed');process.exitCode=1;}
