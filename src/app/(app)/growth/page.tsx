import type { Metadata } from "next";
import { TrendingUp } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/data/skills";
import { toLevelState } from "@/lib/domain/levels";
import { thDate } from "@/lib/format";
import { Card, LinkButton, StatCard } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { SkillLevelBadge } from "@/components/ui/skill";
import { Grid, Page, PageHeader } from "@/components/ui/page";
import { GrowthChart } from "@/components/growth/growth-chart";

export const metadata: Metadata = { title: "ติดตามการเติบโต" };

export default async function GrowthPage() {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const { byId } = await getCatalog();
  const [{ data: results }, { count: evidence }, { count: steps }] = await Promise.all([
    supabase.from("assessment_results").select("id,skill_id,level,status,created_at,method").eq("user_id", user.id).order("created_at"),
    supabase.from("skill_evidence").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("learning_path_steps").select("id, learning_paths!inner(user_id)", { count: "exact", head: true }).eq("learning_paths.user_id", user.id).not("completed_at", "is", null),
  ]);
  const bySkill = new Map<number, typeof results>();
  (results ?? []).forEach((r) => bySkill.set(r.skill_id, [...(bySkill.get(r.skill_id) ?? []), r]));
  const improved = [...bySkill.values()].filter((rs) => rs!.length > 1 && (rs![rs!.length - 1].level ?? 0) > (rs![0].level ?? 0)).length;

  return (
    <Page>
      <PageHeader title="ติดตามการเติบโต" description="ประวัติผลการประเมินทุกครั้งถูกเก็บไว้ จึงเห็นพัฒนาการของแต่ละทักษะตามเวลา" />
      <Grid min={200}>
        <StatCard label="จำนวนครั้งที่ประเมิน" value={results?.length ?? 0} />
        <StatCard label="ทักษะที่ระดับสูงขึ้น" value={improved} deltaTone={improved ? "positive" : "neutral"} />
        <StatCard label="หลักฐานทักษะ" value={evidence ?? 0} />
        <StatCard label="ขั้นการเรียนรู้ที่ทำเสร็จ" value={steps ?? 0} />
      </Grid>
      {bySkill.size === 0 ? (
        <Card><EmptyState icon={TrendingUp} title="ยังไม่มีประวัติการประเมิน" description="ทำแบบประเมินครั้งแรกเพื่อเริ่มติดตามการเติบโต" primary={<LinkButton href="/assessments" size="sm">ทำแบบประเมิน</LinkButton>} /></Card>
      ) : (
        <Grid min={340}>
          {[...bySkill.entries()].map(([skillId, rs]) => (
            <Card key={skillId} title={byId.get(skillId)?.name_th} action={<SkillLevelBadge level={toLevelState(rs![rs!.length - 1])} size="sm" />}>
              <GrowthChart points={rs!.map((r) => ({ date: thDate(r.created_at, { day: "numeric", month: "short" }), level: r.level ?? 0 }))} />
              <span className="sc-body-sm sc-muted">ครั้งแรก {thDate(rs![0].created_at)} · ล่าสุด {thDate(rs![rs!.length - 1].created_at)}</span>
            </Card>
          ))}
        </Grid>
      )}
    </Page>
  );
}
