import Link from "next/link";
import {MemberAccess} from "@/features/workspace/components/member-access";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  InvitationForm,
  LocationForm,
} from "@/features/workspace/components/forms";
import { requireWorkspace } from "@/features/workspace/queries";
import { dateTime } from "@/features/workspace/schemas";
import { isDemoMode } from "@/features/demo/mode";
import { TeamPreview } from "@/features/demo/preview";

export const metadata = { title: "Команда и точки" };

export default async function TeamPage() {
  if (isDemoMode) return <TeamPreview />;
  const { member, locations, store, business } = await requireWorkspace();
  if (member.role !== "OWNER")
    return (
      <main className="mx-auto max-w-7xl px-5 py-8">
        <h1 className="text-2xl font-semibold">Командой управляет владелец</h1>
        <Link
          className="mt-4 inline-block text-primary underline"
          href="/onboarding"
        >
          Подключиться по приглашению
        </Link>
      </main>
    );
  const [team, invitations, assignments] = await Promise.all([store.team(business.id), store.invitations(business.id),store.assignments(business.id)]);
  return (
    <main className="mx-auto max-w-7xl space-y-8 px-5 py-8 lg:px-8">
      <h1 className="text-3xl font-semibold">Команда и точки</h1>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Пригласить сотрудника</CardTitle>
          </CardHeader>
          <CardContent>
            <InvitationForm locations={locations} />
            <p className="mt-4 text-xs text-muted-foreground">
              Сотрудник получает доступ только к выбранной точке. Приглашение
              передаётся кодом; письмо автоматически не отправляется.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Добавить точку</CardTitle>
          </CardHeader>
          <CardContent>
            <LocationForm />
          </CardContent>
        </Card>
      </div>
      <section>
        <h2 className="mb-4 text-xl font-semibold">Сотрудники</h2>
        <div className="divide-y rounded-xl border bg-card">
          {team.map((person) => (
            <div
              className="flex flex-wrap items-center justify-between gap-3 p-4"
              key={person.id}
            >
              <div className="min-w-0">
                <p className="break-words font-medium">
                  {person.full_name || person.email}
                </p>
                <p className="mt-1 break-all text-sm text-muted-foreground">
                  {person.email} ·{" "}
                  {person.role === "OWNER"
                    ? "Владелец"
                    : person.role === "MANAGER"
                      ? "Менеджер"
                      : "Сотрудник"}{" "}
                  · {person.is_active ? "Активен" : "Доступ отключён"}
                </p>
              </div>
              {person.role !== "OWNER" && (
                <MemberAccess memberId={person.id} active={person.is_active} locations={locations} assigned={assignments.filter(a=>a.member_id===person.id).map(a=>a.location_id)}/>
              )}
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-xl font-semibold">Точки</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {locations.map((location) => (
            <Card key={location.id}>
              <CardContent className="py-5">
                <p className="font-medium">{location.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {location.address || "Адрес не указан"}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-xl font-semibold">
          Последние 20 ожидающих приглашений
        </h2>
        <div className="space-y-2">
          {invitations?.length ? (
            invitations.map((invitation) => (
              <p
                key={invitation.id}
                className="break-words rounded-lg border bg-card p-3 text-sm"
              >
                {invitation.email} · до{" "}
                {dateTime(invitation.expires_at, business.timezone)}
              </p>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">
              Нет ожидающих приглашений.
            </p>
          )}
        </div>
      </section>
      <Link className="text-sm text-primary underline" href="/onboarding">
        Подключиться к другому бизнесу по приглашению
      </Link>
    </main>
  );
}
