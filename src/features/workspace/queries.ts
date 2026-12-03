import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { workspaceStore } from "@/server/workspace/store";

export const getMemberships = cache(async () => {
  const { userId } = await requireUser();
  const store = workspaceStore(userId);
  const memberships = await store.memberships();
  return { userId, store, memberships };
});

export const requireWorkspace = cache(async () => {
  const context = await getMemberships();
  if (!context.memberships.length) redirect("/onboarding");
  const selected = (await cookies()).get("smena-business")?.value;
  const member = context.memberships.find(item => item.business_id === selected) ?? context.memberships[0];
  const locations = await context.store.locations(member.business_id);
  return { ...context, member, business: member.businesses, locations };
});

export async function getReport(from: string, to: string, location?: string, offset = 0, limit = 50) {
  const { store, business } = await requireWorkspace();
  return store.report(business.id, from, to, location || null, offset, limit);
}
