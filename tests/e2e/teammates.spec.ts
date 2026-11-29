import { expect, test } from "@playwright/test";
import { onboard, signUp, uniq } from "./helpers";

test("find teammates links to a student's public portfolio", async ({ page, browser }) => {
  const id = uniq().slice(-6);
  await signUp(page, `เพื่อนมีพอร์ต ${id}`, `tm-${id}@example.test`);
  await onboard(page);
  await page.goto("/settings");
  await page.getByRole("switch", { name: /^ให้นักเรียนคนอื่นค้นหาโปรไฟล์ของฉันได้/ }).click();
  await page.getByRole("switch", { name: /^เปิด portfolio สาธารณะ/ }).click();
  await page.locator('input[name="public_handle"]').fill(`tm-${id}`);
  await page.getByRole("button", { name: "บันทึก", exact: true }).first().click();
  await expect(page.getByText("บันทึกการตั้งค่าความเป็นส่วนตัวแล้ว")).toBeVisible();

  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await signUp(other, `ผู้หาทีม ${id}`, `seek-${id}@example.test`);
  await onboard(other);
  await other.goto(`/teams/teammates?q=${encodeURIComponent(`เพื่อนมีพอร์ต ${id}`)}`);
  const card = other.locator("article", { hasText: `เพื่อนมีพอร์ต ${id}` });
  await expect(card.getByRole("link", { name: "ดู portfolio ฉบับเต็ม" })).toHaveAttribute("href", `/p/tm-${id}`);

  // A team owner can invite a discoverable student.
  await other.goto("/teams/new");
  await other.getByLabel("ชื่อทีม").fill(`ทีมเชิญ ${id}`);
  await other.getByLabel(/คำอธิบายทีม/).fill("ทีมสำหรับทดสอบคำเชิญ");
  await other.getByRole("button", { name: "สร้างทีม" }).click();
  await other.waitForURL(/\/manage\?created=1/);
  await other.goto(`/teams/teammates?q=${encodeURIComponent(`เพื่อนมีพอร์ต ${id}`)}`);
  await card.getByText("เชิญเข้าทีม").click();
  await card.getByRole("button", { name: "ส่งคำเชิญ" }).click();
  await expect(card.getByText("ส่งคำเชิญแล้ว")).toBeVisible();
  await ctx.close();
});
