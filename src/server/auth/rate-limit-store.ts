import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "../db";

export class AuthRateLimitError extends Error {}

export async function consumeAuthCounter(key: string, max: number, now = Date.now()) {
  const result = await db.execute(sql`
    insert into identity.rate_limits(id,key,count,last_request) values(${randomUUID()},${key},1,${now})
    on conflict(key) do update set
      count=case when identity.rate_limits.last_request < ${now - 60000} then 1 else identity.rate_limits.count+1 end,
      last_request=case when identity.rate_limits.last_request < ${now - 60000} then ${now} else identity.rate_limits.last_request end
    returning count
  `);
  if (Number(result[0].count) > max) throw new AuthRateLimitError();
}
