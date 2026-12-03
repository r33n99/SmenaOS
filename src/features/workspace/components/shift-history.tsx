"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog } from "radix-ui";
import { ChevronRight, X } from "lucide-react";
import { defaultHistoryFilters, historyLabel, type HistoryFilters, type HistoryOperation, type HistoryPage } from "../history";
import { dateTime, money, paymentLabels } from "../schemas";
import { VoidSaleForm } from "./void-sale-form";
import styles from "../styles/history.module.scss";

const types = [{ value: "all", label: "Все" }, { value: "sale", label: "Продажи" }, { value: "expense", label: "Расходы" }, { value: "voided", label: "Отменённые" }] as const;
class HistoryRequestError extends Error {}

async function fetchPage(shift: string, query: string, cursor?: string | null, signal?: AbortSignal): Promise<HistoryPage> {
  const params = new URLSearchParams(query);
  if (cursor) params.set("cursor", cursor);
  const response = await fetch(`/api/shifts/${shift}/history?${params}`, { cache: "no-store", signal });
  if (!response.ok) throw new HistoryRequestError(response.status === 401 ? "Сессия закончилась. Войдите снова" : "Не удалось загрузить историю. Повторите запрос");
  return response.json();
}

export function ShiftHistory({ shiftId, scope, currency, timezone, canVoid, active = true }: { shiftId: string; scope: string; currency: string; timezone: string; canVoid: boolean; active?: boolean }) {
  const id = useId(), queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(defaultHistoryFilters);
  const [feedback, setFeedback] = useState("");
  const [selected, setSelected] = useState<HistoryOperation | null>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const query = new URLSearchParams(filters).toString();
  const queryKey = ["shift-history", scope, shiftId, query];
  const history = useInfiniteQuery({
    queryKey, queryFn: ({ pageParam, signal }) => fetchPage(shiftId, query, pageParam, signal),
    initialPageParam: null as string | null, getNextPageParam: last => last.nextCursor,
    enabled: active, staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: false,
  });
  const operations = history.data?.pages.flatMap(page => page.operations) ?? [];
  const loading = history.isPending, moreLoading = history.isFetchingNextPage;
  const error = history.isError ? history.error instanceof HistoryRequestError ? history.error.message : "Не удалось загрузить историю. Повторите запрос" : "";
  function reset(next = filters) {
    setFeedback(""); setFilters(next);
    if (new URLSearchParams(next).toString() === query) void queryClient.resetQueries({ queryKey, exact: true });
  }
  function apply(event: FormEvent) { event.preventDefault(); reset({ ...filters, q: search.trim() }); }
  function loadMore() { if (history.hasNextPage && !history.isFetching) void history.fetchNextPage({ cancelRefetch: false }); }

  return <div className={styles.history}>
    <div className={styles.heading}><h2 id={id + "history-title"} tabIndex={-1}>История смены</h2><button type="button" onClick={() => reset()} disabled={history.isFetching}>Обновить</button></div>
    <form onSubmit={apply} className={styles.search}>
      <label htmlFor={id + "search"}>Товар, комментарий или код чека</label>
      <div><input id={id + "search"} type="search" value={search} onChange={event => setSearch(event.target.value)} maxLength={120} autoComplete="off"/><button type="submit">Найти</button></div>
    </form>
    <div className={styles.filters}>
      <div className={styles.types} role="group" aria-label="Тип операции">{types.map(type => <button type="button" key={type.value} aria-pressed={filters.type === type.value} onClick={() => reset({ ...filters, q: search.trim(), type: type.value })}>{type.label}</button>)}</div>
      <label htmlFor={id + "method"}>Оплата<select id={id + "method"} value={filters.method} onChange={event => reset({ ...filters, q: search.trim(), method: event.target.value as HistoryFilters["method"] })}><option value="all">Любая</option><option value="CASH">Наличные</option><option value="CARD">Карта</option><option value="OTHER">Перевод / другое</option></select></label>
    </div>
    {feedback && <p role="status" className={styles.notice}>{feedback}</p>}
    {loading && <p role="status" className={styles.notice}>Загружаем историю…</p>}
    {!loading && !error && !operations.length && <p role="status" className={styles.notice}>Операций не найдено</p>}
    <ul className={styles.list} aria-label="Операции смены" aria-busy={history.isFetching}>{operations.map(operation => <li key={operation.kind + operation.id}>
      <button type="button" onClick={event => { returnFocus.current = event.currentTarget; setSelected(operation); }} aria-label={`Открыть ${operation.kind === "sale" ? "чек" : "расход"}: ${historyLabel(operation)}, ${money(operation.amount, currency)}`}>
        <span className={styles.description}><span>{historyLabel(operation)}</span><small>{dateTime(operation.date, timezone)} · {paymentLabels[operation.method]}{operation.voidedAt ? " · Отменено" : ""}</small></span>
        <strong className={operation.voidedAt ? styles.voided : operation.kind === "expense" ? styles.expense : undefined}>{operation.kind === "expense" ? "−" : "+"}{money(operation.amount, currency)}</strong><ChevronRight size={18}/>
      </button>
    </li>)}</ul>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {error === "Сессия закончилась. Войдите снова" && <a href="/login" className={styles.more}>Войти снова</a>}
    {!loading && (history.hasNextPage || error) && <button type="button" className={styles.more} disabled={history.isFetching} onClick={() => history.hasNextPage ? loadMore() : reset()}>{moreLoading ? "Загружаем…" : history.isFetchNextPageError ? "Повторить загрузку" : history.hasNextPage ? "Показать ещё" : "Повторить"}</button>}
    <Dialog.Root open={Boolean(selected)} onOpenChange={open => { if (!open) setSelected(null); }}>
      <Dialog.Portal><Dialog.Overlay className={styles.overlay}/><Dialog.Content className={styles.receipt} aria-describedby={id + "receipt-date"} onCloseAutoFocus={event => {
        event.preventDefault();
        if (returnFocus.current?.isConnected) returnFocus.current.focus();
        else document.getElementById(id + "history-title")?.focus();
      }}>
        <div className={styles.receiptHeader}><Dialog.Title>{selected?.kind === "expense" ? "Расход" : "Продажа"}</Dialog.Title><Dialog.Close asChild><button type="button" aria-label="Закрыть операцию"><X size={22}/></button></Dialog.Close></div>
        {selected && <>
          <p id={id + "receipt-date"} className={styles.meta}>{dateTime(selected.date, timezone)} · {paymentLabels[selected.method]}</p>
          {selected.kind === "sale" ? <ul className={styles.items}>{selected.items.map(item => <li key={item.productId}><div><strong>{item.name}</strong><small>{item.quantity} × {money(item.unitPrice, currency)}</small></div><span>{money(item.amount, currency)}</span></li>)}</ul> : <p className={styles.expenseTitle}>{selected.title}</p>}
          {selected.notes && <p className={styles.notes}>{selected.notes}</p>}
          <p className={styles.total}><span>Итого</span><strong>{money(selected.amount, currency)}</strong></p>
          <p className={styles.code}>Код {selected.kind === "sale" ? "чека" : "расхода"}: {selected.id}</p>
          {selected.voidedAt ? <p className={styles.cancelled}>Отменено {dateTime(selected.voidedAt, timezone)}<br/>{selected.voidReason}</p> : canVoid && selected.kind === "sale" && <VoidSaleForm saleId={selected.id} onVoided={() => { setSelected(null); reset(); setFeedback("Продажа отменена"); }}/>}</>}
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </div>;
}
