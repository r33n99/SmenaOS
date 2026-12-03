"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ShiftWorkspace } from "@/features/workspace/components/shift-workspace";
import styles from "@/features/workspace/styles/pos.module.scss";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ReportTable } from "@/features/workspace/components/report-table";
import { ProductSalesTable } from "@/features/workspace/components/product-sales-table";
import { ProductPhoto } from "@/features/workspace/components/product-photo";
import { DemoProductSaleForm } from "@/features/workspace/components/product-sale-form";
import { dateTime, money } from "@/features/workspace/schemas";
import { demoLocations, demoShiftId, demoShifts, useDemo } from "./store";
import { demoExpenses, demoProductSales } from "./fixtures";

const currency = "KGS";
const timezone = "Asia/Bishkek";

function PreviewNote() {
  return <p className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">Демо-режим: продажи и товары сохраняются только в этом браузере.</p>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <Card><CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle></CardHeader><CardContent className="text-2xl font-semibold tabular-nums">{value}</CardContent></Card>;
}

export function DashboardPreview() {
  const { sales } = useDemo();
  const shifts = demoShifts(sales);
  return <main className="mx-auto max-w-7xl space-y-8 px-5 py-8 lg:px-8">
    <PreviewNote />
    <div className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-3xl font-semibold tracking-tight">Бизнес под контролем</h1><p className="mt-2 text-muted-foreground">Продажи, расходы и касса по точкам</p></div><Button asChild size="lg"><Link href={`/app/shifts/${demoShiftId}`}>Записать продажу</Link></Button></div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Metric label="Продажи" value={money(shifts.reduce((sum, shift) => sum + shift.revenue, 0), currency)} /><Metric label="Расходы" value={money(shifts.reduce((sum, shift) => sum + shift.expenses, 0), currency)} /><Metric label="Расхождение закрытых касс" value={money(shifts.reduce((sum, shift) => sum + (shift.difference ?? 0), 0), currency)} /><Metric label="Открытых смен сейчас" value={String(shifts.filter((shift) => shift.status === "OPEN").length)} />
    </div>
    <section><div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-semibold">Последние смены</h2><Link className="text-sm text-primary underline" href="/app/reports">Все отчёты</Link></div><ReportTable shifts={shifts} locations={demoLocations} currency={currency} timezone={timezone} /></section>
    <p className="text-sm text-muted-foreground">Ожидаемая касса = наличные на начало + наличные продажи − наличные расходы.</p>
  </main>;
}

export function ShiftsPreview() {
  const { sales } = useDemo();
  return <main className="mx-auto max-w-7xl space-y-8 px-5 py-8 lg:px-8"><PreviewNote /><div><h1 className="text-3xl font-semibold">Смены</h1><p className="mt-2 text-muted-foreground">Сотрудник открывает свою смену, выбирает проданные товары и записывает оплату.</p></div><div className="grid gap-6 lg:grid-cols-2"><Card><CardHeader><CardTitle>Новая смена</CardTitle></CardHeader><CardContent className="space-y-4"><p className="text-muted-foreground">Выберите точку и укажите начальную сумму в кассе.</p><Button disabled>Открыть смену</Button></CardContent></Card><Card><CardHeader><CardTitle>Открытая смена · Центр</CardTitle></CardHeader><CardContent className="space-y-4"><p className="text-sm text-muted-foreground">Начало: {dateTime(demoShifts(sales)[0].opened_at, timezone)}</p><Button asChild><Link href={`/app/shifts/${demoShiftId}`}>Выбрать товары и записать продажу</Link></Button></CardContent></Card></div><section><h2 className="mb-4 text-xl font-semibold">Недавние смены</h2><ReportTable shifts={demoShifts(sales)} locations={demoLocations} currency={currency} timezone={timezone} /></section></main>;
}

