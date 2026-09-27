import { expect, test } from "@playwright/test";

test("landing page leads to registration", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /закрывайте смену/i })).toBeVisible();
  await page.getByRole("link", { name: "Попробовать бесплатно" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading", { name: "Создайте SmenaOS" })).toBeVisible();
});
