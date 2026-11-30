import { readFileSync } from "node:fs";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { PASSWORD, onboard, signUp, uniq } from "./helpers";

test.describe.configure({ mode: "serial" });

function localEnv() {
  const env: Record<string, string> = {};
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return { url: env.NEXT_PUBLIC_SUPABASE_URL, key: env.SUPABASE_SECRET_KEY };
}

async function profileIdByName(request: APIRequestContext, name: string) {
  const { url, key } = localEnv();
  const res = await request.get(`${url}/rest/v1/profiles?select=id&full_name=eq.${encodeURIComponent(name)}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  const rows = await res.json();
  return rows[0]?.id as string | undefined;
}

const id = uniq();
const person = { name: `บัญชีเดียว ทดสอบ ${id.slice(-6)}`, email: `one-${id}@example.test` };

test("one account per person: same name or same email is refused", async ({ page }) => {
  await signUp(page, person.name, person.email);
  await page.context().clearCookies();

  // Same name, different spacing and case, different email
  await page.goto("/signup");
  await page.getByLabel("ชื่อ-นามสกุล (ภาษาไทย)").fill(`  ${person.name.toUpperCase().replace(" ", "   ")} `);
  await page.getByLabel("ชื่อ-นามสกุล (ภาษาอังกฤษ)").fill("Second Person");
  await page.getByLabel("อีเมล").fill(`two-${id}@example.test`);
  await page.getByLabel("รหัสผ่าน").fill(PASSWORD);
  await page.locator('input[name="accept"]').check();
  await page.getByRole("button", { name: "สร้างบัญชี" }).click();
  await expect(page.getByText("ชื่อ-นามสกุลนี้มีบัญชีอยู่แล้ว", { exact: false })).toBeVisible();
  await expect(page).toHaveURL(/\/signup/);

  // Same email, different name
  await page.getByLabel("ชื่อ-นามสกุล (ภาษาไทย)").fill(`คนใหม่ ${id.slice(-6)}`);
  await page.getByLabel("อีเมล").fill(person.email);
  await page.getByLabel("รหัสผ่าน").fill(PASSWORD);
  await page.locator('input[name="accept"]').check();
  await page.getByRole("button", { name: "สร้างบัญชี" }).click();
  await expect(page.getByText("อีเมลนี้มีบัญชีอยู่แล้ว", { exact: false })).toBeVisible();
});

test("account deletion needs the password and the typed word, then removes the account", async ({ page, request }) => {
  await page.goto("/login");
  await page.getByLabel("อีเมล").fill(person.email);
  await page.getByLabel("รหัสผ่าน").fill(PASSWORD);
  await page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
  await page.waitForURL(/onboarding/);
  await onboard(page);
  await page.goto("/settings#delete");
  const card = page.locator("#delete");
  await card.getByLabel("รหัสผ่านปัจจุบัน").fill("wrong-pass-999");
  await card.getByLabel(/พิมพ์/).fill("ลบบัญชี");
  await card.getByRole("button", { name: "ลบบัญชีถาวร" }).click();
  await expect(card.getByText("รหัสผ่านไม่ถูกต้อง")).toBeVisible();
  await card.getByLabel("รหัสผ่านปัจจุบัน").fill(PASSWORD);
  await card.getByLabel(/พิมพ์/).fill("ลบ");
  await card.getByRole("button", { name: "ลบบัญชีถาวร" }).click();
  await expect(card.getByText(/ให้ตรงเพื่อยืนยัน/)).toBeVisible();
  await card.getByLabel("รหัสผ่านปัจจุบัน").fill(PASSWORD);
  await card.getByLabel(/พิมพ์/).fill("ลบบัญชี");
  await card.getByRole("button", { name: "ลบบัญชีถาวร" }).click();
  await page.waitForURL(/account_deleted=1/);
  await expect(page.getByText("ลบบัญชีเรียบร้อยแล้ว")).toBeVisible();
  expect(await profileIdByName(request, person.name)).toBeUndefined();

  // The old credentials no longer work, and the name is free again
  await page.getByLabel("อีเมล").fill(person.email);
  await page.getByLabel("รหัสผ่าน").fill(PASSWORD);
  await page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
  await expect(page.getByText("อีเมลหรือรหัสผ่านไม่ถูกต้อง")).toBeVisible();
  await signUp(page, person.name, `again-${id}@example.test`);
});

test("admin login: students are refused, admins land on the admin page", async ({ page, request }) => {
  const student = { name: `ผู้ใช้ทั่วไป ${id.slice(-6)}`, email: `student-${id}@example.test` };
  const boss = { name: `ผู้ดูแล ${id.slice(-6)}`, email: `admin-${id}@example.test` };
  await signUp(page, student.name, student.email);
  await page.context().clearCookies();
  await signUp(page, boss.name, boss.email);
  await page.context().clearCookies();
  const { url, key } = localEnv();
  const adminId = await profileIdByName(request, boss.name);
  const ins = await request.post(`${url}/rest/v1/app_admins`, { headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, data: { user_id: adminId } });
  expect(ins.ok()).toBeTruthy();

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.getByLabel("อีเมลผู้ดูแล").fill(student.email);
  await page.getByLabel("รหัสผ่าน").fill(PASSWORD);
  await page.getByRole("button", { name: "เข้าสู่ระบบผู้ดูแล" }).click();
  await expect(page.getByText(/ไม่มีสิทธิ์ผู้ดูแลระบบ/)).toBeVisible();
  // refused sign-in leaves no session behind
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/admin/login");
  await page.getByLabel("อีเมลผู้ดูแล").fill(boss.email);
  await page.getByLabel("รหัสผ่าน").fill(PASSWORD);
  await page.getByRole("button", { name: "เข้าสู่ระบบผู้ดูแล" }).click();
  await page.waitForURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "ผู้ดูแลระบบ" })).toBeVisible();
  // admins skip student onboarding, and other pages still render
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.locator("main")).toBeVisible();
});
