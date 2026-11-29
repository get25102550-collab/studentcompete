import { expect, test } from "@playwright/test";
import { onboard, signUp, uniq } from "./helpers";

test("login is rate limited per email after repeated wrong passwords", async ({ page }) => {
  const email = `rl-${uniq()}@example.test`;
  await page.goto("/login");
  for (let i = 0; i < 8; i++) {
    await page.getByLabel("อีเมล").fill(email);
    await page.getByLabel("รหัสผ่าน").fill("wrong-password-1");
    await page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
    await expect(page.getByText("อีเมลหรือรหัสผ่านไม่ถูกต้อง")).toBeVisible();
  }
  await page.getByLabel("รหัสผ่าน").fill("wrong-password-1");
  await page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
  await expect(page.getByText("ลองหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่")).toBeVisible();
});

test("students cannot open admin pages", async ({ page }) => {
  const id = uniq().slice(-6);
  await signUp(page, `นักเรียนความปลอดภัย ${id}`, `sec-${id}@example.test`);
  await onboard(page);
  for (const path of ["/admin", "/admin/catalog", "/admin/import", "/admin/reviews", "/admin/competitions/new"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/dashboard/);
  }
});
