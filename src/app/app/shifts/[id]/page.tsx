import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { ShiftWorkspace } from "@/features/workspace/components/shift-workspace";
import styles from "@/features/workspace/styles/pos.module.scss";
import {
  CloseShiftForm,
  TransactionForm,
} from "@/features/workspace/components/forms";
import { ProductSaleForm } from "@/features/workspace/components/product-sale-form";
import { getReport, requireWorkspace } from "@/features/workspace/queries";
import {
  dateTime,
  expectedCash,
  money,
  tokenSchema,
} from "@/features/workspace/schemas";
import { isDemoMode } from "@/features/demo/mode";
import { ShiftPreview } from "@/features/demo/preview";

export const metadata = { title: "Касса смены" };

export default async function ShiftPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (isDemoMode) return <ShiftPreview id={id} />;
  if (!tokenSchema.safeParse(id).success) notFound();
  const { store, business, member, locations } = await requireWorkspace();
  const base = await store.shift(business.id, id);
  if (!base) notFound();
  const report = await getReport(base.opened_at, new Date(new Date(base.opened_at).getTime() + 1).toISOString());
  const shift = report.find(item => item.id === id);
  if (!shift) notFound();
  const productRows = await store.products(business.id);
  const products = productRows.map(product => ({ ...product, imageUrl: product.image_url }));
  const own = shift.employee_member_id === member.id;
  const canClose = own || member.role !== "EMPLOYEE";
  const isOpen = shift.status === "OPEN";
  const balance = expectedCash(
    shift.opening_cash,
    shift.cash_sales,
    shift.cash_expenses,
  );
  return <ShiftWorkspace
    location={locations.find((location) => location.id === shift.location_id)?.name ?? "Точка"}
    caption={isOpen ? "Смена открыта" : "Смена закрыта"}
    currency={business.currency} timezone={business.timezone}
    history={{shiftId: id, scope: business.id + ":" + member.id, canVoid: isOpen && canClose}}
    sale={isOpen && own ? <ProductSaleForm shiftId={id} businessId={business.id} memberId={member.id} products={products} currency={business.currency} /> : undefined}
    shiftPanel={<>
      <h2>{isOpen ? "Текущая смена" : "Закрытая смена"}</h2>
      <dl className={styles.summary}>
        <div><dt>Начало</dt><dd>{dateTime(shift.opened_at, business.timezone)}</dd></div>
        {shift.closed_at && <div><dt>Закрытие</dt><dd>{dateTime(shift.closed_at, business.timezone)}</dd></div>}
        <div><dt>Чеков</dt><dd>{shift.sale_count}</dd></div>
        {[
          ["Продажи", shift.revenue], ["Наличные продажи", shift.cash_sales], ["Карта", shift.card_sales],
          ["Перевод", shift.other_sales], ["Расходы", shift.expenses], ["Наличные на начало", shift.opening_cash],
          ["Ожидаемые наличные", balance],
          ...(!isOpen ? [["Наличные по факту", shift.actual_cash ?? 0], ["Расхождение", shift.difference ?? 0]] : []),
        ].map(([label, value]) => <div key={String(label)}><dt>{label}</dt><dd>{money(Number(value), business.currency)}</dd></div>)}
      </dl>
      {shift.notes && <p>{shift.notes}</p>}
      {isOpen && <div className={styles.shiftForms}>
        {own && <section><h3>Расход</h3><TransactionForm shiftId={id} kind="expense" initialKey={randomUUID()} /></section>}
        {canClose && <section><h3>Сверка и закрытие</h3><CloseShiftForm shiftId={id} /></section>}
      </div>}
    </>}
  />;
}
