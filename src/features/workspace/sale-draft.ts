import { z } from "zod";

const draftSchema = z.object({
  quantities: z.record(z.uuid(), z.number().int().min(1).max(99)).refine((items) => Object.keys(items).length <= 30),
  paymentMethod: z.enum(["CASH", "CARD", "OTHER"]),
  notes: z.string().max(500),
  key: z.uuid(),
  locked: z.boolean(),
});

export type SaleDraft = z.infer<typeof draftSchema>;
export const emptyDraft: SaleDraft = { quantities: {}, paymentMethod: "CASH", notes: "", key: "", locked: false };

// getRandomValues also works when a phone opens a local preview over LAN HTTP.
export function operationKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function draftStorageKey(businessId: string, memberId: string, shiftId: string) {
  return `smenaos-sale-draft-v1:${businessId}:${memberId}:${shiftId}`;
}

export function readDraft(raw: string | null): SaleDraft {
  try {
    const parsed = draftSchema.safeParse(JSON.parse(raw ?? "null"));
    if (parsed.success) return parsed.data;
  } catch { /* Invalid browser data starts a fresh cart. */ }
  return { ...emptyDraft, key: operationKey() };
}

export function createDraftStore(storageKey: string) {
  let snapshot: SaleDraft | undefined;
  const listeners = new Set<() => void>();
  function getSnapshot() {
    if (!snapshot) {
      try { snapshot = readDraft(localStorage.getItem(storageKey)); }
      catch { snapshot = readDraft(null); }
    }
    return snapshot;
  }
  function update(next: SaleDraft): boolean {
    snapshot = next;
    let saved = true;
    try { localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { saved = false; }
    listeners.forEach((listener) => listener());
    return saved;
  }
  return {
    getSnapshot,
    getServerSnapshot: () => emptyDraft,
    update,
    subscribe(listener: () => void) {
      listeners.add(listener);
      function changed(event: StorageEvent) {
        if (event.storageArea === localStorage && event.key === storageKey) {
          snapshot = readDraft(event.newValue);
          listeners.forEach((notify) => notify());
        }
      }
      window.addEventListener("storage", changed);
      return () => { listeners.delete(listener); window.removeEventListener("storage", changed); };
    },
  };
}
