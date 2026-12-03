import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { consumeAuthCounter } from "./rate-limit-store";
export { AuthRateLimitError } from "./rate-limit-store";

// Better Auth's HTTP limiter does not cover server-side auth.api calls.
export async function limitAuthAction(action: string, email = "", limit = 5) {
  const requestHeaders = await headers();
  const ipHeader = process.env.TRUSTED_CLIENT_IP_HEADER;
  if (process.env.NODE_ENV === "production" && !ipHeader) throw new Error("Configure TRUSTED_CLIENT_IP_HEADER behind a trusted reverse proxy");
  const ip = ipHeader ? requestHeaders.get(ipHeader) ?? "unknown" : "local";
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is required");
  const now = Date.now();
  for (const [scope, value, max] of [["address", email.trim().toLowerCase(), limit], ["ip", ip, 30]] as const) {
    const digest = createHmac("sha256", secret).update(value).digest("hex");
    const key = `action:${action}:${scope}:${digest}`;
    await consumeAuthCounter(key, max, now);
  }
}
