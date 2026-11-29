import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { onboard, signUp, uniq } from "./helpers";

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m![1], m![2].trim()]));
const H = { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "Content-Type": "application/json", Prefer: "return=representation" };
const rest = (p: string) => `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${p}`;

test("visitors browse competitions without logging in; everything else stays behind login", async ({ page, request }) => {
  const id = uniq().slice(-6);
  const title = `Public Robotics Cup ${id}`;
  const hidden = `Draft Cup ${id}`;
  const base = { organizer: "สมาคมทดสอบ", category: "Robotics", description: "แข่งหุ่นยนต์", deadline: "2099-01-31", eligibility_levels: ["high_school"], format: "team", team_size_min: 2, team_size_max: 4, location_type: "onsite", location: "กรุงเทพฯ", is_sample: false };
  const ins = await request.post(rest("competitions"), { headers: H, data: [
    { ...base, title, official_url: `https://robotics.example.th/${id}`, is_published: true },
    { ...base, title: hidden, official_url: `https://draft.example.th/${id}`, is_published: false },
  ] });
  expect(ins.ok(), await ins.text()).toBeTruthy();
  const [comp] = await ins.json();
  await request.post(rest("competition_requirements"), { headers: H, data: { competition_id: comp.id, skill_id: 101, required_level: 2 } });

  // Landing → View competitions
  await page.goto("/");
  await page.locator(".lp-ctas").getByRole("link", { name: "ดูการแข่งขัน" }).click();
  await expect(page).toHaveURL(/\/explore$/);
  await page.getByLabel("คำค้นหา").fill(id);
  await page.getByRole("button", { name: "ค้นหา" }).click();
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByText(hidden)).toHaveCount(0);

  await page.getByRole("link", { name: title }).first().click();
  await expect(page).toHaveURL(new RegExp(`/explore/${comp.id}$`));
  await expect(page.getByRole("heading", { name: "ทักษะที่ควรมี" })).toBeVisible();
  await expect(page.getByText("ระดับ 2 · พื้นฐาน")).toBeVisible();
  await expect(page.getByRole("link", { name: "สมัครที่เว็บไซต์ทางการ" })).toHaveAttribute("href", `https://robotics.example.th/${id}`);

  // Old links to the logged-in pages lead visitors to the public view; the rest asks for login.
  await page.goto(`/competitions/${comp.id}`);
  await expect(page).toHaveURL(new RegExp(`/explore/${comp.id}$`));
  for (const path of ["/dashboard", "/competitions/matches", "/teams", "/skills", "/portfolio"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?next=/);
  }

  // Signed-in students get the full page instead.
  await signUp(page, `นักเรียนสำรวจ ${id}`, `explore-${id}@example.test`);
  await onboard(page);
  await page.goto(`/explore/${comp.id}`);
  await expect(page).toHaveURL(new RegExp(`/competitions/${comp.id}$`));
  await expect(page.getByRole("heading", { name: "ความพร้อมของคุณ" })).toBeVisible();
});
