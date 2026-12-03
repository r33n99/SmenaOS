import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ProductSaleForm } from "./product-sale-form";
import { addProductSale } from "../actions";
import { draftStorageKey } from "../sale-draft";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../actions", () => ({ addProductSale: vi.fn() }));
const product = { id: "a1111111-1111-4111-8111-111111111111", name: "Капучино", price: 220 };
const storageKey = draftStorageKey("business", "member", "shift");
const props = { shiftId: "shift", businessId: "business", memberId: "member", products: [product], currency: "KGS" };

beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("sale recovery", () => {
  it("freezes an uncertain request and retries the same payload after remount", async () => {
    vi.mocked(addProductSale).mockResolvedValueOnce({ message: "Связь прервалась", error: true, uncertain: true });
    const first = render(<ProductSaleForm {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Добавить Капучино" }));
    fireEvent.click(screen.getByRole("button", { name: "Записать продажу" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Повторить запись" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "Добавить Капучино" })).toBeDisabled();
    const initialForm = vi.mocked(addProductSale).mock.calls[0][1];
    first.unmount();
    render(<ProductSaleForm {...props} />);
    expect(screen.getByRole("button", { name: "Добавить Капучино" })).toBeDisabled();
    vi.mocked(addProductSale).mockResolvedValueOnce({ message: "Продажа записана" });
    fireEvent.click(screen.getByRole("button", { name: "Повторить запись" }));
    await waitFor(() => expect(screen.getByText("Продажа записана", { exact: true })).toHaveAttribute("role", "status"));
    const retryForm = vi.mocked(addProductSale).mock.calls[1][1];
    expect(Object.fromEntries(retryForm)).toEqual(Object.fromEntries(initialForm));
    const recovered = JSON.parse(localStorage.getItem(storageKey)!);
    expect(recovered.quantities).toEqual({});
    expect(recovered.locked).toBe(false);
    expect(recovered.key).not.toBe(initialForm.get("idempotency_key"));
  });
  it("allows correcting a rejected sale without clearing the cart", async () => {
    vi.mocked(addProductSale).mockResolvedValueOnce({ message: "Товар больше не продаётся", error: true, uncertain: false });
    render(<ProductSaleForm {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Добавить Капучино" }));
    fireEvent.click(screen.getByRole("button", { name: "Записать продажу" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Добавить Капучино" })).toBeEnabled());
    expect(JSON.parse(localStorage.getItem(storageKey)!).quantities[product.id]).toBe(1);
    expect(JSON.parse(localStorage.getItem(storageKey)!).locked).toBe(false);
  });
});
