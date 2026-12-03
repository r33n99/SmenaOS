import { describe, expect, it } from "vitest";
import {
  expectedCash,
  moneySchema,
  positiveMoneySchema,
  productSaleSchema,
  workspaceSchema,
} from "./schemas";
import { csvCell, reportFilters } from "./reports";

describe("cash validation and reconciliation", () => {
  it("keeps cent precision when calculating cash", () => {
    expect(expectedCash(0.1, 0.2, 0)).toBe(0.3);
    expect(expectedCash(1000, 750.25, 100.5)).toBe(1649.75);
  });
  it("accepts zero opening balance but not zero transactions", () => {
    expect(moneySchema.parse("0")).toBe(0);
    expect(positiveMoneySchema.safeParse("0").success).toBe(false);
  });
  it.each(["", "-1", "Infinity", "NaN", "1e3", "1.001", "10000000000", "1,50"])(
    "rejects invalid monetary input %s",
    (input) => {
      expect(moneySchema.safeParse(input).success).toBe(false);
    },
  );
  it("validates names and supported currencies", () => {
    expect(
      workspaceSchema.safeParse({
        name: "  ",
        location: "Центр",
        currency: "KGS",
      }).success,
    ).toBe(false);
    expect(
      workspaceSchema.parse({
        name: " Кофейня ",
        location: "Центр",
        currency: "KGS",
      }).name,
    ).toBe("Кофейня");
  });
});

describe("product sale validation", () => {
  const sale = {
    shift_id: "33333333-3333-4333-8333-333333333333",
    idempotency_key: "44444444-4444-4444-8444-444444444444",
    payment_method: "CARD",
    notes: "",
    items: [{ productId: "a1111111-1111-4111-8111-111111111111", quantity: 2 }],
  };
  it("accepts a product and quantity, and rejects an empty or repeated selection", () => {
    expect(productSaleSchema.safeParse(sale).success).toBe(true);
    expect(productSaleSchema.safeParse({ ...sale, items: [] }).success).toBe(false);
    expect(productSaleSchema.safeParse({ ...sale, items: [...sale.items, ...sale.items] }).success).toBe(false);
  });
});

describe("reports", () => {
  it("uses inclusive calendar dates in Bishkek", () => {
    const filters = reportFilters({ from: "2026-10-04", to: "2026-10-04" });
    expect(filters.error).toBeUndefined();
    expect(filters.fromTime).toBe("2026-10-03T18:00:00.000Z");
    expect(filters.toTime).toBe("2026-10-04T18:00:00.000Z");
  });
  it.each([
    { from: "2026-02-30" },
    { from: "2026-10-10", to: "2026-10-01" },
    { from: "2020-01-01", to: "2026-10-01" },
    { location: "invalid" },
  ])("rejects invalid report filters", (filters) => {
    expect(reportFilters(filters).error).toBeTruthy();
  });
  it("escapes cells and neutralizes spreadsheet formulas", () => {
    expect(csvCell('a;"b')).toBe('"a;""b"');
    expect(csvCell("=1+1")).toBe('"\'=1+1"');
    expect(csvCell(" @SUM(1)")).toBe('"\' @SUM(1)"');
    expect(csvCell(-12.5)).toBe('"-12.5"');
  });
});
