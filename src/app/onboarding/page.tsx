import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Brand } from "@/components/layout/brand";
import { JoinForm, WorkspaceForm } from "@/features/workspace/components/forms";
import { getMemberships } from "@/features/workspace/queries";
import { redirect } from "next/navigation";
import { isDemoMode } from "@/features/demo/mode";

export const metadata = { title: "Настройка бизнеса" };

export default async function OnboardingPage() {
  if (isDemoMode) redirect("/app/dashboard");
  const { memberships } = await getMemberships();
  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <Brand />
      <h1 className="mt-10 text-3xl font-semibold">Начнём с вашего бизнеса</h1>
      <p className="mt-2 text-muted-foreground">
        Создайте первую точку или подключитесь к команде по приглашению.
      </p>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {!memberships.length && (
          <Card>
            <CardHeader>
              <CardTitle>Я владелец</CardTitle>
            </CardHeader>
            <CardContent>
              <WorkspaceForm />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Подключиться к команде</CardTitle>
          </CardHeader>
          <CardContent>
            <JoinForm />
          </CardContent>
        </Card>
      </div>
      {memberships.length > 0 && (
        <Link
          className="mt-6 inline-block text-primary underline"
          href="/app/dashboard"
        >
          Вернуться в рабочий кабинет
        </Link>
      )}
    </main>
  );
}
