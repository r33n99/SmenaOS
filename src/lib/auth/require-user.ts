import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/server/auth";

export async function requireUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || !session.user.emailVerified) {
    redirect("/login");
  }

  return { userId: session.user.id, user: session.user };
}
