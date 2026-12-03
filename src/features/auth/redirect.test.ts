import { expect, it } from "vitest";
import { safeNextPath } from "./redirect";

it.each([
  null,
  "https://example.com",
  "//example.com",
  "/\\example.com",
  "/\n/example.com",
  "/a/..//example.com",
])("keeps callback redirects on this site: %s", (value) => {
  expect(safeNextPath(value)).toBe("/onboarding");
});
it("keeps valid local paths and queries", () => {
  expect(safeNextPath("/app/reports?from=2026-10-04")).toBe(
    "/app/reports?from=2026-10-04",
  );
});
