import { ReportFilters } from "@/features/workspace/components/report-filters";
import Link from "next/link";
import { ReportTable } from "@/features/workspace/components/report-table";
import { ProductSalesTable, type ProductSalesRow } from "@/features/workspace/components/product-sales-table";
import { getReport, requireWorkspace } from "@/features/workspace/queries";
import { reportFilters } from "@/features/workspace/reports";
import { money } from "@/features/workspace/schemas";
import { isDemoMode } from "@/features/demo/mode";
import { ReportsPreview } from "@/features/demo/preview";

export const metadata = { title: "Отчёты" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (isDemoMode) return <ReportsPreview />;
  const { business, locations, store } = await requireWorkspace();
  const filters = reportFilters(await searchParams);
  if (filters.error)
    return (
      <main className="mx-auto max-w-7xl px-5 py-8">
        <h1 className="text-3xl font-semibold">Отчёты</h1>
        <p role="alert" className="my-4 text-destructive">
          {filters.error}
        </p>
        <Link href="/app/reports" className="text-primary underline">
          Сбросить фильтры
        </Link>
      </main>
    );
  const [rows, summary, products] = await Promise.all([
    getReport(filters.fromTime, filters.toTime, filters.location, (filters.page - 1) * 50, 51),
    store.summary(business.id, filters.fromTime, filters.toTime, filters.location || null),
    store.productReport(business.id, filters.fromTime, filters.toTime, filters.location || null),
  ]);
  const query = new URLSearchParams({
    from: filters.from,
    to: filters.to,
    location: filters.location,
  });
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 lg:px-8">
      <div>
        <h1 className="text-3xl font-semibold">Отчёты по сменам</h1>
        <p className="mt-2 text-muted-foreground">
          Период по дате открытия смены. Время — Бишкек (UTC+6). Итоги учитывают
          все смены в выбранном периоде.
        </p>
      </div>
      <ReportFilters from={filters.from} to={filters.to} location={filters.location} locations={locations} today={new Intl.DateTimeFormat("en-CA",{timeZone:business.timezone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())}/>

      <div className="flex flex-wrap gap-x-8 gap-y-3 rounded-xl bg-primary/5 p-5 text-sm">
        <span>
          Смен: <strong>{summary.shift_count}</strong>
        </span>
        <span>
          Продажи: <strong>{money(summary.revenue, business.currency)}</strong>
        </span>
        <span>
          Расходы: <strong>{money(summary.expenses, business.currency)}</strong>
        </span>
        <span>
          Расхождение:{" "}
          <strong>{money(summary.difference, business.currency)}</strong>
        </span>
      </div>
      <ReportTable
        shifts={rows.slice(0, 50)}
        locations={locations}
        currency={business.currency}
        timezone={business.timezone}
      />
      <ProductSalesTable rows={products.map((row: ProductSalesRow) => ({ ...row, quantity: Number(row.quantity), revenue: Number(row.revenue) }))} currency={business.currency} />
      <div className="flex items-center gap-4">
        {filters.page > 1 && (
          <Link
            className="text-primary underline"
            href={`/app/reports?${query}&page=${filters.page - 1}`}
          >
            ← Назад
          </Link>
        )}
        <span className="text-sm text-muted-foreground">
          Страница {filters.page}
        </span>
        {rows.length > 50 && (
          <Link
            className="text-primary underline"
            href={`/app/reports?${query}&page=${filters.page + 1}`}
          >
            Далее →
          </Link>
        )}
      </div>
    </main>
  );
}
