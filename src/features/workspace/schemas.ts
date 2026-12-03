import { z } from "zod";

export const moneySchema = z
  .string()
  .trim()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, "Введите сумму с точностью до двух знаков")
  .transform(Number);
export const positiveMoneySchema = moneySchema.refine(
  (amount) => amount > 0,
  "Сумма должна быть больше нуля",
);
export const workspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Название бизнеса — минимум 2 символа")
    .max(120),
  location: z
    .string()
    .trim()
    .min(2, "Название точки — минимум 2 символа")
    .max(120),
  currency: z.enum(["KGS", "KZT", "USD", "RUB"]),
});
export const openShiftSchema = z.object({
  location_id: z.uuid(),
  amount: moneySchema,
});
export const transactionSchema = z.object({
  shift_id: z.uuid(),
  amount: positiveMoneySchema,
  payment_method: z.enum(["CASH", "CARD", "OTHER"]),
  notes: z.string().trim().max(500),
  idempotency_key: z.uuid(),
});
export const closeShiftSchema = z.object({
  shift_id: z.uuid(),
  amount: moneySchema,
  notes: z.string().trim().max(500),
});
export const invitationSchema = z.object({
  email: z.email().max(254),
  location_id: z.uuid(),
});
export const productSchema = z.object({
  name: z.string().trim().min(1, "Укажите название товара").max(160),
  price: positiveMoneySchema,
  category: z.string().trim().min(1).max(60),
  image_url: z.string().trim().max(2048).refine((value) => !value || /^\/api\/product-images\/[a-f0-9-]{36}$/.test(value) || (URL.canParse(value) && new URL(value).protocol === "https:" && !/[\s<>"']/.test(value)), "Выберите фото или укажите ссылку с https://"),
});
export const productSaleSchema = z.object({
  shift_id: z.uuid(),
  idempotency_key: z.uuid(),
  payment_method: z.enum(["CASH", "CARD", "OTHER"]),
  notes: z.string().trim().max(500),
  items: z.array(z.object({
    productId: z.uuid(),
    quantity: z.number().int().min(1).max(99),
  })).min(1, "Выберите хотя бы один товар").max(30, "В чеке может быть не больше 30 разных товаров"),
}).refine((sale) => new Set(sale.items.map((item) => item.productId)).size === sale.items.length, "Товар повторяется в чеке");
export const tokenSchema = z.uuid("Введите код приглашения");

export function expectedCash(
  opening: number,
  cashSales: number,
  cashExpenses: number,
) {
  return (
    (Math.round(opening * 100) +
      Math.round(cashSales * 100) -
      Math.round(cashExpenses * 100)) /
    100
  );
}

export function money(amount: number, currency: string) {
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export const paymentLabels = {
  CASH: "Наличные",
  CARD: "Карта",
  OTHER: "Перевод / другое",
};

export function dateTime(value: string, timezone: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: timezone,
  }).format(new Date(value));
}

export type ShiftReport = {
  id: string;
  location_id: string;
  employee_member_id: string;
  status: "OPEN" | "CLOSED";
  opened_at: string;
  closed_at: string | null;
  opening_cash: number;
  expected_cash: number | null;
  actual_cash: number | null;
  difference: number | null;
  notes: string | null;
  revenue: number;
  cash_sales: number;
  card_sales: number;
  other_sales: number;
  expenses: number;
  cash_expenses: number;
  sale_count: number;
};
