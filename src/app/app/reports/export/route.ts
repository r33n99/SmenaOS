import { requireWorkspace, getReport } from "@/features/workspace/queries";
import { csvCell, reportFilters } from "@/features/workspace/reports";
import { dateTime } from "@/features/workspace/schemas";
import { isDemoMode } from "@/features/demo/mode";

export async function GET(request: Request) {
  if (isDemoMode) return new Response("Экспорт недоступен в демо-режиме", { status: 404 });
  const { business, locations } = await requireWorkspace();
  const filters = reportFilters(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (filters.error) return new Response(filters.error, { status: 400 });
  const lines = [
    [
      "Открыта",
      "Закрыта",
      "Точка",
      "Статус",
      "Валюта",
      "Продажи",
      "Наличные продажи",
      "Карта",
      "Переводы",
      "Расходы",
      "Начальная касса",
      "Ожидаемая касса",
      "Фактическая касса",
      "Расхождение",
      "Комментарий",
    ]
      .map(csvCell)
      .join(";"),
  ];
  for (let offset = 0; offset <= 10000; offset += 500) {
    const rows = await getReport(
      filters.fromTime,
      filters.toTime,
      filters.location,
      offset,
      500,
    );
    if (offset === 10000 && rows.length)
      return new Response("Более 10 000 смен. Уменьшите период отчёта", {
        status: 400,
      });
    for (const shift of rows)
      lines.push(
        [
          dateTime(shift.opened_at, business.timezone),
          shift.closed_at ? dateTime(shift.closed_at, business.timezone) : "",
          locations.find((location) => location.id === shift.location_id)
            ?.name ?? "",
          shift.status === "OPEN" ? "Открыта" : "Закрыта",
          business.currency,
          shift.revenue,
          shift.cash_sales,
          shift.card_sales,
          shift.other_sales,
          shift.expenses,
          shift.opening_cash,
          shift.expected_cash,
          shift.actual_cash,
          shift.difference,
          shift.notes,
        ]
          .map(csvCell)
          .join(";"),
      );
    if (rows.length < 500) break;
  }
  return new Response(`\uFEFF${lines.join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="smenaos-${filters.from}-${filters.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
