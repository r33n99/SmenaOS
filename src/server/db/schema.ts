import { pgSchema, text, uuid, boolean, timestamp, index, integer, bigint } from "drizzle-orm/pg-core";

const identity = pgSchema("identity");
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
export const user = identity.table("users", {
  id: uuid("id").defaultRandom().primaryKey(), name: text("name").notNull(), email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false), image: text("image"),
  createdAt: created(), updatedAt: updated(),
});
export const session = identity.table("sessions", {
  id: uuid("id").defaultRandom().primaryKey(), token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(), createdAt: created(), updatedAt: updated(),
  ipAddress: text("ip_address"), userAgent: text("user_agent"),
  userId: uuid("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, (table) => [index("sessions_user_idx").on(table.userId)]);
export const account = identity.table("accounts", {
  id: uuid("id").defaultRandom().primaryKey(), accountId: text("account_id").notNull(), providerId: text("provider_id").notNull(),
  userId: uuid("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"), refreshToken: text("refresh_token"), idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }), refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"), password: text("password"), createdAt: created(), updatedAt: updated(),
}, (table) => [index("accounts_user_idx").on(table.userId)]);
export const verification = identity.table("verifications", {
  id: uuid("id").defaultRandom().primaryKey(), identifier: text("identifier").notNull(), value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(), createdAt: created(), updatedAt: updated(),
}, (table) => [index("verifications_identifier_idx").on(table.identifier)]);
export const rateLimit = identity.table("rate_limits", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()), key: text("key").notNull().unique(),
  count: integer("count").notNull(), lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});
