import { expect, type Page } from "@playwright/test";

export const PASSWORD = "Journey-pass-123";
export const uniq = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/** A Latin-letter English name derived from the email, so each test user gets its own. */
export const englishName = (email: string) => `Test ${email.split("@")[0].replace(/[^a-z]/gi, "").slice(0, 20) || "user"}`;

/** The portfolio link name the system generated for the signed-in user (shown on /settings). */
export async function myHandle(page: Page) {
  await page.goto("/settings");
  return (await page.locator('[data-testid="public-handle"]').innerText()).trim();
}

export async function signUp(page: Page, name: string, email: string) {
  await page.goto("/signup");
  await page.getByLabel("ชื่อ-นามสกุล (ภาษาไทย)").fill(name);
  await page.getByLabel("ชื่อ-นามสกุล (ภาษาอังกฤษ)").fill(englishName(email));
  await page.getByLabel("อีเมล").fill(email);
  await page.getByLabel("รหัสผ่าน").fill(PASSWORD);
  await page.locator('input[name="accept"]').check();
  await page.getByRole("button", { name: "สร้างบัญชี" }).click();
  await page.waitForURL(/\/onboarding/);
}

export async function onboard(page: Page, level: "high_school" | "university" = "university") {
  await page.getByRole("radio", { name: level === "university" ? /นักศึกษามหาวิทยาลัย/ : /นักเรียนมัธยม/ }).click();
  await page.getByLabel("โรงเรียน / มหาวิทยาลัย").fill("มหาวิทยาลัยทดสอบ");
  await page.locator('select[name="academic_year"]').selectOption("2");
  await page.getByRole("button", { name: "ถัดไป" }).click();
  await page.waitForURL(/step=2/);
  await page.getByRole("button", { name: "วิทยาการข้อมูล" }).click();
  await page.getByRole("button", { name: "ถัดไป" }).click();
  await page.waitForURL(/step=3/);
  await page.getByRole("button", { name: "Data & AI" }).click();
  await page.getByRole("radio", { name: "แข่งเป็นทีม" }).click();
  await page.getByRole("radio", { name: /เคยแข่ง 1–3 ครั้ง/ }).click();
  await page.getByRole("button", { name: "เริ่มใช้งาน" }).click();
  await page.waitForURL(/\/dashboard/);
}

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("อีเมล").fill(email);
  await page.getByLabel("รหัสผ่าน").fill(PASSWORD);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await page.waitForURL(/\/dashboard|\/onboarding/);
}

export async function logout(page: Page) {
  await page.goto("/settings");
  await page.getByRole("button", { name: "ออกจากระบบ" }).last().click();
  await page.waitForURL((u) => !/settings/.test(u.pathname));
  await expect(page).not.toHaveURL(/settings/);
}
