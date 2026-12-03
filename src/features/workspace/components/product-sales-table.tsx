import { money } from "@/features/workspace/schemas";
import styles from "../styles/reports.module.scss";

export type ProductSalesRow = { product_id: string; product_name: string; quantity: number; revenue: number };

export function ProductSalesTable({ rows, currency }: { rows: ProductSalesRow[]; currency: string }) {
  return <section className={styles.section}>
    <h2>Продажи по товарам</h2>
    {rows.length ? <>
      <div className={styles.mobileProducts}>{rows.map((row) => <article key={row.product_id}><div><p>{row.product_name}</p><small>{row.quantity} шт.</small></div><strong>{money(row.revenue, currency)}</strong></article>)}</div>
      <div className={styles.desktopTable}><table><caption className="sr-only">Продажи по товарам</caption><thead><tr><th>Товар</th><th>Количество</th><th>Сумма</th></tr></thead><tbody>{rows.map((row) => <tr key={row.product_id}><td>{row.product_name}</td><td className={styles.number}>{row.quantity}</td><td className={styles.number}>{money(row.revenue, currency)}</td></tr>)}</tbody></table></div>
    </> : <p className={styles.empty}>Продаж с выбранными товарами за этот период пока нет.</p>}
  </section>;
}
