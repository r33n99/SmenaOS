"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useState, type ReactNode } from "react";
import { dateTime, money, paymentLabels } from "../schemas";
import styles from "../styles/pos.module.scss";
import { ShiftHistory } from "./shift-history";

export type ShiftOperation = { id: string; date: string; label: string; amount: number; method: keyof typeof paymentLabels; kind: string; voided?: boolean; reason?: string | null; correction?: ReactNode };

export function ShiftWorkspace({ location, caption, sale, shiftPanel, operations = [], history, currency, timezone }: {
  location: string; caption: string; sale?: ReactNode; shiftPanel: ReactNode; operations?: ShiftOperation[]; history?: {shiftId: string; scope: string; canVoid: boolean}; currency: string; timezone: string;
}) {
  const [screen, setScreen] = useState(sale ? "sale" : "shift");
  const [historySeen, setHistorySeen] = useState(false);
  const screens = [...(sale ? [{ id: "sale", label: "Продажа" }] : []), { id: "history", label: "История" }, { id: "shift", label: "Смена" }];
  return <main className={styles.pos}>
    <header className={styles.header}><div className={styles.heading}><Link href="/app/shifts" className={styles.back} aria-label="Все смены"><ArrowLeft size={24} /></Link><div><h1>Касса</h1><p>{location} · {caption}</p></div></div><button type="button" className={styles.currentShift} onClick={() => setScreen("shift")}>Текущая смена</button></header>
    <nav className={styles.screenTabs} aria-label="Касса смены">{screens.map((item) => <button type="button" key={item.id} aria-current={screen === item.id ? "page" : undefined} onClick={() => { setScreen(item.id); if (item.id === "history") setHistorySeen(true); }}>{item.label}</button>)}</nav>
    {sale && <section className={styles.panel} hidden={screen !== "sale"} aria-label="Продажа">{sale}</section>}
    <section className={styles.panel} hidden={screen !== "history"} aria-label="История"><div className={styles.detailsPanel}>{history ? historySeen && <ShiftHistory {...history} currency={currency} timezone={timezone} active={screen === "history"} /> : <><h2>Последние операции</h2>{operations.length ? <div className={styles.operations}>{operations.map((operation) => <article key={operation.id}><div><p>{operation.label}</p><small>{dateTime(operation.date, timezone)} · {paymentLabels[operation.method]}</small>{operation.voided ? <small>Отменено · {operation.reason}</small> : operation.correction}</div><strong className={operation.voided ? styles.voidedAmount : operation.kind === "expense" ? styles.expenseAmount : undefined}>{operation.kind === "expense" ? "−" : "+"}{money(operation.amount, currency)}</strong></article>)}</div> : <p className={styles.empty}>Операций пока нет</p>}</>}</div></section>
    <section className={styles.panel} hidden={screen !== "shift"} aria-label="Смена"><div className={styles.detailsPanel}>{shiftPanel}</div></section>
  </main>;
}
