import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { onboard, signUp, uniq } from "./helpers";

// No AI calls: approved questions are inserted directly (as an admin would have
// approved them), then a student takes the standardized Python Level 1 test.
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m![1], m![2].trim()]));
const H = { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "Content-Type": "application/json", Prefer: "return=representation" };
const rest = (p: string) => `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${p}`;
// Enough for either level-test shape (20 or 50 questions).
const DIST: Record<number, number> = { 1: 10, 2: 10, 3: 10, 4: 10, 5: 10 };

async function seedPythonBank(request: APIRequestContext, id: string) {
  const objs = await (await request.get(rest("learning_objectives?select=id,code&skill_id=eq.101&proficiency_level=eq.1&is_active=eq.true&order=code"), { headers: H })).json();
  let n = 0;
  for (const [d, count] of Object.entries(DIST)) {
    for (let i = 0; i < count; i++, n++) {
      const o = objs[n % objs.length];
      const [q] = await (await request.post(rest("question_bank"), { headers: H, data: { skill_id: 101, objective_id: o.id, proficiency_level: 1 } })).json();
      const prompt = `ข้อ ${n + 1}: หลังรัน x = ${n} แล้ว x มีค่าเท่าใด (${id})`;
      const [v] = await (await request.post(rest("question_versions"), { headers: H, data: {
        question_id: q.id, version: 1, prompt, choices: [{ id: "a", text: String(n) }, { id: "b", text: String(n + 1) }, { id: "c", text: `"${n}"` }, { id: "d", text: "None" }],
        correct_choice: "a", explanation: "การกำหนดค่า x = n ทำให้ตัวแปร x เก็บค่าจำนวนเต็ม n", difficulty: Number(d), status: "approved",
        validation: { stages: [] }, source: "human", content_hash: createHash("sha256").update(prompt).digest("hex").slice(0, 40),
      } })).json();
      await request.patch(rest(`question_bank?id=eq.${q.id}`), { headers: H, data: { current_version_id: v.id } });
    }
  }
}

test("student takes a standardized bank assessment; admin sees the bank and calibration center", async ({ page, request }) => {
  const id = uniq();
  await seedPythonBank(request, id);

  await signUp(page, `นักเรียนคลัง ${id.slice(-6)}`, `qb-${id}@example.test`);
  await onboard(page);
  await page.goto("/assessments");
  const card = page.locator("section.sc-card", { hasText: "การเขียนโปรแกรม Python" }).filter({ hasText: "สอบวัดระดับ 1" }).first();
  await card.getByRole("button", { name: "เริ่มสอบ" }).click();
  await page.waitForURL(/\/assessments\/bank\/[0-9a-f-]{36}$/);
  await page.screenshot({ path: "test-results/qb-take.png", fullPage: true });

  const total = Number((await page.getByText(/^ข้อ 1 จาก \d+$/).textContent())!.match(/\d+$/)![0]);
  for (let i = 1; i <= total; i++) {
    await expect(page.getByText(`ข้อ ${i} จาก ${total}`)).toBeVisible();
    if (i === total) { await page.getByRole("button", { name: "ข้าม" }).click(); break; }
    await page.locator('input[name="choice"][value="a"]').check();
    await page.getByRole("button", { name: /ส่งคำตอบ/ }).click();
    await page.waitForLoadState("networkidle");
  }
  await expect(page.getByText(`ผ่าน ${Math.round(((total - 1) / total) * 100)}%`)).toBeVisible();
  await expect(page.getByText("ทบทวนคำตอบ")).toBeVisible();
  await page.screenshot({ path: "test-results/qb-result.png", fullPage: true });
  await page.goto("/skills/101");
  await expect(page.getByText(/แบบประเมินมาตรฐานจากคลังข้อสอบ/).first()).toBeVisible();

  // Make this account an admin and look at the admin pages.
  const [prof] = await (await request.get(rest(`profiles?select=id&full_name=eq.${encodeURIComponent(`นักเรียนคลัง ${id.slice(-6)}`)}`), { headers: H })).json();
  await request.post(rest("app_admins"), { headers: H, data: { user_id: prof.id } });
  for (const [path, text] of [["/admin/questions", "สิ่งที่ต้องทำตอนนี้"], ["/admin/questions/bank", id], ["/admin/questions/generate", "ขอบเขตที่อนุมัติ"], ["/admin/questions/calibration", "วิเคราะห์ตอนนี้"], ["/admin/questions/framework", "ความครอบคลุมของจุดประสงค์"]] as const) {
    await page.goto(path);
    await expect(page.getByText(text).first()).toBeVisible();
    await page.screenshot({ path: `test-results/qb-admin-${path.split("/").pop()}.png`, fullPage: true });
  }
  // Automatic mode: without an AI key the first step stops with a clear message.
  await page.goto("/admin/questions");
  await expect(page.getByText("ให้ AI ทำให้")).toBeVisible();
  await page.getByRole("button", { name: "ให้ AI เริ่มทำงาน" }).click();
  await expect(page.getByRole("button", { name: "ให้ AI เริ่มทำงาน" })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("li").filter({ hasText: /AI/ }).first()).toBeVisible();
  await page.screenshot({ path: "test-results/qb-auto.png", fullPage: true });
  await page.goto("/admin/questions/calibration");
  await page.getByRole("button", { name: "วิเคราะห์ตอนนี้" }).click();
  await expect(page.getByText(/วิเคราะห์ \d+ ข้อ/)).toBeVisible();
  const [resp] = await (await request.get(rest(`question_responses?select=question_version_id&user_id=eq.${prof.id}&limit=1`), { headers: H })).json();
  await page.goto(`/admin/questions/q/${resp.question_version_id}`);
  await expect(page.getByText("ประวัติเวอร์ชัน")).toBeVisible();
  await expect(page.getByText("สถิติจากคำตอบจริง")).toBeVisible();
  await page.screenshot({ path: "test-results/qb-admin-question.png", fullPage: true });

  // English mode translates the new pages too.
  await page.goto("/admin/questions");
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.getByText("To do now")).toBeVisible();
  await expect(page.getByText("สิ่งที่ต้องทำตอนนี้")).toHaveCount(0);
  await page.goto("/admin/questions/calibration");
  await expect(page.getByRole("button", { name: "Analyze now" })).toBeVisible();
  await page.goto("/assessments");
  await expect(page.getByText("Level 1 test").first()).toBeVisible();
  await page.screenshot({ path: "test-results/qb-assessments-en.png", fullPage: true });
});
