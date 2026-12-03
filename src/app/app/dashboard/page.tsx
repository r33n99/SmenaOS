import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireWorkspace, getReport } from "@/features/workspace/queries";
import { ReportTable } from "@/features/workspace/components/report-table";
import { money } from "@/features/workspace/schemas";
import { isDemoMode } from "@/features/demo/mode";
import { DashboardPreview } from "@/features/demo/preview";

export const metadata = { title: "Обзор" };

export default async function DashboardPage() {
  if (isDemoMode) return <DashboardPreview />;
  const { store, business, member, locations } = await requireWorkspace();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: business.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const from = `${today}T00:00:00+06:00`;
  const to = new Date(new Date(from).getTime() + 86400000).toISOString();
  const [summary, recent, open] = await Promise.all([
    store.summary(business.id, from, to),
    getReport(new Date(new Date(from).getTime() - 30 * 86400000).toISOString(), to, undefined, 0, 5),
    store.openShifts(business.id),
  ]);
  const active = open.find(shift => shift.employee_member_id === member.id);
  return (
    <main className="mx-auto max-w-7xl space-y-8 px-5 py-8 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Бизнес под контролем
          </h1>
          <p className="mt-2 text-muted-foreground">
            Результаты смен, открытых сегодня · {today} · Бишкек
          </p>
        </div>
        <Button size="lg" asChild>
          <Link href={active ? `/app/shifts/${active.id}` : "/app/shifts"}>
            {active ? "Записать продажу" : "Открыть смену"}
          </Link>
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Продажи", money(summary.revenue, business.currency)],
          ["Расходы", money(summary.expenses, business.currency)],
          [
            "Расхождение закрытых касс",
            money(summary.difference, business.currency),
          ],
          ["Открытых смен сейчас", String(summary.open_count)],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {label}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold tabular-nums">
              {value}
            </CardContent>
          </Card>
        ))}
      </div>
      {!locations.length && (
        <Card>
          <CardContent className="py-6">
            У вас пока нет назначенных точек. Попросите владельца прислать
            приглашение на нужную точку.
          </CardContent>
        </Card>
      )}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold">Последние смены</h2>
          <Link className="text-sm text-primary underline" href="/app/reports">
            Все отчёты
          </Link>
        </div>
        <ReportTable
          shifts={recent}
          locations={locations}
          currency={business.currency}
          timezone={business.timezone}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Ожидаемая касса = наличные на начало + наличные продажи − наличные
        расходы. Оплата картой и переводы в кассу не входят.
      </p>
    </main>
  );
}
