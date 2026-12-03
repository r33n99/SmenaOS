import { sql } from "drizzle-orm";
import { z } from "zod";
import { userQuery } from "../db";
import { historyFiltersSchema, historyPageSize, type HistoryFilters, type HistoryOperation, type HistoryPage } from "@/features/workspace/history";

const cursorSchema = z.object({ at: z.iso.datetime(), kind: z.enum(["sale", "expense"]), id: z.uuid() });
export class HistoryInputError extends Error {}

export function parseHistoryCursor(value: string | null) {
  if (!value) return null;
  try {
    if (value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error();
    return cursorSchema.parse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
  } catch { throw new HistoryInputError("Некорректная страница истории. Обновите список"); }
}

export async function shiftHistory(userId: string, business: string, shift: string, input: HistoryFilters, cursorValue: string | null = null): Promise<HistoryPage> {
  const parsed = historyFiltersSchema.safeParse(input);
  if (!parsed.success) throw new HistoryInputError("Проверьте фильтры истории");
  const filters = parsed.data, cursor = parseHistoryCursor(cursorValue);
  const pattern = "%" + filters.q.replace(/[\\%_]/g, "\\$&") + "%";
  const rows = await userQuery<HistoryOperation>(userId, sql`
    with operations as (
      select sale.id,sale.created_at,sale.total_amount amount,sale.payment_method method,'sale'::text kind,
        null::text title,sale.notes,sale.voided_at,sale.void_reason
      from public.sales sale
      where sale.business_id=${business}::uuid and sale.shift_id=${shift}::uuid
        and ${filters.type === "all" || filters.type === "sale" || filters.type === "voided"}
        and (${filters.type !== "sale"} or sale.voided_at is null)
        and (${filters.type !== "voided"} or sale.voided_at is not null)
        and (${filters.method === "all"} or sale.payment_method::text=${filters.method})
        and (${!filters.q} or sale.id::text ilike ${pattern} or sale.notes ilike ${pattern}
          or exists(select 1 from public.sale_items item where item.business_id=${business}::uuid and item.sale_id=sale.id and item.product_name ilike ${pattern}))
      union all
      select expense.id,expense.created_at,expense.amount,expense.payment_method,'expense'::text,
        expense.title,null::text,null::timestamptz,null::text
      from public.expenses expense
      where expense.business_id=${business}::uuid and expense.shift_id=${shift}::uuid
        and ${filters.type === "all" || filters.type === "expense"}
        and (${filters.method === "all"} or expense.payment_method::text=${filters.method})
        and (${!filters.q} or expense.id::text ilike ${pattern} or expense.title ilike ${pattern})
    ), page as (
      select * from operations
      ${cursor ? sql`where (created_at,kind,id)<(${cursor.at}::timestamptz,${cursor.kind}::text,${cursor.id}::uuid)` : sql``}
      order by created_at desc,kind desc,id desc limit ${historyPageSize + 1}
    )
    select id,to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') date,
      amount::float8,method,kind,title,notes,voided_at "voidedAt",void_reason "voidReason",
      case when kind='sale' then coalesce((select jsonb_agg(jsonb_build_object(
        'productId',item.product_id,'name',item.product_name,'quantity',item.quantity::float8,
        'unitPrice',item.unit_price::float8,'amount',(item.quantity*item.unit_price)::float8) order by item.product_id)
        from public.sale_items item where item.business_id=${business}::uuid and item.sale_id=page.id),'[]'::jsonb)
      else '[]'::jsonb end items
    from page order by created_at desc,kind desc,id desc
  `);
  const operations = rows.slice(0, historyPageSize), last = operations.at(-1);
  return { operations, nextCursor: rows.length > historyPageSize && last
    ? Buffer.from(JSON.stringify({ at: last.date, kind: last.kind, id: last.id })).toString("base64url") : null };
}
