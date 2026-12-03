import type { ShiftReport } from "@/features/workspace/schemas";
import type { DemoSale, Product } from "./store";

export const demoShiftId = "33333333-3333-4333-8333-333333333333";
export const demoClosedShiftId = "44444444-4444-4444-8444-444444444444";
export const demoLocations = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Центр", address: "ул. Киевская, 120" },
  { id: "22222222-2222-4222-8222-222222222222", name: "Asia Mall", address: "пр. Чынгыза Айтматова, 3" },
];
export const seedProducts: Product[] = [
  { id: "a1111111-1111-4111-8111-111111111111", name: "Капучино", price: 220, category: "Кофе", imageSlot: 0 },
  { id: "a2222222-2222-4222-8222-222222222222", name: "Латте", price: 250, category: "Кофе", imageSlot: 1 },
  { id: "a3333333-3333-4333-8333-333333333333", name: "Эспрессо", price: 160, category: "Кофе", imageSlot: 2 },
  { id: "a4444444-4444-4444-8444-444444444444", name: "Круассан", price: 180, category: "Еда", imageSlot: 3 },
  { id: "a5555555-5555-4555-8555-555555555555", name: "Сэндвич", price: 340, category: "Еда", imageSlot: 4 },
  { id: "a6666666-6666-4666-8666-666666666666", name: "Вода", price: 80, category: "Напитки", imageSlot: 5 },
];

function receipt(index: number, shiftId: string, createdAt: string, paymentMethod: DemoSale["paymentMethod"], selection: [number, number][]): DemoSale {
  const items = selection.map(([productIndex, quantity]) => {
    const product = seedProducts[productIndex];
    return { productId: product.id, name: product.name, price: product.price, quantity };
  });
  return { id: `b0000000-0000-4000-8000-${String(index).padStart(12, "0")}`, shiftId, createdAt, paymentMethod, items, notes: "", total: items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0) / 100 };
}

export const seedSales = [
  receipt(1, demoShiftId, "2026-10-05T08:10:00Z", "CASH", [[0, 2], [3, 2]]),
  receipt(2, demoShiftId, "2026-10-05T08:20:00Z", "CARD", [[1, 1], [4, 1]]),
  receipt(3, demoShiftId, "2026-10-05T08:30:00Z", "OTHER", [[5, 2]]),
  receipt(4, demoClosedShiftId, "2026-10-04T09:00:00Z", "CASH", [[2, 3], [3, 2]]),
  receipt(5, demoClosedShiftId, "2026-10-04T10:00:00Z", "CARD", [[0, 2], [1, 2]]),
  receipt(6, demoClosedShiftId, "2026-10-04T11:00:00Z", "OTHER", [[4, 1], [5, 1]]),
];
export const demoExpenses = [
  { id: "c0000000-0000-4000-8000-000000000001", shiftId: demoShiftId, date: "2026-10-05T08:40:00Z", label: "Молоко", amount: 800, method: "CASH" as const, kind: "expense" },
  { id: "c0000000-0000-4000-8000-000000000002", shiftId: demoClosedShiftId, date: "2026-10-04T12:00:00Z", label: "Поставка продуктов", amount: 1500, method: "CASH" as const, kind: "expense" },
];

export function demoProductSales(sales: DemoSale[]) {
  const rows = new Map<string, { product_id: string; product_name: string; quantity: number; revenue: number }>();
  for (const item of sales.flatMap((sale) => sale.items)) {
    const row = rows.get(item.productId) ?? { product_id: item.productId, product_name: item.name, quantity: 0, revenue: 0 };
    row.quantity += item.quantity;
    row.revenue = (Math.round(row.revenue * 100) + Math.round(item.price * 100) * item.quantity) / 100;
    rows.set(item.productId, row);
  }
  return [...rows.values()].sort((a, b) => b.revenue - a.revenue);
}

// Every displayed total is derived from receipts and expenses used by the history.
export function demoShifts(sales: DemoSale[]): ShiftReport[] {
  return [demoShiftId, demoClosedShiftId].map((id, index) => {
    const receipts = sales.filter((sale) => sale.shiftId === id);
    const sum = (items: DemoSale[]) => items.reduce((total, item) => total + Math.round(item.total * 100), 0) / 100;
    const expenses = demoExpenses.filter((expense) => expense.shiftId === id);
    const expenseTotal = expenses.reduce((total, expense) => total + expense.amount, 0);
    const cashSales = sum(receipts.filter((sale) => sale.paymentMethod === "CASH"));
    const openingCash = index === 0 ? 5000 : 3000;
    const expectedCash = openingCash + cashSales - expenseTotal;
    return {
      id, location_id: demoLocations[index].id,
      employee_member_id: index === 0 ? "55555555-5555-4555-8555-555555555555" : "66666666-6666-4666-8666-666666666666",
      status: index === 0 ? "OPEN" : "CLOSED",
      opened_at: index === 0 ? "2026-10-05T08:00:00Z" : "2026-10-04T08:00:00Z",
      closed_at: index === 0 ? null : "2026-10-04T17:00:00Z",
      opening_cash: openingCash, expected_cash: expectedCash,
      actual_cash: index === 0 ? null : expectedCash - 50, difference: index === 0 ? null : -50,
      notes: index === 0 ? null : "Недостача 50 сом, проверим при следующей пересменке.",
      revenue: sum(receipts), cash_sales: cashSales,
      card_sales: sum(receipts.filter((sale) => sale.paymentMethod === "CARD")),
      other_sales: sum(receipts.filter((sale) => sale.paymentMethod === "OTHER")),
      expenses: expenseTotal, cash_expenses: expenseTotal, sale_count: receipts.length,
    };
  });
}
