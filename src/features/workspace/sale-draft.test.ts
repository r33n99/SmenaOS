import { beforeEach, describe, expect, it } from "vitest";
import { createDraftStore, draftStorageKey, readDraft } from "./sale-draft";

const product = "a1111111-1111-4111-8111-111111111111";
beforeEach(() => localStorage.clear());

describe("sale draft recovery", () => {
  it("restores the same operation and locks its payload after an uncertain save", () => {
    const key = draftStorageKey("business", "employee", "shift");
    const first = createDraftStore(key);
    const draft = { ...first.getSnapshot(), quantities: { [product]: 2 }, paymentMethod: "CARD" as const, notes: "Навынос", locked: true };
    expect(first.update(draft)).toBe(true);
    const recovered = createDraftStore(key).getSnapshot();
    expect(recovered).toEqual(draft);
    expect(recovered.key).toBe(draft.key);
  });
  it("does not expose one employee's cart in a different workspace or shift", () => {
    const first = createDraftStore(draftStorageKey("business", "a", "shift"));
    first.update({ ...first.getSnapshot(), quantities: { [product]: 1 } });
    for (const scope of [["business", "b", "shift"], ["other", "a", "shift"], ["business", "a", "other"]]) {
      expect(createDraftStore(draftStorageKey(...scope as [string, string, string])).getSnapshot().quantities).toEqual({});
    }
  });
  it("recovers from malformed storage without sending invalid quantities", () => {
    expect(readDraft("not json").quantities).toEqual({});
    const valid = createDraftStore("test").getSnapshot();
    expect(readDraft(JSON.stringify({ ...valid, quantities: { [product]: 100 } })).quantities).toEqual({});
    expect(readDraft(JSON.stringify({ ...valid, key: "broken" })).key).not.toBe("broken");
  });
});
