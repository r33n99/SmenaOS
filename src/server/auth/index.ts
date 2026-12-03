import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { nextCookies } from "better-auth/next-js";
import { after } from "next/server";
import { db } from "../db";
import * as schema from "../db/schema";
import { appOrigin } from "../config";
import { queueAccountEmail,flushMailOutbox } from "../mail/outbox";
import { password } from "./password";

export const auth = betterAuth({
  appName: "SmenaOS", baseURL: appOrigin(), secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  advanced: {
    database: { generateId: "uuid" }, cookiePrefix: "smenaos",
    ...(process.env.TRUSTED_CLIENT_IP_HEADER ? { ipAddress: { ipAddressHeaders: [process.env.TRUSTED_CLIENT_IP_HEADER] } } : {}),
  },
  trustedOrigins: [appOrigin()],
  emailAndPassword: {
    enabled: true, requireEmailVerification: true, minPasswordLength: 8, maxPasswordLength: 72, password,
    revokeSessionsOnPasswordReset: true, resetPasswordTokenExpiresIn: 3600,
    sendResetPassword: async ({ user, url }) => { await queueAccountEmail(user.email,url,"reset");after(flushMailOutbox); },
  },
  emailVerification: {
    sendOnSignUp: true, sendOnSignIn: true, autoSignInAfterVerification: false, expiresIn: 86400,
    sendVerificationEmail: async ({ user, url }) => { await queueAccountEmail(user.email,url,"verify");after(flushMailOutbox); },
  },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60, cookieCache: { enabled: false } },
  rateLimit: { enabled: true, storage: "database", window: 60, max: 30 },
  plugins: [nextCookies()],
});