export function ShiftPreview({ id }: { id: string }) {
  const { sales } = useDemo();
  const shift = demoShifts(sales).find((item) => item.id === id);
  if (!shift) return <main className="mx-auto max-w-7xl px-5 py-8">Смена не найдена.</main>;
  const open = shift.status === "OPEN";
  const recorded = sales.filter((sale) => sale.shiftId === shift.id);
  return <ShiftWorkspace location={demoLocations.find((item) => item.id === shift.location_id)?.name ?? "Точка"} caption={open ? "Демо · смена открыта" : "Демо · смена закрыта"}
    currency={currency} timezone={timezone}
    sale={open ? <DemoProductSaleForm shiftId={id} /> : undefined}
    operations={[...recorded.map((sale) => ({ id: sale.id, date: sale.createdAt, label: sale.items.map((item) => `${item.quantity} × ${item.name}`).join(", ") + (sale.notes ? ` · ${sale.notes}` : ""), amount: sale.total, method: sale.paymentMethod, kind: "sale" })), ...demoExpenses.filter((expense) => expense.shiftId === id)].sort((a, b) => b.date.localeCompare(a.date))}
    shiftPanel={<><h2>{open ? "Текущая смена" : "Закрытая смена"}</h2><dl className={styles.summary}>
      <div><dt>Начало</dt><dd>{dateTime(shift.opened_at, timezone)}</dd></div>
      <div><dt>Чеков</dt><dd>{shift.sale_count}</dd></div>
      {[["Продажи", shift.revenue], ["Наличные продажи", shift.cash_sales], ["Карта", shift.card_sales], ["Перевод", shift.other_sales], ["Расходы", shift.expenses], ["Наличные на начало", shift.opening_cash], ["Ожидаемые наличные", shift.expected_cash ?? 0]].map(([label, value]) => <div key={String(label)}><dt>{label}</dt><dd>{money(Number(value), currency)}</dd></div>)}
    </dl>{shift.notes && <p>{shift.notes}</p>}<PreviewNote /><p className={styles.inlineNotice}>Расходы и закрытие смены будут доступны после подключения базы.</p></>}
  />;
}

export function ReportsPreview() {
  const { sales } = useDemo();
  const shifts = demoShifts(sales);
  const productRows = demoProductSales(sales);
  return <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 lg:px-8"><PreviewNote /><div><h1 className="text-3xl font-semibold">Отчёты по сменам</h1><p className="mt-2 text-muted-foreground">Результаты по дате открытия смены · Бишкек (UTC+6)</p></div><div className="flex flex-wrap gap-x-8 gap-y-3 rounded-xl bg-primary/5 p-5 text-sm"><span>Смен: <strong>{shifts.length}</strong></span><span>Продажи: <strong>{money(shifts.reduce((sum, shift) => sum + shift.revenue, 0), currency)}</strong></span><span>Расходы: <strong>{money(shifts.reduce((sum, shift) => sum + shift.expenses, 0), currency)}</strong></span><span>Расхождение: <strong>{money(shifts.reduce((sum, shift) => sum + (shift.difference ?? 0), 0), currency)}</strong></span></div><ReportTable shifts={shifts} locations={demoLocations} currency={currency} timezone={timezone} /><ProductSalesTable rows={productRows} currency={currency} /></main>;
}

