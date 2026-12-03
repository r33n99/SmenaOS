import { cookies, headers } from "next/headers";
import { auth } from "@/server/auth";
import { workspaceStore } from "@/server/workspace/store";
import { shiftHistory, HistoryInputError } from "@/server/workspace/history";
import { historyFiltersSchema } from "@/features/workspace/history";
import { tokenSchema } from "@/features/workspace/schemas";

export const runtime = "nodejs";
function json(body: unknown, status = 200) { return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } }); }

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return json({ message: "Войдите в аккаунт" }, 401);
  const { id } = await params;
  if (!tokenSchema.safeParse(id).success) return json({ message: "Смена не найдена" }, 404);
  const query = new URL(request.url).searchParams;
  const filters = historyFiltersSchema.safeParse(Object.fromEntries(query));
  if (!filters.success) return json({ message: "Проверьте фильтры истории" }, 400);
  try {
    const store = workspaceStore(session.user.id), memberships = await store.memberships();
    const selected = (await cookies()).get("smena-business")?.value;
    const member = memberships.find(item => item.business_id === selected) ?? memberships[0];
    if (!member || !await store.shift(member.business_id, id)) return json({ message: "Смена не найдена" }, 404);
    return json(await shiftHistory(session.user.id, member.business_id, id, filters.data, query.get("cursor")));
  } catch (error) {
    return json({ message: error instanceof HistoryInputError ? error.message : "Не удалось загрузить историю. Повторите запрос" }, error instanceof HistoryInputError ? 400 : 500);
  }
}
