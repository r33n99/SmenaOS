"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, Search, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { ProductPhoto } from "./product-photo";
import { addProductSale } from "../actions";
import { money } from "../schemas";
import { createDraftStore, draftStorageKey, emptyDraft, operationKey, type SaleDraft } from "../sale-draft";
import { useDemo, type Product } from "@/features/demo/store";
import styles from "../styles/pos.module.scss";

type SaleInput = Pick<SaleDraft, "paymentMethod" | "notes"> & { items: { productId: string; quantity: number }[] };
type SaveResult = { error?: string; uncertain?: boolean };
type Line = { id: string; quantity: number; product?: Product };
const paymentOptions = [{ value: "CASH", label: "Наличные" }, { value: "CARD", label: "Карта" }, { value: "OTHER", label: "Перевод" }] as const;

function Quantity({ name, value, disabled, onChange }: { name: string; value: number; disabled: boolean; onChange: (delta: number) => void }) {
  return <div className={styles.quantity}>
    <button type="button" aria-label={`Убрать ${name}`} disabled={disabled || value === 0} onClick={() => onChange(-1)}><Minus size={20} /></button>
    <output aria-label={`Количество ${name}`}>{value}</output>
    <button type="button" aria-label={`Добавить ещё ${name}`} disabled={disabled || value >= 99} onClick={() => onChange(1)}><Plus size={20} /></button>
  </div>;
}

