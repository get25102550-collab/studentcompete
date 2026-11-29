/**
 * Account-isolation tests against a running Supabase stack (local: `npx supabase start`).
 * Uses two real accounts created through the Auth admin API and the public (anon) key
 * for everything the accounts do, so every check goes through RLS exactly like the app.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import type { Database } from "@/lib/database.types";

function env() {
  const out: Record<string, string> = { ...process.env } as Record<string, string>;
  try {
    for (const line of readFileSync(".env.local", "utf8").split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !out[m[1]]) out[m[1]] = m[2];
    }
  } catch { /* use process env only */ }
  return out;
}
const E = env();
const URL = E.NEXT_PUBLIC_SUPABASE_URL, ANON = E.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SECRET = E.SUPABASE_SECRET_KEY;
const run = !!(URL && ANON && SECRET);
type DB = SupabaseClient<Database>;
const admin = run ? createClient<Database>(URL, SECRET, { auth: { persistSession: false } }) : (null as unknown as DB);
const anon = () => createClient<Database>(URL, ANON, { auth: { persistSession: false } });
const stamp = Date.now();
const PASSWORD = "Test-pass-1234";
let A: DB, B: DB, aId = "", bId = "", teamId = "";

async function makeUser(tag: string) {
  const email = `rls-${tag}-${stamp}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: `Test ${tag}` } });
  if (error) throw error;
  const c = anon();
  const s = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (s.error) throw s.error;
  await c.from("profiles").update({ full_name: `Test ${tag}`, education_level: "university", academic_year: 2, institution: "Test U", onboarding_completed_at: new Date().toISOString(), onboarding_step: 3 }).eq("id", data.user.id);
  return { client: c, id: data.user.id };
}

describe.skipIf(!run)("RLS account isolation (two accounts)", () => {
  beforeAll(async () => {
    const a = await makeUser("a"); A = a.client; aId = a.id;
    const b = await makeUser("b"); B = b.client; bId = b.id;
  });
  afterAll(async () => {
    if (teamId) {
      const { data } = await admin.storage.from("workspace").list(teamId);
      if (data?.length) await admin.storage.from("workspace").remove(data.map((f) => `${teamId}/${f.name}`));
    }
    for (const id of [aId, bId]) if (id) await admin.auth.admin.deleteUser(id);
  });

  it("a user sees only their own profile row", async () => {
    const { data } = await A.from("profiles").select("id");
    expect(data?.map((r) => r.id)).toEqual([aId]);
    const { data: direct } = await A.from("profiles").select("*").eq("id", bId);
    expect(direct).toEqual([]);
  });

  it("a user cannot change another user's profile", async () => {
    const { data } = await A.from("profiles").update({ full_name: "hacked" }).eq("id", bId).select("id");
    expect(data ?? []).toEqual([]);
    const { data: b } = await admin.from("profiles").select("full_name").eq("id", bId).single();
    expect(b?.full_name).toBe("Test b");
  });

  it("private profiles are hidden from the teammate directory", async () => {
    const { data } = await A.from("profile_cards").select("id").eq("id", bId);
    expect(data).toEqual([]);
    await B.from("profiles").update({ is_discoverable: true }).eq("id", bId);
    const { data: after } = await A.from("profile_cards").select("id").eq("id", bId);
    expect(after?.length).toBe(1);
  });

  it("answer keys cannot be read by students", async () => {
    const { error } = await A.from("assessment_questions").select("id,correct_option").limit(1);
    expect(error).not.toBeNull();
    const { data } = await A.from("assessment_questions").select("id,prompt").limit(1);
    expect(data?.length).toBe(1);
  });

  it("students cannot write their own assessment results or attempts' scores", async () => {
    const { data: rubric } = await admin.from("rubric_versions").select("id").eq("skill_id", 101).eq("is_current", true).single();
    const { error } = await A.from("assessment_results").insert({ user_id: aId, skill_id: 101, rubric_version_id: rubric!.id, method: "test", status: "assessed", level: 4, rationale: "forged" });
    expect(error).not.toBeNull();
  });

  it("students cannot grant themselves admin or publish competitions", async () => {
    const { error } = await A.from("app_admins").insert({ user_id: aId });
    expect(error).not.toBeNull();
    const { error: e2 } = await A.from("competitions").insert({ title: "Fake comp", organizer: "x", category: "x", official_url: "https://x.test", is_published: true });
    expect(e2).not.toBeNull();
  });

  it("notifications are private", async () => {
    await admin.from("notifications").insert({ user_id: bId, kind: "test", title: "secret for b" });
    const { data } = await A.from("notifications").select("title").eq("user_id", bId);
    expect(data).toEqual([]);
  });

  it("portfolio items stay private until both the item and the portfolio are public", async () => {
    const { data: p } = await B.from("projects").insert({ user_id: bId, title: "B private project", is_public: true }).select("id").single();
    const pub = anon();
    expect((await pub.from("projects").select("id").eq("id", p!.id)).data).toEqual([]);
    expect((await A.from("projects").select("id").eq("id", p!.id)).data).toEqual([]);
    await B.from("profiles").update({ portfolio_public: true, public_handle: `b-${stamp}`.slice(0, 31) }).eq("id", bId);
    expect((await pub.from("projects").select("id").eq("id", p!.id)).data?.length).toBe(1);
    // A cannot create items on B's behalf
    const { error } = await A.from("projects").insert({ user_id: bId, title: "planted", is_public: true });
    expect(error).not.toBeNull();
  });

  it("team workspace is visible only to members; workflow runs through checked RPCs", async () => {
    const { data: t, error } = await A.from("teams").insert({ name: `RLS team ${stamp}`, owner_id: aId, capacity: 4, is_recruiting: true }).select("id").single();
    expect(error).toBeNull();
    teamId = t!.id;
    await A.from("team_tasks").insert({ team_id: teamId, title: "secret task", created_by: aId });
    await A.from("team_workspaces").update({ project_overview: "secret plan" }).eq("team_id", teamId);

    // B is not a member yet
    expect((await B.from("team_workspaces").select("*").eq("team_id", teamId)).data).toEqual([]);
    expect((await B.from("team_tasks").select("*").eq("team_id", teamId)).data).toEqual([]);
    expect((await B.from("team_tasks").insert({ team_id: teamId, title: "intrude", created_by: bId })).error).not.toBeNull();
    expect((await B.from("team_members").insert({ team_id: teamId, user_id: bId })).error).not.toBeNull();
    const { data: upd } = await B.from("teams").update({ name: "taken over" }).eq("id", teamId).select("id");
    expect(upd ?? []).toEqual([]);

    // B applies; B cannot accept their own application
    const { data: app } = await B.from("team_applications").insert({ team_id: teamId, user_id: bId, message: "hi" }).select("id").single();
    expect((await B.rpc("decide_application", { p_application: app!.id, p_accept: true })).error).not.toBeNull();
    // Owner accepts
    expect((await A.rpc("decide_application", { p_application: app!.id, p_accept: true })).error).toBeNull();
    expect((await B.from("team_workspaces").select("project_overview").eq("team_id", teamId)).data?.[0]?.project_overview).toBe("secret plan");
    // A notification was created for B
    const { data: n } = await B.from("notifications").select("kind").eq("user_id", bId);
    expect((n ?? []).length).toBeGreaterThan(0);
  });

  it("storage: team files are members-only and users cannot write into another user's folders", async () => {
    const body = new Blob(["hello team"], { type: "text/plain" });
    expect((await A.storage.from("workspace").upload(`${teamId}/note.txt`, body, { contentType: "text/plain" })).error).toBeNull();
    // B is now a member (previous test) and can read it
    expect((await B.storage.from("workspace").download(`${teamId}/note.txt`)).error).toBeNull();
    // a third party cannot
    const C = await makeUser("c");
    expect((await C.client.storage.from("workspace").download(`${teamId}/note.txt`)).data).toBeNull();
    expect((await C.client.storage.from("workspace").upload(`${teamId}/evil.txt`, body, { contentType: "text/plain" })).error).not.toBeNull();
    expect((await C.client.storage.from("avatars").upload(`${aId}/x.png`, new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" }), { contentType: "image/png" })).error).not.toBeNull();
    // bucket-level type restriction
    expect((await A.storage.from("avatars").upload(`${aId}/x.html`, new Blob(["<script>"], { type: "text/html" }), { contentType: "text/html" })).error).not.toBeNull();
    await admin.auth.admin.deleteUser(C.id);
  });

  it("anonymous visitors cannot read private data", async () => {
    const pub = anon();
    expect((await pub.from("profiles").select("id")).data ?? []).toEqual([]);
    expect((await pub.from("teams").select("id")).data ?? []).toEqual([]);
    expect((await pub.from("profile_cards").select("id")).error).not.toBeNull();
  });
});
