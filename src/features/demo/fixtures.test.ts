import { describe, expect, it } from "vitest";
import { demoExpenses, demoProductSales, demoShifts, demoShiftId, seedSales } from "./fixtures";

describe("consistent demo reports", () => {
  it("reconciles every shift with its receipts, products and cash expenses", () => {
    expect(seedSales).toHaveLength(6);
    expect(seedSales.reduce((sum, sale) => sum + sale.total, 0)).toBe(3750);
    expect(demoProductSales(seedSales).reduce((sum, row) => sum + row.revenue, 0)).toBe(3750);
    for (const shift of demoShifts(seedSales)) {
      const sales = seedSales.filter((sale) => sale.shiftId === shift.id);
      const itemsRevenue = sales.flatMap((sale) => sale.items).reduce((sum, item) => sum + item.price * item.quantity, 0);
      expect(shift.revenue).toBe(itemsRevenue);
      expect(shift.sale_count).toBe(sales.length);
      expect(shift.cash_sales + shift.card_sales + shift.other_sales).toBe(shift.revenue);
      expect(shift.expenses).toBe(demoExpenses.filter((expense) => expense.shiftId === shift.id).reduce((sum, expense) => sum + expense.amount, 0));
      expect(shift.expected_cash).toBe(shift.opening_cash + shift.cash_sales - shift.cash_expenses);
      if (shift.status === "CLOSED") expect(shift.actual_cash! - shift.expected_cash!).toBe(shift.difference);
    }
  });
  it("includes a new receipt exactly once in the matching shift without changing other shifts", () => {
    const before = demoShifts(seedSales);
    const added = { ...seedSales[0], id: "new", total: 0.30, items: [{ ...seedSales[0].items[0], price: 0.10, quantity: 3 }] };
    const after = demoShifts([...seedSales, added]);
    expect(after.find((shift) => shift.id === demoShiftId)?.revenue).toBe(1550.30);
    expect(after[0].sale_count).toBe(before[0].sale_count + 1);
    expect(after[1]).toEqual(before[1]);
  });
});
