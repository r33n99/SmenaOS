import { spawn } from 'node:child_process';
import { connect } from 'node:net';

const children=[];
const run=(file,args=[],ipc=false)=>{
 const child=spawn(process.execPath,[file,...args],{stdio:ipc?['inherit','inherit','inherit','ipc']:'inherit'});
 child.on('message',message=>{if(message==='ready')child.smenaReady=true;});children.push(child);return child;
};
const listening=port=>new Promise(resolve=>{const socket=connect({host:'127.0.0.1',port});socket.once('connect',()=>{socket.destroy();resolve(true);});socket.once('error',()=>resolve(false));});
async function ready(port,child){for(let i=0;i<200;i++){if(child.smenaReady && await listening(port))return;if(child.exitCode!==null)throw new Error(`Service failed on port ${port}`);await new Promise(resolve=>setTimeout(resolve,200));}throw new Error(`Service not ready on port ${port}`);}
function stop(){for(const child of children)child.kill('SIGINT');}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
try {
 if(!await listening(55432))await ready(55432,run('scripts/dev-db.mjs',[],true));
 await new Promise((resolve,reject)=>run('scripts/db-migrate.mjs').on('exit',code=>code===0?resolve():reject(new Error('Migration failed'))));
 if(!await listening(2525))await ready(2525,run('scripts/dev-mail.mjs',[],true));
 run('node_modules/next/dist/bin/next',['dev','--hostname','127.0.0.1','--port','3010']).on('exit',code=>{stop();process.exitCode=code??1;});
 run('scripts/mail-worker.mjs');
} catch(error){console.error(error.message);stop();process.exitCode=1;}