function Ticket({ draft, lines, total, currency, pending, error, change, update, clear, submit }: {
  draft: SaleDraft; lines: Line[]; total: number; currency: string; pending: boolean; error: string;
  change: (id: string, delta: number) => void; update: (fields: Partial<SaleDraft>) => void; clear: () => void; submit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const notesId = useId();
  const disabled = pending || draft.locked;
  const unavailable = lines.some((line) => !line.product);
  return <form className={styles.ticketForm} onSubmit={submit}>
    <div className={styles.ticketItems}>
      {lines.length ? lines.map((line) => <div className={styles.ticketItem} key={line.id}>
        <div className={styles.itemInfo}><p>{line.product?.name ?? "Товар недоступен"}</p><strong>{line.product ? money(Math.round(line.product.price * 100) * line.quantity / 100, currency) : "—"}</strong></div>
        <div className={styles.ticketQuantity}><Quantity name={line.product?.name ?? "недоступный товар"} value={line.quantity} disabled={disabled} onChange={(delta) => change(line.id, delta)} /></div>
      </div>) : <p className={styles.empty}>В чеке пока нет товаров</p>}
    </div>
    <div className={styles.ticketBottom}>
      <div className={styles.total}><span>Итого</span><strong>{money(total, currency)}</strong></div>
      <fieldset className={styles.paymentField}><legend>Способ оплаты</legend><div className={styles.payment}>{paymentOptions.map((option) => <button key={option.value} type="button" aria-pressed={draft.paymentMethod === option.value} disabled={disabled} onClick={() => update({ paymentMethod: option.value })}>{option.label}</button>)}</div></fieldset>
      <details className={styles.comment}><summary>Комментарий{draft.notes ? " · добавлен" : ""}</summary><label className={styles.srOnly} htmlFor={notesId}>Комментарий к продаже</label><textarea id={notesId} rows={2} maxLength={500} value={draft.notes} disabled={disabled} onChange={(event) => update({ notes: event.target.value })} /></details>
      {unavailable && !draft.locked && <p className={styles.error}>Уберите недоступный товар из чека</p>}
      {(error || draft.locked && !pending) && <p role="alert" className={styles.error}>{error || "Запись чека не подтверждена. Повторите отправку этого чека."}</p>}
      <button className={styles.primary} type="submit" disabled={pending || !lines.length || !draft.locked && (unavailable || total <= 0)}>{pending ? "Записываем…" : draft.locked ? "Повторить запись" : "Записать продажу"}</button>
      {lines.length > 0 && <button className={styles.clearButton} type="button" disabled={disabled} onClick={clear}>Очистить чек</button>}
    </div>
  </form>;
}

function SalePicker({ products, currency, storageKey, onSave }: {
  products: Product[]; currency: string; storageKey: string; onSave: (input: SaleInput, key: string) => Promise<SaveResult>;
}) {
  const store = useMemo(() => createDraftStore(storageKey), [storageKey]);
  const draft = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const [category, setCategory] = useState("Все");
  const [search, setSearch] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [storageFailure, setStorageFailure] = useState(false);
  const categories = ["Все", ...new Set(products.map((product) => product.category || "Другое"))];
  const visibleProducts = products.filter((product) => (category === "Все" || (product.category || "Другое") === category) && product.name.toLocaleLowerCase("ru").includes(search.trim().toLocaleLowerCase("ru")));
  const byId = new Map(products.map((product) => [product.id, product]));
  const lines = Object.entries(draft.quantities).map(([id, quantity]) => ({ id, quantity, product: byId.get(id) }));
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const total = lines.reduce((sum, line) => sum + Math.round((line.product?.price ?? 0) * 100) * line.quantity, 0) / 100;
  const disabled = pending || draft.locked;

  useEffect(() => {
    const query = matchMedia("(min-width: 960px) and (min-aspect-ratio: 1.15)");
    const close = () => { if (query.matches) setCheckoutOpen(false); };
    query.addEventListener("change", close);
    return () => query.removeEventListener("change", close);
  }, []);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 3500);
    return () => clearTimeout(timer);
  }, [feedback]);

  function persist(next: SaleDraft) { setStorageFailure(!store.update(next)); }
  function update(fields: Partial<SaleDraft>) {
    const current = store.getSnapshot();
    if (submitting.current || current.locked) return;
    persist({ ...current, ...fields });
    setError(""); setFeedback("");
  }
  function change(id: string, delta: number) {
    const current = store.getSnapshot();
    if (submitting.current || current.locked) return;
    if (!current.quantities[id] && delta > 0 && Object.keys(current.quantities).length >= 30) { setError("В чеке может быть не больше 30 разных товаров"); return; }
    const quantities = { ...current.quantities };
    const quantity = Math.min(99, Math.max(0, (quantities[id] ?? 0) + delta));
    if (quantity) quantities[id] = quantity; else delete quantities[id];
    update({ quantities });
  }
  function clear() { update({ quantities: {}, notes: "", key: operationKey() }); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const current = store.getSnapshot();
    const items = Object.entries(current.quantities).map(([productId, quantity]) => ({ productId, quantity }));
    if (submitting.current || !items.length || !current.locked && (total <= 0 || lines.some((line) => !line.product))) return;
    submitting.current = true; setPending(true); setError("");
    persist({ ...current, locked: true });
    try {
      const result = await onSave({ items, paymentMethod: current.paymentMethod, notes: current.notes }, current.key);
      if (result.error) {
        persist({ ...current, locked: !!result.uncertain });
        setError(result.error);
      } else {
        persist({ ...emptyDraft, paymentMethod: current.paymentMethod, key: operationKey() });
        setCheckoutOpen(false); setFeedback("Продажа записана");
      }
    } catch {
      setError("Не удалось подтвердить запись. Повторите отправку этого чека.");
    } finally { submitting.current = false; setPending(false); }
  }
  const ticket = { draft, lines, total, currency, pending, error, change, update, clear, submit };
  return <div className={styles.saleWorkspace}>
    <section className={styles.catalog} aria-label="Товары">
      <div className={styles.search}><Search size={20} aria-hidden="true" /><input aria-label="Поиск товара" placeholder="Найти товар" value={search} onChange={(event) => setSearch(event.target.value)} />{search && <button type="button" aria-label="Очистить поиск" onClick={() => setSearch("")}><X size={18} /></button>}</div>
      <div className={styles.categories} aria-label="Категории товаров">{categories.map((item) => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}</div>
      {storageFailure && <p role="alert" className={styles.error}>Не удалось сохранить черновик в браузере</p>}
      {error && !checkoutOpen && <p role="alert" className={styles.error}>{error}</p>}
      <div className={styles.products}>{visibleProducts.map((product) => {
        const quantity = draft.quantities[product.id] ?? 0;
        return <article className={styles.product} data-selected={quantity > 0} key={product.id}>
          <button className={styles.productAdd} type="button" aria-label={`Добавить ${product.name}`} disabled={disabled || quantity >= 99} onClick={() => change(product.id, 1)}><ProductPhoto product={product} className={styles.photo} /><span className={styles.productInfo}><strong>{product.name}</strong><span>{money(product.price, currency)}</span></span></button>
          <Quantity name={product.name} value={quantity} disabled={disabled} onChange={(delta) => change(product.id, delta)} />
        </article>;
      })}</div>
      {!visibleProducts.length && <p className={styles.empty}>{products.length ? "Товары не найдены" : "Каталог пуст. Добавьте товары в разделе «Товары»."}</p>}
    </section>
    <aside className={styles.desktopTicket} aria-label="Чек"><div className={styles.ticketHeader}><h2>Чек</h2><span>{count} шт.</span></div><Ticket {...ticket} /></aside>
    <Dialog.Root open={checkoutOpen} onOpenChange={setCheckoutOpen}>
      <div className={styles.mobileDock}><Dialog.Trigger asChild><button className={styles.primary} type="button" disabled={!count}><span>Чек · {count} шт.</span><span>{money(total, currency)} →</span></button></Dialog.Trigger></div>
      <Dialog.Portal><Dialog.Overlay className={styles.overlay} /><Dialog.Content className={styles.checkoutContent}>
        <div className={styles.ticketHeader}><Dialog.Title>Чек · {count} шт.</Dialog.Title><Dialog.Close asChild><button className={styles.closeButton} aria-label="Закрыть чек"><X size={24} /></button></Dialog.Close></div>
        <Dialog.Description className={styles.srOnly}>Товары и способ оплаты</Dialog.Description><Ticket {...ticket} />
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
    {feedback && <p role="status" className={styles.feedback}>{feedback}</p>}
  </div>;
}

export function ProductSaleForm({ shiftId, businessId, memberId, products, currency }: { shiftId: string; businessId: string; memberId: string; products: Product[]; currency: string }) {
  const router = useRouter();
  async function save(input: SaleInput, key: string): Promise<SaveResult> {
    const form = new FormData();
    form.set("shift_id", shiftId); form.set("items", JSON.stringify(input.items)); form.set("payment_method", input.paymentMethod); form.set("notes", input.notes); form.set("idempotency_key", key);
    const result = await addProductSale({ message: "", key }, form);
    if (result.error) return { error: result.message, uncertain: result.uncertain };
    router.refresh(); return {};
  }
  return <SalePicker products={products} currency={currency} storageKey={draftStorageKey(businessId, memberId, shiftId)} onSave={save} />;
}

export function DemoProductSaleForm({ shiftId }: { shiftId: string }) {
  const demo = useDemo();
  async function save(input: SaleInput, key: string): Promise<SaveResult> {
    demo.recordSale({ shiftId, ...input }, key); return {};
  }
  return <SalePicker products={demo.products} currency="KGS" storageKey={draftStorageKey("demo", "demo-employee", shiftId)} onSave={save} />;
}
