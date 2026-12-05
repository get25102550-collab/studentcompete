import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signPublic, signPublicAvatar } from "@/lib/data/portfolio";
import { PublicPortfolioView } from "@/components/portfolio/public-view";
import { ExtraTranslations } from "@/components/i18n/translator";
import { rewritePairsForLocale } from "@/lib/thai-rewrite/english";

type Params = { params: Promise<{ handle: string }> };
const valid = (h: string) => /^[a-z0-9][a-z0-9-]{2,30}$/.test(h);

async function load(handle: string) {
  if (!valid(handle)) return null;
  const supabase = await createClient();
  const { data: p } = await supabase.from("public_portfolios").select("*").eq("public_handle", handle).maybeSingle();
  if (!p?.id) return null;
  return { supabase, p };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { handle } = await params;
  const r = await load(handle);
  // Student portfolios are shared by link; keep them out of search engines.
  return { title: r ? `${r.p.full_name} · พอร์ตโฟลิโอ` : "ไม่พบพอร์ตโฟลิโอ", robots: { index: false, follow: false } };
}

export default async function PublicPortfolio({ params }: Params) {
  const { handle } = await params;
  const r = await load(handle);
  if (!r) notFound();
  const { supabase, p } = r;
  const uid = p.id!;
  // RLS returns only items marked public on a public portfolio.
  type Level = { skill_id: number | null; level: number | null; status: string | null; method: string | null };
  type Estimate = { skill_id: number | null; level: number | null; confidence: string | null };
  const [{ data: projects }, { data: entries }, { data: achievements }, { data: certs }, { data: evidence }, { data: skills }, { data: levels }, { data: estimates }, { data: rubrics }, avatarUrl] = await Promise.all([
    supabase.from("projects").select("id,title,description,role,url,image_path,started_on,ended_on").eq("user_id", uid).order("started_on", { ascending: false, nullsFirst: false }),
    supabase.from("competition_entries").select("id,competition_name,entered_on,team_name,result").eq("user_id", uid).order("entered_on", { ascending: false, nullsFirst: false }),
    supabase.from("achievements").select("id,title,issuer,awarded_on,description").eq("user_id", uid).order("awarded_on", { ascending: false, nullsFirst: false }),
    supabase.from("certificates").select("id,title,issuer,issued_on,credential_url,file_path").eq("user_id", uid).order("issued_on", { ascending: false, nullsFirst: false }),
    supabase.from("skill_evidence").select("id,skill_id,title,url,project_id").eq("user_id", uid),
    supabase.from("skills").select("id,name_th"),
    p.show_skills_public ? supabase.from("public_skill_levels").select("skill_id,level,status,method").eq("user_id", uid) : Promise.resolve({ data: [] as Level[] }),
    // Levels the AI estimated from portfolio evidence, for skills not assessed yet (level and confidence only).
    p.show_skills_public ? supabase.from("public_skill_estimates").select("skill_id,level,confidence").eq("user_id", uid) : Promise.resolve({ data: [] as Estimate[] }),
    // What each level means for each skill (current rubric can-do descriptors).
    supabase.from("rubric_versions").select("skill_id,descriptors").eq("is_current", true),
    signPublicAvatar(p.avatar_path),
  ]);
  const [fileUrls, reworded, badges] = await Promise.all([
    signPublic([...(projects ?? []).map((x) => x.image_path), ...(certs ?? []).map((x) => x.file_path)]),
    rewritePairsForLocale(),
    // Earned badges (migration 36); empty when the migration is not applied yet.
    (supabase.rpc as unknown as (fn: string, args: object) => PromiseLike<{ data: string[] | null }>)("portfolio_badges", { p_user: uid }).then((r) => r.data ?? [], () => [] as string[]),
  ]);
  return (
    <>
    <ExtraTranslations pairs={reworded} />
    <PublicPortfolioView p={p} projects={projects ?? []} entries={entries ?? []} achievements={achievements ?? []} certs={certs ?? []}
      evidence={evidence ?? []} badges={badges} levels={levels ?? []} estimates={estimates ?? []} avatarUrl={avatarUrl}
      canDo={Object.fromEntries((rubrics ?? []).map((r) => [r.skill_id, r.descriptors as Record<string, { can_do?: string }>]))} skillNames={Object.fromEntries((skills ?? []).map((s) => [s.id, s.name_th]))} urls={Object.fromEntries(fileUrls)} />
    </>
  );
}
