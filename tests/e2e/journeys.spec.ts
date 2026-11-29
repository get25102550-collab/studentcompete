import { expect, test, type Browser } from "@playwright/test";
import { PASSWORD, login, logout, onboard, signUp, uniq } from "./helpers";

const id = uniq();
const owner = { name: `เจ้าของทีม ทดสอบ ${id.slice(-5)}`, email: `owner-${id}@example.test` };
const member = { name: `สมาชิก ทดสอบ ${id.slice(-5)}`, email: `member-${id}@example.test` };

test.describe.configure({ mode: "serial" });

test("landing page renders, toggles language and links to sign up", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ศักยภาพของคุณมีค่ามากกว่าคะแนน");
  await page.getByRole("button", { name: "EN" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your Potential Deserves More Than a Score.");
  // interactive pieces
  await page.locator("#competitions").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Design" }).click();
  await expect(page.locator(".lp-comp")).toHaveCount(1);
  const task = page.locator(".lp-task").nth(2);
  await task.scrollIntoViewIfNeeded();
  await task.click();
  await expect(task).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "ไทย" }).first().click();
  await page.getByRole("link", { name: "เริ่มต้นใช้งานฟรี" }).click();
  await expect(page).toHaveURL(/\/signup/);
});

test("journey 1: sign up, 3-step onboarding, protected routes, logout and login", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
  await signUp(page, owner.name, owner.email);
  await onboard(page);
  await expect(page.getByText("ตั้งค่าโปรไฟล์เสร็จแล้ว")).toBeVisible();
  await logout(page);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
  await login(page, owner.email);
  await expect(page).toHaveURL(/\/dashboard/);
  // wrong password shows an error, not a crash
  await logout(page);
  await page.goto("/login");
  await page.getByLabel("อีเมล").fill(owner.email);
  await page.getByLabel("รหัสผ่าน").fill("wrong-password-1");
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
});

