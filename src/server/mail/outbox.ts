import {createCipheriv,createDecipheriv,createHash,randomBytes} from "node:crypto";
import {sql} from "drizzle-orm";
import {db} from "../db";
import {sendAccountEmail} from "./send";

function key(){const secret=process.env.MAIL_ENCRYPTION_KEY??process.env.BETTER_AUTH_SECRET;if(!secret)throw new Error("Mail encryption key is required");return createHash("sha256").update("smena-mail:"+secret).digest();}
function encrypt(value:unknown){const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key(),iv);const body=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),body]).toString("base64");}
function decrypt(value:string){const buffer=Buffer.from(value,"base64"),cipher=createDecipheriv("aes-256-gcm",key(),buffer.subarray(0,12));cipher.setAuthTag(buffer.subarray(12,28));return JSON.parse(Buffer.concat([cipher.update(buffer.subarray(28)),cipher.final()]).toString()) as {to:string;url:string;kind:"verify"|"reset"};}

export async function queueAccountEmail(to:string,url:string,kind:"verify"|"reset"){
 const payload=encrypt({to,url,kind}),dedupe=createHash("sha256").update(JSON.stringify([to,url,kind])).digest("hex");
 const expires=new Date(Date.now()+(kind==="verify"?86400000:3600000));
 await db.execute(sql`insert into identity.mail_outbox(payload,dedupe_key,expires_at) values(${payload},${dedupe},${expires.toISOString()}::timestamptz) on conflict(dedupe_key) do nothing`);
}

export async function flushMailOutbox(){
 await db.execute(sql`update identity.mail_outbox set payload='' where expires_at<=now() and payload<>'' and (lease_until is null or lease_until<now())`);
 await db.execute(sql`delete from identity.mail_outbox where created_at<now()-interval '30 days' and (sent_at is not null or expires_at<=now())`);
 const rows=await db.execute(sql`update identity.mail_outbox set attempts=attempts+1,lease_until=now()+interval '90 seconds'
 where id in(select id from identity.mail_outbox where sent_at is null and attempts<8 and next_attempt_at<=now() and expires_at>now() and (lease_until is null or lease_until<now()) order by created_at limit 5 for update skip locked)
 returning id,payload,attempts`);
 let sent=0,failed=0;
 await Promise.all(rows.map(async row=>{
  try{
   const message=decrypt(String(row.payload));
   await sendAccountEmail(message.to,message.url,message.kind,String(row.id));
   await db.execute(sql`update identity.mail_outbox set sent_at=now(),lease_until=null,payload='',last_error=null where id=${row.id}`);
   sent++;
  }catch(error){
   const code=error && typeof error==="object" && "code" in error ? String(error.code).slice(0,40) : "DELIVERY_FAILED";
   const retry=new Date(Date.now()+Math.min(3600000,Math.pow(2,Number(row.attempts))*30000));
   await db.execute(sql`update identity.mail_outbox set lease_until=null,last_error=${code},next_attempt_at=${retry.toISOString()}::timestamptz where id=${row.id}`);
   failed++;
  }
 }));
 return {sent,failed};
}
