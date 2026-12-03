import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { dateTime, money, type ShiftReport } from "../schemas";
import styles from "../styles/reports.module.scss";

export function ReportTable({
  shifts,
  locations,
  currency,
  timezone,
}: {
  shifts: ShiftReport[];
  locations: { id: string; name: string }[];
  currency: string;
  timezone: string;
}) {
  if (!shifts.length)
    return (
      <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
        Смен за этот период нет.
      </p>
    );
  return (
    <>
    <div className={styles.mobileShifts}>{shifts.map((shift) => <article className={styles.shift} key={shift.id}>
      <header><span>{dateTime(shift.opened_at, timezone)}</span><span>{shift.status === "OPEN" ? "Открыта" : "Закрыта"}</span></header>
      <Link href={`/app/shifts/${shift.id}`}>{locations.find((location) => location.id === shift.location_id)?.name ?? "Точка"} →</Link>
      <dl><div><dt>Продажи</dt><dd>{money(shift.revenue, currency)}</dd></div><div><dt>Расходы</dt><dd>{money(shift.expenses, currency)}</dd></div><div><dt>Расхождение</dt><dd className={shift.difference ? styles.difference : undefined}>{shift.difference === null ? "—" : money(shift.difference, currency)}</dd></div></dl>
    </article>)}</div>
    <div className={styles.desktopTable}>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Смены и результаты сверки</caption>
        <thead className="bg-muted/50">
          <tr>
            {[
              "Смена / точка",
              "Статус",
              "Продажи",
              "Расходы",
              "Расхождение",
            ].map((label) => (
              <th className="whitespace-nowrap p-4 font-medium" key={label}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shifts.map((shift) => (
            <tr className="border-t" key={shift.id}>
              <td className="p-4">
                <Link
                  className="font-medium text-primary underline-offset-4 hover:underline"
                  href={`/app/shifts/${shift.id}`}
                >
                  {dateTime(shift.opened_at, timezone)}
                </Link>
                <p className="mt-1 text-muted-foreground">
                  {locations.find(
                    (location) => location.id === shift.location_id,
                  )?.name ?? "Точка"}
                </p>
              </td>
              <td className="p-4">
                <Badge
                  variant={shift.status === "OPEN" ? "default" : "secondary"}
                >
                  {shift.status === "OPEN" ? "Открыта" : "Закрыта"}
                </Badge>
              </td>
              <td className="whitespace-nowrap p-4 tabular-nums">
                {money(shift.revenue, currency)}
              </td>
              <td className="whitespace-nowrap p-4 tabular-nums">
                {money(shift.expenses, currency)}
              </td>
              <td
                className={`whitespace-nowrap p-4 tabular-nums ${shift.difference ? "text-destructive" : "text-muted-foreground"}`}
              >
                {shift.difference === null
                  ? "—"
                  : money(shift.difference, currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}
