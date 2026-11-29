import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { onboard, signUp, uniq } from "./helpers";

// AI calls are not made here: AI proposals are inserted directly, and the test
// checks the admin approval step, the duplicate re-check and what students see.
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m![1], m![2].trim()]));
const H = { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "Content-Type": "application/json", Prefer: "return=representation" };
const rest = (p: string) => `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${p}`;

test("AI-proposed list entries reach students only after admin approval, duplicates are refused", async ({ page, browser, request }) => {
  const id = uniq().slice(-6);
  await signUp(page, `ผู้ดูแลรายการ ${id}`, `cat-${id}@example.test`);
  const [prof] = await (await request.get(rest(`profiles?select=id&full_name=eq.${encodeURIComponent(`ผู้ดูแลรายการ ${id}`)}`), { headers: H })).json();
  await request.post(rest("app_admins"), { headers: H, data: { user_id: prof.id } });

  const career = `นักออกแบบเกม ${id}`;
  const category = `Esports ${id}`;
  const skill = `การพิมพ์สามมิติ ${id}`;
  // PostgREST bulk inserts need the same keys on every row.
  const row = (r: Record<string, unknown>) => ({ domain_id: null, description: null, similar_to: null, similarity: null, ...r });
  await request.delete(rest(`option_entries?value=eq.${encodeURIComponent("นักพัฒนา-ซอฟต์แวร์")}`), { headers: H });
  const ins = await request.post(rest("option_entries"), { headers: H, data: [
    { kind: "career", value: career, label_en: `Game designer ${id}`, reason: "นักเรียนพิมพ์เกมบ่อย", model: "test", created_by: prof.id },
    { kind: "comp_category", value: category, label_en: category, reason: "มีการแข่ง esports", model: "test", created_by: prof.id },
    { kind: "skill", value: skill, label_en: `3D Printing ${id}`, domain_id: 3, description: "ออกแบบและพิมพ์ชิ้นงาน", reason: "ใช้ในการแข่งหุ่นยนต์", model: "test", created_by: prof.id },
    // differs from the built-in "นักพัฒนาซอฟต์แวร์" only by a hyphen
    { kind: "career", value: "นักพัฒนา-ซอฟต์แวร์", label_en: "Software developer", reason: "ทดสอบรายการซ้ำ", similar_to: "นักพัฒนาซอฟต์แวร์", similarity: 0.97, model: "test", created_by: prof.id },
  ].map(row) });
  expect(ins.ok(), await ins.text()).toBeTruthy();

  await page.goto("/admin");
  await page.getByRole("link", { name: /รายการตัวเลือก/ }).click();
  await page.waitForURL(/\/admin\/catalog/);

  // Admin fixes the wording, then approves.
  const careerRow = page.locator("form.list-row", { has: page.locator(`input[value="${career}"]`) });
  await careerRow.getByLabel("ชื่อที่ใช้ในรายการ").fill(`${career} และอีสปอร์ต`);
  await careerRow.getByRole("button", { name: "อนุมัติ" }).click();
  const decided = page.locator("section", { has: page.getByRole("heading", { name: "ตัดสินล่าสุด" }) });
  await expect(decided.locator(".list-row", { hasText: `${career} และอีสปอร์ต` }).getByText("อนุมัติแล้ว")).toBeVisible();

  await page.locator("form.list-row", { has: page.locator(`input[value="${category}"]`) }).getByRole("button", { name: "ไม่ใช้" }).click();
  await expect(page.locator("form.list-row", { has: page.locator(`input[value="${category}"]`) })).toHaveCount(0);

  const skillRow = page.locator("form.list-row", { has: page.locator(`input[value="${skill}"]`) });
  await skillRow.getByRole("button", { name: "อนุมัติ" }).click();
  await expect(decided.locator(".list-row", { hasText: skill }).getByText("อนุมัติแล้ว")).toBeVisible();

  // Near-duplicate is flagged and an exact duplicate (after normalising) cannot be approved.
  const dupRow = page.locator("form.list-row", { has: page.locator('input[value="นักพัฒนา-ซอฟต์แวร์"]') });
  await expect(dupRow.getByText("คล้ายกับ “นักพัฒนาซอฟต์แวร์” (97%)")).toBeVisible();
  await dupRow.getByRole("button", { name: "อนุมัติ" }).click();
  await expect(dupRow.getByText("ซ้ำกับ “นักพัฒนาซอฟต์แวร์” ที่มีอยู่แล้ว จึงอนุมัติไม่ได้")).toBeVisible();

  const skills = await (await request.get(rest(`skills?select=id,methods&name_th=eq.${encodeURIComponent(skill)}`), { headers: H })).json();
  expect(skills).toHaveLength(1);
  expect(skills[0].methods).toEqual(["evidence"]);

  // A student sees the approved career, not the rejected category.
  const ctx = await browser.newContext();
  const student = await ctx.newPage();
  await signUp(student, `นักเรียนรายการ ${id}`, `cat-s-${id}@example.test`);
  await onboard(student);
  await student.goto("/profile");
  await expect(student.getByRole("button", { name: `${career} และอีสปอร์ต` })).toBeVisible();
  await expect(student.getByRole("button", { name: category })).toHaveCount(0);
  await student.goto("/competitions");
  await expect(student.getByRole("link", { name: category })).toHaveCount(0);
  await ctx.close();
});
