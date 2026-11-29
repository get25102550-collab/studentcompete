import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { PASSWORD, signUp, uniq } from "./helpers";

// AI calls are not made here: the AI output is inserted directly, and the test
// checks that nothing reaches students until an admin approves it.
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m![1], m![2].trim()]));
const H = { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "Content-Type": "application/json", Prefer: "return=representation" };
const rest = (p: string) => `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${p}`;

test("admin approves an AI import as a draft, then approves AI skill suggestions including a new skill", async ({ page, request }) => {
  const id = uniq();
  const boss = { name: `ผู้ดูแล AI ${id.slice(-6)}`, email: `ai-${id}@example.test` };
  await signUp(page, boss.name, boss.email);
  const [prof] = await (await request.get(rest(`profiles?select=id&full_name=eq.${encodeURIComponent(boss.name)}`), { headers: H })).json();
  await request.post(rest("app_admins"), { headers: H, data: { user_id: prof.id } });

  const title = `AI Youth Challenge ${id.slice(-6)}`;
  const newSkill = `Arduino Programming ${id.slice(-4)}`;
  const ins = await request.post(rest("competition_imports"), { headers: H, data: {
    source_url: `https://youth-ai.example.th/${id}`, source_kind: "url", status: "pending", model: "test", created_by: prof.id,
    data: { title, organizer: "ศูนย์ทดสอบ", category: "Data & AI", description: "สร้างโมเดลทำนาย PM2.5", deadline: "2027-01-15", starts_on: "2027-02-20",
      eligibility_levels: ["high_school"], min_year: 4, max_year: 6, eligibility_note: null, format: "team", team_size_min: 2, team_size_max: 3,
      location_type: "hybrid", location: "กรุงเทพฯ", official_url: `https://youth-ai.example.th/${id}`, poster_url: null },
    skill_suggestions: { skills: [{ skill_id: 101, required_level: 2, reason: "ใช้ Python สร้างโมเดล" }],
      newSkills: [{ new_domain_id: 3, new_name_th: `การเขียนโปรแกรม Arduino ${id.slice(-4)}`, new_name_en: newSkill, new_description_th: "ควบคุมไมโครคอนโทรลเลอร์", required_level: 2, reason: "ต้องควบคุมเซนเซอร์" }] },
  } });
  expect(ins.ok()).toBeTruthy();

  await page.goto("/admin/import");
  const row = page.locator("article", { hasText: title });
  await expect(row).toBeVisible();
  await expect(row.getByText(/ใหม่: การเขียนโปรแกรม Arduino/)).toBeVisible();
  // Not visible to students before approval
  const before = await (await request.get(rest(`competitions?select=id&title=eq.${encodeURIComponent(title)}`), { headers: H })).json();
  expect(before).toHaveLength(0);

  await row.getByRole("button", { name: "อนุมัติเป็นฉบับร่าง" }).click();
  await page.waitForURL(/\/admin\/competitions\/[0-9a-f-]{36}\?imported=1/);
  await expect(page.getByText("สร้างฉบับร่างจากข้อมูลที่ AI ดึงมาแล้ว")).toBeVisible();
  await expect(page.getByLabel("ชื่อการแข่งขัน")).toHaveValue(title);
  const [comp] = await (await request.get(rest(`competitions?select=id,is_published&title=eq.${encodeURIComponent(title)}`), { headers: H })).json();
  expect(comp.is_published).toBe(false);
  // No requirement until the admin approves a suggestion
  let reqs = await (await request.get(rest(`competition_requirements?select=skill_id,required_level&competition_id=eq.${comp.id}`), { headers: H })).json();
  expect(reqs).toHaveLength(0);

  const box = page.locator("#ai-skills");
  await expect(box.getByText(/^ทักษะใหม่ ·/)).toBeVisible();
  // Approve the new skill at a different level than suggested
  const newRow = box.locator("form", { hasText: newSkill });
  await newRow.locator('select[name="required_level"]').selectOption("3");
  await newRow.getByRole("button", { name: "อนุมัติ", exact: true }).click();
  await expect(box.locator("form", { hasText: newSkill })).toHaveCount(0);
  const skills = await (await request.get(rest(`skills?select=id,methods&name_en=eq.${encodeURIComponent(newSkill)}`), { headers: H })).json();
  expect(skills).toHaveLength(1);
  // Reject the other suggestion
  await box.locator("form", { hasText: "การเขียนโปรแกรม Python" }).getByRole("button", { name: "ไม่ใช้" }).click();
  await expect(box.getByText("ไม่มีคำแนะนำที่รออนุมัติ")).toBeVisible();
  reqs = await (await request.get(rest(`competition_requirements?select=skill_id,required_level&competition_id=eq.${comp.id}`), { headers: H })).json();
  expect(reqs).toEqual([{ skill_id: skills[0].id, required_level: 3 }]);
  await page.reload();
  await expect(page.locator(`select[name="req_${skills[0].id}"]`)).toHaveValue("3");
  // The new skill's page renders for students even without a test or rubric
  await page.goto(`/skills/${skills[0].id}`);
  await expect(page.getByRole("heading", { name: new RegExp(`Arduino ${id.slice(-4)}`) })).toBeVisible();
  expect(PASSWORD).toBeTruthy();
});
