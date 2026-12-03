// Run next to the app on a persistent host, or call /api/internal/mail from a scheduler.
try{process.loadEnvFile(process.env.SMENA_ENV_FILE??'.env.local');}catch(error){if(error.code!=='ENOENT')throw error;}
const origin=process.env.BETTER_AUTH_URL,secret=process.env.CRON_SECRET;
if(!origin||!secret)throw new Error('BETTER_AUTH_URL and CRON_SECRET are required');
let stopping=false;
process.on('SIGINT',()=>{stopping=true;});process.on('SIGTERM',()=>{stopping=true;});
while(!stopping){
 try{
  const response=await fetch(new URL('/api/internal/mail',origin),{headers:{Authorization:'Bearer '+secret},signal:AbortSignal.timeout(60000)});
  if(!response.ok)console.error('Mail worker: HTTP '+response.status);
  else {const result=await response.json();if(result.failed)console.error('Mail worker: failed deliveries '+result.failed);}
 }catch{console.error('Mail worker could not reach the application');}
 if(process.argv.includes('--once'))break;
 await new Promise(resolve=>setTimeout(resolve,30000));
}
