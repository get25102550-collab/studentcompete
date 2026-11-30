import { test, expect } from "@playwright/test";

test("switches between Thai and English and remembers the choice", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/login");
  await expect(page.locator("h1")).toHaveText("เข้าสู่ระบบ");

  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.locator("h1")).toHaveText("Sign in");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  // Choice is kept across pages.
  await page.goto("/signup");
  await expect(page.getByLabel("Full name (Thai)")).toBeVisible();

  await page.getByRole("button", { name: "เปลี่ยนเป็นภาษาไทย" }).click();
  await expect(page.getByLabel("ชื่อ-นามสกุล (ภาษาไทย)")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "th");

  expect(errors).toEqual([]);
});
