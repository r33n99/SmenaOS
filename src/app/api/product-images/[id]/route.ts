import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { auth } from "@/server/auth";
import { userQuery } from "@/server/db";
import { tokenSchema } from "@/features/workspace/schemas";

export const runtime="nodejs";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const session=await auth.api.getSession({headers:await headers()});
  if(!session?.user.emailVerified) return new Response(null,{status:401});
  if(!tokenSchema.safeParse(id).success) return new Response(null,{status:404});
  const [row]=await userQuery<{data:string}>(session.user.id,sql`select encode(data,'base64') data from public.product_images where id=${id}::uuid`);
  if(!row)return new Response(null,{status:404});
  return new Response(Buffer.from(row.data,"base64"),{headers:{"Content-Type":"image/webp","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}});
}
