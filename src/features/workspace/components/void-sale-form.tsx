"use client";
import { useActionState, useId } from "react";
import { voidSale, type ActionState } from "../actions";
import styles from "../styles/correction.module.scss";

export function VoidSaleForm({ saleId, onVoided }: { saleId: string; onVoided?: () => void }) {
  const [state, action, pending] = useActionState(async (previous: ActionState, form: FormData) => {
    const result = await voidSale(previous, form);
    if (!result.error) onVoided?.();
    return result;
  }, { message: "" });
  const id = useId();
  return <details className={styles.correction}>
    <summary>Отменить продажу</summary>
    <form action={action}>
      <input type="hidden" name="sale_id" value={saleId} />
      <label htmlFor={id}>Причина отмены</label>
      <input id={id} name="reason" required minLength={2} maxLength={500} disabled={pending} />
      <button type="submit" disabled={pending}>{pending ? "Отменяем…" : "Подтвердить отмену"}</button>
      {state.message && <p role={state.error ? "alert" : "status"}>{state.message}</p>}
    </form>
  </details>;
}