export function ProductsPreview() {
  const { products, addProduct } = useDemo();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("Кофе");
  const [imageUrl, setImageUrl] = useState("");
  const [message, setMessage] = useState("");
  function chooseImage(file?: File) {
    if (!file) return;
    if (file.size > 750_000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Выберите JPG, PNG или WebP до 750 КБ для локального демо");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImageUrl(String(reader.result ?? ""));
    reader.readAsDataURL(file);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(price);
    if (name.trim().length < 1 || name.trim().length > 160 || !Number.isFinite(amount) || amount <= 0 || amount > 999999) return;
    addProduct(name, Math.round(amount * 100) / 100, category, imageUrl);
    setName(""); setPrice(""); setImageUrl(""); setMessage("Товар добавлен в демо-каталог");
  }
  return <main className="mx-auto max-w-7xl space-y-8 px-5 py-8 lg:px-8">
    <PreviewNote />
    <div><h1 className="text-3xl font-semibold">Товары</h1><p className="mt-2 text-muted-foreground">Владелец готовит каталог и фото; сотрудник выбирает товары касанием карточки.</p></div>
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_2fr]">
      <Card><CardHeader><CardTitle>Добавить товар</CardTitle></CardHeader><CardContent><form onSubmit={submit} className="space-y-4">
        <div className="space-y-2"><Label htmlFor="demo-product-name">Название</Label><Input id="demo-product-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={160} required /></div>
        <div className="space-y-2"><Label htmlFor="demo-product-price">Цена, сом</Label><Input id="demo-product-price" type="number" min="0.01" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required /></div>
        <div className="space-y-2"><Label htmlFor="demo-product-category">Категория</Label><select id="demo-product-category" className="h-11 w-full rounded-md border bg-background px-3" value={category} onChange={(event) => setCategory(event.target.value)}><option>Кофе</option><option>Еда</option><option>Напитки</option><option>Другое</option></select></div>
        <div className="space-y-2"><Label htmlFor="demo-product-image">Фото товара</Label><Input id="demo-product-image" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseImage(event.target.files?.[0])} /><p className="text-xs text-muted-foreground">Фото сохраняется только в этом браузере.</p></div>
        <Button className="min-h-11">Добавить товар</Button>{message && <p role="status" className="text-sm text-primary">{message}</p>}
      </form></CardContent></Card>
      <Card><CardHeader><CardTitle>Каталог · {products.length}</CardTitle></CardHeader><CardContent className="divide-y">{products.map((product) => <div key={product.id} className="flex items-center gap-4 py-3"><ProductPhoto product={product} className="size-16 shrink-0 rounded-lg" /><div className="min-w-0 flex-1"><p className="font-medium">{product.name}</p><p className="text-xs text-muted-foreground">{product.category || "Другое"}</p></div><strong className="tabular-nums">{money(product.price, currency)}</strong></div>)}</CardContent></Card>
    </div>
    <Button asChild variant="outline" className="min-h-11"><Link href={`/app/shifts/${demoShiftId}`}>Перейти к кассе</Link></Button>
  </main>;
}

export function TeamPreview() {
  return <main className="mx-auto max-w-7xl space-y-8 px-5 py-8 lg:px-8"><PreviewNote /><h1 className="text-3xl font-semibold">Команда и точки</h1><div className="grid gap-6 lg:grid-cols-2"><Card><CardHeader><CardTitle>Пригласить сотрудника</CardTitle></CardHeader><CardContent><p className="mb-4 text-sm text-muted-foreground">Приглашение к выбранной точке передаётся кодом.</p><Button disabled>Создать приглашение</Button></CardContent></Card><Card><CardHeader><CardTitle>Добавить точку</CardTitle></CardHeader><CardContent><Button disabled>Добавить точку</Button></CardContent></Card></div><section><h2 className="mb-4 text-xl font-semibold">Сотрудники</h2><div className="divide-y rounded-xl border bg-card">{[["Алина", "Сотрудник · Центр"], ["Данияр", "Менеджер · Asia Mall"]].map(([name, role]) => <div key={name} className="p-4"><p className="font-medium">{name}</p><p className="mt-1 text-sm text-muted-foreground">{role} · Активен</p></div>)}</div></section><section><h2 className="mb-4 text-xl font-semibold">Точки</h2><div className="grid gap-3 sm:grid-cols-2">{demoLocations.map((location) => <Card key={location.id}><CardContent className="py-5"><p className="font-medium">{location.name}</p><p className="mt-1 text-sm text-muted-foreground">{location.address}</p></CardContent></Card>)}</div></section></main>;
}
