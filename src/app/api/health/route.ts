import {sql} from "drizzle-orm";
import {db} from "@/server/db";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(){
 try{
  const [role]=await db.execute(sql`select rolname,rolsuper,rolbypassrls from pg_roles where rolname=current_user`);
  if(role.rolname!=="smena_backend"||role.rolsuper||role.rolbypassrls)throw new Error("Invalid runtime role");
  const mail=Boolean(process.env.SMTP_HOST&&process.env.MAIL_FROM);
  if(process.env.NODE_ENV==="production"&&!mail)return Response.json({status:"not_ready"},{status:503});
  return Response.json({status:"ok"},{headers:{"Cache-Control":"no-store"}});
 }catch{return Response.json({status:"not_ready"},{status:503,headers:{"Cache-Control":"no-store"}});}
}
