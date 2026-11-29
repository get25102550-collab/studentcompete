import type { Metadata } from "next";
import Link from "next/link";
import { FolderKanban, Plus, Settings, Users } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TEAM_TABS } from "@/lib/data/teams";
import { Badge, Card, LinkButton, LinkTabs } from "@/components/ui/core";
import { Alert, EmptyState, ProgressBar } from "@/components/ui/feedback";
import { Grid, Page, PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "ทีมของฉัน" };

export default async function MyTeams({ searchParams }: { searchParams: Promise<{ deleted?: string; left?: string; error?: string }> }) {
  const sp = await searchParams;
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const { data: mem } = await supabase.from("team_members").select("role,team_id").eq("user_id", user.id);
  const ids = (mem ?? []).map((m) => m.team_id);
  const [{ data: teams }, { data: tasks }] = await Promise.all([
    ids.length ? supabase.from("teams").select("id,name,capacity,is_recruiting,competitions(title),team_members(user_id)").in("id", ids) : Promise.resolve({ data: [] as never[] }),
    ids.length ? supabase.from("team_tasks").select("team_id,status,assignee_id").in("team_id", ids) : Promise.resolve({ data: [] as never[] }),
  ]);
  const role = new Map((mem ?? []).map((m) => [m.team_id, m.role]));

  return (
    <Page>
      <PageHeader title="ทีมของฉัน" description="ทีมที่คุณเป็นสมาชิก เข้าพื้นที่ทำงานเพื่อจัดการงาน หมุดหมาย และไฟล์ร่วมกัน" actions={<LinkButton href="/teams/new" icon={Plus}>สร้างทีม</LinkButton>} />
      <LinkTabs tabs={TEAM_TABS} active="mine" />
      {sp.deleted && <Alert tone="success">ลบทีมแล้ว</Alert>}
      {sp.left && <Alert tone="success">ออกจากทีมแล้ว</Alert>}
      {sp.error && <Alert tone="error">คุณไม่มีสิทธิ์ดำเนินการนี้</Alert>}
      {!teams?.length ? (
        <Card><EmptyState icon={Users} title="คุณยังไม่มีทีม" description="สร้างทีมใหม่ หรือหาทีมที่กำลังรับสมาชิก"
          primary={<LinkButton href="/teams/new" size="sm" icon={Plus}>สร้างทีม</LinkButton>} secondary={<LinkButton href="/teams" size="sm" variant="outline">ค้นหาทีม</LinkButton>} /></Card>
      ) : (
        <Grid min={300}>
          {teams.map((t) => {
            const tt = (tasks ?? []).filter((x) => x.team_id === t.id);
            const done = tt.filter((x) => x.status === "done").length;
            const mine = tt.filter((x) => x.assignee_id === user.id && x.status !== "done").length;
            const owner = role.get(t.id) === "owner";
            return (
              <Card key={t.id} as="article" title={<Link href={`/teams/${t.id}`} style={{ color: "inherit" }}>{t.name}</Link>} subtitle={t.competitions?.title ?? "ยังไม่ได้เลือกการแข่งขัน"}
                action={<Badge tone={owner ? "navy" : "neutral"} size="sm">{owner ? "หัวหน้าทีม" : "สมาชิก"}</Badge>}
                footer={<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <LinkButton href={`/teams/${t.id}/workspace`} size="sm" icon={FolderKanban}>พื้นที่ทำงาน</LinkButton>
                  {owner && <LinkButton href={`/teams/${t.id}/manage`} size="sm" variant="outline" icon={Settings}>จัดการทีม</LinkButton>}
                </div>}>
                <div className="stack-sm">
                  <span className="sc-body-sm sc-secondary">สมาชิก {t.team_members.length}/{t.capacity} คน · {t.is_recruiting ? "กำลังรับสมาชิก" : "ปิดรับสมาชิก"}</span>
                  <ProgressBar value={done} max={Math.max(tt.length, 1)} label="ความคืบหน้างาน" valueText={tt.length ? `${done}/${tt.length} งาน` : "ยังไม่มีงาน"} size="sm" />
                  {mine > 0 && <span className="sc-body-sm">งานของคุณที่ยังไม่เสร็จ {mine} งาน</span>}
                </div>
              </Card>
            );
          })}
        </Grid>
      )}
    </Page>
  );
}
