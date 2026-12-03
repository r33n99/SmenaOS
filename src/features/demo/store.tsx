"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { seedProducts, seedSales } from "./fixtures";
export { demoShiftId, demoClosedShiftId, demoLocations, demoShifts } from "./fixtures";
import { operationKey } from "@/features/workspace/sale-draft";

export type Product = { id: string; name: string; price: number; category?: string; imageUrl?: string | null; imageSlot?: number };
export type DemoSale = {
  id: string;
  createdAt: string;
  shiftId: string;
  items: { productId: string; name: string; price: number; quantity: number }[];
  total: number;
  paymentMethod: "CASH" | "CARD" | "OTHER";
  notes: string;
};

type DemoState = { products: Product[]; sales: DemoSale[] };
type DemoContextValue = DemoState & {
  addProduct: (name: string, price: number, category: string, imageUrl: string) => void;
  recordSale: (input: Omit<DemoSale, "id" | "createdAt" | "total" | "items"> & { items: { productId: string; quantity: number }[] }, key: string) => void;
};

const storageKey = "smenaos-demo-sales-v3";
const DemoContext = createContext<DemoContextValue | null>(null);
const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

function loadState(): DemoState {
  if (typeof window === "undefined") return { products: seedProducts, sales: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? localStorage.getItem("smenaos-demo-sales-v2") ?? "null");
    if (saved && Array.isArray(saved.products) && Array.isArray(saved.sales)) {
      return {
        products: [
          ...saved.products.filter((item: Product) => typeof item?.id === "string" && typeof item?.name === "string" && Number.isFinite(item?.price)).map((item: Product) => ({ ...seedProducts.find((seed) => seed.id === item.id), ...item })),
          ...seedProducts.filter((seed) => !saved.products.some((item: Product) => item?.id === seed.id)),
        ],
        sales: saved.sales.filter((item: DemoSale) => typeof item?.id === "string" && Array.isArray(item?.items) && Number.isFinite(item?.total)),
      };
    }
  } catch { /* A damaged local preview resets to sample data. */ }
  return { products: seedProducts, sales: [] };
}

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const mounted = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const [state, setState] = useState<DemoState>(loadState);

  useEffect(() => {
    if (mounted) localStorage.setItem(storageKey, JSON.stringify(state));
  }, [state, mounted]);

  function addProduct(name: string, price: number, category: string, imageUrl: string) {
    setState((current) => ({ ...current, products: [...current.products, { id: operationKey(), name: name.trim(), price, category: category.trim() || "Другое", imageUrl: imageUrl.trim() || null }] }));
  }

  function recordSale(input: Parameters<DemoContextValue["recordSale"]>[0], key: string) {
    const items = input.items.map(({ productId, quantity }) => {
      const product = state.products.find((item) => item.id === productId);
      if (!product || !Number.isInteger(quantity) || quantity < 1) throw new Error("Выберите товары из каталога");
      return { productId, name: product.name, price: product.price, quantity };
    });
    const total = items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0) / 100;
    setState((current) => {
      if (current.sales.some((sale) => sale.id === key)) return current;
      return { ...current, sales: [{ ...input, items, total, id: key, createdAt: new Date().toISOString() }, ...current.sales] };
    });
  }

  const visibleState = mounted ? state : { products: seedProducts, sales: [] };
  return <DemoContext.Provider value={{ ...visibleState, sales: [...seedSales, ...visibleState.sales.filter((sale) => !seedSales.some((seed) => seed.id === sale.id))].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), addProduct, recordSale }}>{children}</DemoContext.Provider>;
}

export function useDemo() {
  const context = useContext(DemoContext);
  if (!context) throw new Error("Демо-данные доступны только в режиме просмотра");
  return context;
}

