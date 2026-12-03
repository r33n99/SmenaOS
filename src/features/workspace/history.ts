import { z } from "zod";

export const historyFiltersSchema = z.object({
  q: z.string().trim().max(120).default(""),
  type: z.enum(["all", "sale", "expense", "voided"]).default("all"),
  method: z.enum(["all", "CASH", "CARD", "OTHER"]).default("all"),
});
export type HistoryFilters = z.infer<typeof historyFiltersSchema>;
export const defaultHistoryFilters: HistoryFilters = { q: "", type: "all", method: "all" };
export const historyPageSize = 20;

export type HistoryItem = { productId: string; name: string; quantity: number; unitPrice: number; amount: number };
export type HistoryOperation = {
  id: string; date: string; kind: "sale" | "expense";
  amount: number; method: "CASH" | "CARD" | "OTHER";
  title: string | null; notes: string | null; items: HistoryItem[];
  voidedAt: string | null; voidReason: string | null;
};
export type HistoryPage = { operations: HistoryOperation[]; nextCursor: string | null };

export function historyLabel(operation: HistoryOperation) {
  if (operation.kind === "expense") return operation.title || "Расход";
  return operation.items.map(item => `${item.quantity} × ${item.name}`).join(", ") || operation.notes || "Продажа";
}
