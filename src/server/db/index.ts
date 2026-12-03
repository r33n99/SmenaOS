import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { sql, type SQL } from "drizzle-orm";
import * as schema from "./schema";
import { databaseTls } from "./connection-options.mjs";

const globalDb = globalThis as unknown as { smenaSql?: ReturnType<typeof postgres> };
function connect() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL не настроен");
  return postgres(process.env.DATABASE_URL, { ...databaseTls(process.env.DATABASE_URL), max: 8, prepare: false, idle_timeout: 20, connect_timeout: 10 });
}
export const connection = globalDb.smenaSql ?? connect();
if (process.env.NODE_ENV !== "production") globalDb.smenaSql = connection;
export const db = drizzle(connection, { schema });

// Identity is derived from the verified server session, never from request body.
export async function userQuery<T>(userId: string, statement: SQL): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    await tx.execute(sql`set local role smena_app`);
    const result = await tx.execute(statement);
    return JSON.parse(JSON.stringify(result)) as T[];
  });
}
