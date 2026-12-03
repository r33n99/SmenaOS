import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

await mkdir('.data', { recursive: true });
let messages;
try { messages = JSON.parse(await readFile('.data/mailbox.json','utf8')); } catch(error) { if(error.code !== 'ENOENT') throw error; messages=[]; }
let saving=Promise.resolve();
const smtp = new SMTPServer({ authOptional:true, disabledCommands:['STARTTLS','AUTH'], size:1024*1024,
 onData(stream, _session, callback) {
  simpleParser(stream).then(parsed => {
   messages.unshift({ id:randomUUID(), date:new Date().toISOString(), from:parsed.from?.text ?? '', to:parsed.to?.text ?? '', subject:parsed.subject ?? '', html:parsed.html || '', text:parsed.text || '' });
   messages=messages.slice(0,100);
   saving=saving.then(()=>writeFile('.data/mailbox.json',JSON.stringify(messages)));
   saving.then(()=>callback(),error=>callback(error));
  }).catch(error=>callback(error));
 },
});
const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const web = createServer((request,response)=>{
 if(!['localhost:8025','127.0.0.1:8025'].includes(request.headers.host)) {response.writeHead(403).end();return;}
 const url=new URL(request.url,'http://localhost:8025');
 response.setHeader('Cache-Control','no-store');
 response.setHeader('X-Content-Type-Options','nosniff');
 if(request.method !== 'GET') {response.writeHead(405).end();return;}
 if(url.pathname==='/api/messages') {response.setHeader('Content-Type','application/json');response.end(JSON.stringify(messages.map(({id,date,from,to,subject})=>({id,date,from,to,subject}))));return;}
 const id=url.pathname.split('/').at(-1);
 const message=messages.find(message=>message.id===id);
 if(url.pathname.startsWith('/api/messages/') && message) {response.setHeader('Content-Type','application/json');response.end(JSON.stringify(message));return;}
 response.setHeader('Content-Type','text/html; charset=utf-8');
 response.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-src 'self'; base-uri 'none'; form-action 'none'");
 if(url.pathname.startsWith('/message/') && message) {response.end(message.html || `<pre>${escape(message.text)}</pre>`);return;}
 response.end(`<!doctype html><html lang="ru"><meta charset="utf-8"><title>Письма SmenaOS · локально</title><h1>Письма SmenaOS</h1><p>Локальный ящик разработки. Письма не отправляются в интернет.</p><p><a href="/">Обновить</a> · <a href="http://localhost:3010/login">Войти в SmenaOS</a></p><ul>${messages.map(message=>`<li><a href="/?message=${message.id}">${escape(message.subject)}</a> — ${escape(message.to)} · ${escape(message.date)}</li>`).join('')}</ul>${url.searchParams.has('message') && messages.some(message=>message.id===url.searchParams.get('message')) ? `<iframe title="Письмо" width="100%" height="700" sandbox="allow-top-navigation-by-user-activation" src="/message/${escape(url.searchParams.get('message'))}"></iframe>` : ''}</html>`);
});
smtp.listen(2525,'127.0.0.1'); web.listen(8025,'127.0.0.1',()=>{console.log('Local mail: http://localhost:8025 · SMTP 127.0.0.1:2525 · no outbound delivery');process.send?.('ready');});
function close(){smtp.close();web.close();process.exit(0);}
process.on('SIGINT',close);process.on('SIGTERM',close);
