import { expect, test } from "@playwright/test";
import { onboard, signUp, uniq } from "./helpers";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

test("students can attach a Drive link and a PDF to their public portfolio", async ({ page, browser }) => {
  const id = uniq().slice(-6);
  await signUp(page, `นักเรียนพอร์ต ${id}`, `pf-${id}@example.test`);
  await onboard(page);
  await page.goto("/settings");

  // Turn on the public portfolio with a link name.
  await page.getByRole("switch", { name: /^เปิด portfolio สาธารณะ/ }).click();
  await page.locator('input[name="public_handle"]').fill(`pf-${id}`);
  await page.getByRole("button", { name: "บันทึก", exact: true }).first().click();
  await expect(page.getByText("บันทึกการตั้งค่าความเป็นส่วนตัวแล้ว")).toBeVisible();

  const card = page.locator("#portfolio-file");
  // Non-https links are refused.
  await card.locator('input[name="portfolio_url"]').fill("http://example.com/x");
  await card.getByRole("button", { name: "บันทึก" }).click();
  await expect(card.getByText("ใส่ลิงก์ที่ขึ้นต้นด้วย https:// เช่น ลิงก์ Google Drive")).toBeVisible();

  // A file that only pretends to be a PDF is refused.
  await card.locator('input[name="portfolio_url"]').fill("https://drive.google.com/file/d/abc/view");
  await card.locator('input[type="file"]').setInputFiles({ name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf at all") });
  await card.getByRole("button", { name: "บันทึก" }).click();
  await expect(card.getByText("ไฟล์นี้ไม่ใช่ PDF")).toBeVisible();

  await card.locator('input[type="file"]').setInputFiles({ name: "portfolio.pdf", mimeType: "application/pdf", buffer: PDF });
  await card.getByRole("button", { name: "บันทึก" }).click();
  await expect(card.getByText("บันทึก portfolio ฉบับเต็มแล้ว")).toBeVisible();
  await expect(card.getByText("เปิดไฟล์ PDF ปัจจุบัน")).toBeVisible();

  // A logged-out visitor sees both on the public page.
  const ctx = await browser.newContext();
  const visitor = await ctx.newPage();
  await visitor.goto(`/p/pf-${id}`);
  await expect(visitor.getByText("Portfolio ฉบับเต็ม")).toBeVisible();
  await expect(visitor.getByRole("link", { name: "เปิดลิงก์ portfolio" })).toHaveAttribute("href", "https://drive.google.com/file/d/abc/view");
  const pdfHref = await visitor.getByRole("link", { name: "เปิดไฟล์ PDF" }).getAttribute("href");
  expect(pdfHref).toContain("/storage/v1/object/sign/portfolio/");
  const res = await visitor.request.get(pdfHref!);
  expect(res.status()).toBe(200);
  expect((await res.body()).subarray(0, 4).toString()).toBe("%PDF");

  // Removing the PDF hides it from the public page.
  await card.getByText("ลบไฟล์ PDF นี้").click();
  await card.getByRole("button", { name: "บันทึก" }).click();
  await expect(card.getByText("เปิดไฟล์ PDF ปัจจุบัน")).toHaveCount(0);
  await visitor.reload();
  await expect(visitor.getByRole("link", { name: "เปิดไฟล์ PDF" })).toHaveCount(0);
  await expect(visitor.getByRole("link", { name: "เปิดลิงก์ portfolio" })).toBeVisible();
  await ctx.close();
});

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