test("journey 2: take an assessment and get a server-scored, explained level", async ({ page }) => {
  await login(page, owner.email);
  await page.goto("/assessments");
  await page.locator("section.sc-card", { hasText: "การเขียนโปรแกรม Python" }).getByRole("link", { name: /^เริ่ม$/ }).first().click();
  await page.getByRole("button", { name: "เริ่มทำแบบประเมิน" }).click();
  await page.waitForURL(/\/take\//);
  const groups = page.locator('[role="radiogroup"]');
  const n = await groups.count();
  expect(n).toBeGreaterThan(3);
  for (let i = 0; i < n; i++) await groups.nth(i).locator('input[type="radio"]').first().check();
  await page.getByRole("button", { name: "ส่งคำตอบ" }).click();
  await page.waitForURL(/\/skills\/101/);
  await expect(page.getByText(/ความรู้ถูก \d+\/\d+ ข้อ/).first()).toBeVisible();
  await page.goto("/skills");
  await expect(page.getByText("การเขียนโปรแกรม Python").first()).toBeVisible();
});

test("journey 3: discover competitions, filter, view readiness and bookmark", async ({ page }) => {
  await login(page, owner.email);
  await page.goto("/competitions");
  await expect(page.getByText("(ตัวอย่าง)").first()).toBeVisible();
  await page.getByRole("searchbox").or(page.locator('input[name="q"]')).first().fill("ข้อมูล");
  await page.keyboard.press("Enter");
  await page.waitForURL(/q=/);
  await page.goto("/competitions");
  await page.locator('a[href^="/competitions/"]').filter({ hasNotText: "จับคู่" }).first().click();
  await page.waitForURL(/\/competitions\/[0-9a-f-]{36}/);
  await expect(page.getByText(/ความพร้อม|ทักษะที่แนะนำ|ระดับของคุณ/).first()).toBeVisible();
  const bm = page.getByRole("button", { name: /บันทึก/ }).first();
  await bm.click();
  await expect(page.getByRole("button", { name: /บันทึกแล้ว|เลิกบันทึก/ }).first()).toBeVisible();
  await page.goto("/competitions/matches");
  await expect(page.getByRole("heading", { name: "จับคู่การแข่งขันสำหรับคุณ" })).toBeVisible();
});

test("journey 4: create a team, another student applies, owner accepts, they collaborate in the workspace", async ({ page, browser }) => {
  await login(page, owner.email);
  await page.goto("/teams/new");
  await page.getByLabel("ชื่อทีม").fill(`ทีมทดสอบ ${id}`);
  await page.getByLabel(/คำอธิบายทีม/).fill("ทีมสำหรับทดสอบระบบ");
  await page.getByRole("button", { name: "สร้างทีม" }).click();
  await page.waitForURL(/\/manage\?created=1/);
  const teamUrl = page.url().replace(/\/manage.*$/, "");
  await page.getByLabel("ชื่อตำแหน่ง").fill("Data Analyst");
  await page.getByRole("button", { name: "เพิ่มตำแหน่ง" }).click();
  await expect(page.getByText("Data Analyst").first()).toBeVisible();

  const ctx = await (browser as Browser).newContext();
  const p2 = await ctx.newPage();
  await signUp(p2, member.name, member.email);
  await onboard(p2);
  // not a member yet → workspace is locked
  await p2.goto(`${teamUrl}/workspace`);
  await expect(p2.getByText("พื้นที่ทำงานนี้เป็นของสมาชิกทีมเท่านั้น")).toBeVisible();
  await p2.goto(teamUrl);
  await p2.getByLabel(/แนะนำตัว/).fill("สนใจเข้าร่วมทีมครับ");
  await p2.getByRole("button", { name: "ส่งคำขอ" }).click();
  await expect(p2.getByText(/ส่งคำขอแล้ว/).first()).toBeVisible();

  await page.goto(`${teamUrl}/manage`);
  await expect(page.getByText(member.name).first()).toBeVisible();
  await page.getByRole("button", { name: "รับเข้าทีม" }).click();
  await expect(page.getByText("รับเข้าทีมแล้ว").first()).toBeVisible();

  await page.goto(`${teamUrl}/workspace`);
  await page.getByLabel("ชื่องาน").fill("วิเคราะห์ข้อมูลตัวอย่าง");
  await page.locator('form:has(input[name="title"]) select[name="assignee_id"]').first().selectOption({ label: member.name });
  await page.getByRole("button", { name: "เพิ่มงาน" }).click();
  await expect(page.getByText("วิเคราะห์ข้อมูลตัวอย่าง").first()).toBeVisible();

  await p2.goto(`${teamUrl}/workspace`);
  await expect(p2.getByText("วิเคราะห์ข้อมูลตัวอย่าง").first()).toBeVisible();
  await p2.getByLabel(/สถานะของ วิเคราะห์ข้อมูลตัวอย่าง/).selectOption("done");
  await expect(p2.locator(".kanban-col").nth(2).getByText("วิเคราะห์ข้อมูลตัวอย่าง")).toBeVisible();
  await p2.getByLabel("ข้อความ").fill("ทำเสร็จแล้วครับ");
  await p2.getByRole("button", { name: "โพสต์" }).click();
  await expect(p2.getByText("ทำเสร็จแล้วครับ")).toBeVisible();
  await p2.goto("/notifications");
  await expect(p2.getByText(/ได้รับมอบหมายงาน|รับเข้าทีม|คำขอ/).first()).toBeVisible();
  await ctx.close();
});

test("journey 5: build a portfolio, publish it and view it anonymously", async ({ page, browser }) => {
  await login(page, owner.email);
  await page.goto("/portfolio/projects");
  await page.getByLabel("ชื่อโครงการ").fill("โครงการสาธารณะ");
  await page.locator('input[name="is_public"]').check();
  await page.getByRole("button", { name: "เพิ่มโครงการ" }).click();
  await expect(page.getByText("เพิ่มโครงการแล้ว")).toBeVisible();
  await page.getByLabel("ชื่อโครงการ").fill("โครงการลับ");
  await page.getByRole("button", { name: "เพิ่มโครงการ" }).click();
  await expect(page.getByRole("heading", { name: "โครงการลับ" })).toBeVisible();

  const handle = `e2e-${id}`.slice(0, 31).toLowerCase();
  await page.goto("/settings");
  await page.getByRole("switch", { name: /เปิด portfolio สาธารณะ/ }).check();
  await page.getByLabel("ชื่อลิงก์ portfolio").fill(handle);
  await page.getByRole("button", { name: "บันทึก" }).first().click();
  await expect(page.getByText("บันทึกการตั้งค่าความเป็นส่วนตัวแล้ว")).toBeVisible();

  const anon = await (browser as Browser).newContext();
  const p = await anon.newPage();
  await p.goto(`/p/${handle}`);
  await expect(p.getByRole("heading", { name: owner.name })).toBeVisible();
  await expect(p.getByText("โครงการสาธารณะ")).toBeVisible();
  await expect(p.getByText("โครงการลับ")).toHaveCount(0);
  await expect(p.getByText(owner.email)).toHaveCount(0);
  await anon.close();
});

test("password reset email is sent and the link lets the user set a new password", async ({ page, request }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("อีเมล").fill(owner.email);
  await page.getByRole("button", { name: /ส่งลิงก์/ }).click();
  await expect(page.getByText(/ถ้ามีบัญชีที่ใช้อีเมลนี้/)).toBeVisible();
  const mailpit = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
  let link = "";
  for (let i = 0; i < 20 && !link; i++) {
    const list = await (await request.get(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${owner.email}`)}`)).json();
    const msg = list.messages?.[0];
    if (msg) {
      const full = await (await request.get(`${mailpit}/api/v1/message/${msg.ID}`)).json();
      link = (String(full.HTML ?? full.Text).match(/href="([^"]+)"/)?.[1] ?? "").replace(/&amp;/g, "&");
    }
    if (!link) await page.waitForTimeout(500);
  }
  expect(link).toContain("http");
  await page.goto(link);
  await page.waitForURL(/reset-password/);
  const next = "Changed-pass-456";
  await page.getByLabel("รหัสผ่านใหม่").fill(next);
  await page.getByLabel(/ยืนยันรหัสผ่าน/).fill(next);
  await page.getByRole("button", { name: /ตั้งรหัสผ่าน|บันทึก/ }).click();
  await page.waitForURL(/dashboard/);
  expect(PASSWORD).not.toBe(next);
});
