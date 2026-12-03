import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ShiftHistory } from "./shift-history";
import type { HistoryOperation, HistoryPage } from "../history";

vi.mock("../actions", () => ({ voidSale: vi.fn() }));
const props = { shiftId: "shift", scope: "business:member", currency: "KGS", timezone: "Asia/Bishkek", canVoid: false };
const clients: QueryClient[] = [];
function operation(id: string, name: string, kind: "sale" | "expense" = "sale"): HistoryOperation {
  return { id, kind, date: "2026-10-23T09:00:00Z", amount: 100, method: "CASH", title: kind === "expense" ? name : null, notes: null, voidedAt: null, voidReason: null,
    items: kind === "sale" ? [{ productId: id, name, quantity: 1, unitPrice: 100, amount: 100 }] : [] };
}
function response(operations: HistoryOperation[], nextCursor: string | null = null) {
  return { ok: true, status: 200, json: async (): Promise<HistoryPage> => ({ operations, nextCursor }) } as Response;
}
function view(active = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client);
  return { ...render(<QueryClientProvider client={client}><ShiftHistory {...props} active={active}/></QueryClientProvider>), client };
}
beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.unstubAllGlobals(); });

describe("shift history recovery", () => {
  it("ignores an old response when filters change during loading", async () => {
    let finish!: (value: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(response([operation("expense", "Молоко", "expense")]));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Расходы" }));
    await screen.findByRole("button", { name: /Открыть расход: Молоко/ });
    await act(async () => finish(response([operation("old", "Старая продажа")])));
    expect(screen.queryByRole("button", { name: /Старая продажа/ })).not.toBeInTheDocument();
    expect(String(vi.mocked(fetch).mock.calls[1][0])).toContain("type=expense");
  });

  it("keeps loaded receipts when the next page fails and retries its cursor", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(response([operation("first", "Кофе")], "next"))
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce(response([operation("second", "Чай")]));
    view();
    await screen.findByRole("button", { name: /Открыть чек: 1 × Кофе/ });
    fireEvent.click(screen.getByRole("button", { name: "Показать ещё" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: /Открыть чек: 1 × Кофе/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Повторить загрузку" }));
    await screen.findByRole("button", { name: /Открыть чек: 1 × Чай/ });
    expect(screen.getAllByRole("button", { name: /Открыть чек:/ })).toHaveLength(2);
    expect(String(vi.mocked(fetch).mock.calls[1][0])).toContain("cursor=next");
    expect(String(vi.mocked(fetch).mock.calls[2][0])).toContain("cursor=next");
  });

  it("refreshes when returning from the cashier and preserves selected filters", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(response([operation("first", "Кофе")]))
      .mockResolvedValueOnce(response([operation("expense", "Молоко", "expense")]))
      .mockResolvedValueOnce(response([operation("new", "Поставщик", "expense")]));
    const result = view();
    await screen.findByRole("button", { name: /Открыть чек:/ });
    fireEvent.click(screen.getByRole("button", { name: "Расходы" }));
    await screen.findByRole("button", { name: /Открыть расход: Молоко/ });
    result.rerender(<QueryClientProvider client={result.client}><ShiftHistory {...props} active={false}/></QueryClientProvider>);
    result.rerender(<QueryClientProvider client={result.client}><ShiftHistory {...props} active/></QueryClientProvider>);
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledTimes(3));
    await screen.findByRole("button", { name: /Открыть расход: Поставщик/ });
    expect(screen.getByRole("button", { name: "Расходы" })).toHaveAttribute("aria-pressed", "true");
  });
});
