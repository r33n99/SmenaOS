import {timingSafeEqual} from "node:crypto";
import {flushMailOutbox} from "@/server/mail/outbox";
export const runtime="nodejs";
export const maxDuration=60;
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET,provided=request.headers.get("authorization")??"";
 const expected=Buffer.from("Bearer "+secret),received=Buffer.from(provided);
 if(!secret || received.length!==expected.length || !timingSafeEqual(received,expected))return new Response(null,{status:401});
 return Response.json(await flushMailOutbox(),{headers:{"Cache-Control":"no-store"}});
}
