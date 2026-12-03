import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OpenShiftForm } from "@/features/workspace/components/forms";
import { requireWorkspace } from "@/features/workspace/queries";
import { dateTime } from "@/features/workspace/schemas";
import { isDemoMode } from "@/features/demo/mode";
import { ShiftsPreview } from "@/features/demo/preview";

export const metadata = { title: "Смены" };

export default async function ShiftsPage() {
  if (isDemoMode) return <ShiftsPreview />;
  const { store, business, locations, member } = await requireWorkspace();
  const open = await store.openShifts(business.id);
  const ownShift = open?.find(
    (shift) => shift.employee_member_id === member.id,
  );
  const available = locations.filter(
    (location) => !open?.some((shift) => shift.location_id === location.id),
  );
  return (
    <main className="mx-auto max-w-7xl space-y-8 px-5 py-8 lg:px-8">
      <div>
        <h1 className="text-3xl font-semibold">Смены</h1>
        <p className="mt-2 text-muted-foreground">
          Одна касса — одна открытая смена. Все операции записываются в текущую
          смену.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              {ownShift ? "Ваша смена открыта" : "Новая смена"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {ownShift ? (
              <Link
                className="text-primary underline"
                href={`/app/shifts/${ownShift.id}`}
              >
                Выбрать товары и записать продажу
              </Link>
            ) : available.length ? (
              <OpenShiftForm locations={available} />
            ) : (
              <p className="text-muted-foreground">
                Нет свободных точек. Завершите открытую смену или попросите
                владельца назначить вам точку.
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Открытые смены</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {open?.length ? (
              open.map((shift) => (
                <Link
                  className="block rounded-lg border p-4 hover:bg-muted"
                  href={`/app/shifts/${shift.id}`}
                  key={shift.id}
                >
                  <p className="font-medium">
                    {
                      locations.find(
                        (location) => location.id === shift.location_id,
                      )?.name
                    }
                    {shift.employee_member_id === member.id
                      ? " · Ваша смена"
                      : ""}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Начало: {dateTime(shift.opened_at, business.timezone)}
                  </p>
                </Link>
              ))
            ) : (
              <p className="text-muted-foreground">Пока нет открытых смен.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
