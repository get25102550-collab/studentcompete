import type { Metadata } from "next";
import Link from "next/link";
import { Check, Inbox, Send, X } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TEAM_TABS } from "@/lib/data/teams";
import { relative } from "@/lib/format";
import { Avatar, Badge, Card, LinkButton, LinkTabs } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { ActionForm, ConfirmSubmit, FormMessage, SubmitButton } from "@/components/ui/forms";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { cancelInvitation, respondInvitation, withdrawApplication } from "../actions";

export const metadata: Metadata = { title: "คำเชิญและคำขอเข้าทีม" };
const STATUS: Record<string, [string, "warning" | "success" | "neutral" | "error"]> = {
  pending: ["รอตอบ", "warning"], accepted: ["ตอบรับแล้ว", "success"], declined: ["ปฏิเสธ", "error"], withdrawn: ["ยกเลิกแล้ว", "neutral"],
};

export default async function Invitations() {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const [{ data: inv }, { data: apps }, { data: sent }, { data: owned }] = await Promise.all([
    supabase.from("team_invitations").select("id,team_id,message,status,created_at,inviter_id,teams(name),team_positions(title)").eq("invitee_id", user.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("team_applications").select("id,team_id,message,status,created_at,teams(name),team_positions(title)").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("team_invitations").select("id,team_id,status,created_at,invitee_id,teams!inner(name,owner_id)").eq("inviter_id", user.id).eq("status", "pending").order("created_at", { ascending: false }),
    supabase.from("teams").select("id,name").eq("owner_id", user.id),
  ]);
  const ownedIds = (owned ?? []).map((t) => t.id);
  const { data: incoming } = ownedIds.length
    ? await supabase.from("team_applications").select("id,team_id").in("team_id", ownedIds).eq("status", "pending")
    : { data: [] as { id: string; team_id: string }[] };
  const ppl = [...new Set([...(inv ?? []).map((i) => i.inviter_id), ...(sent ?? []).map((s) => s.invitee_id)])];
  const { data: cards } = ppl.length ? await supabase.from("profile_cards").select("id,full_name").in("id", ppl) : { data: [] as { id: string | null; full_name: string | null }[] };
  const nameOf = (id: string) => cards?.find((c) => c.id === id)?.full_name ?? "นักเรียน";
  const pendingInv = (inv ?? []).filter((i) => i.status === "pending");
  const pastInv = (inv ?? []).filter((i) => i.status !== "pending");

  return (
    <Page>
      <PageHeader title="คำเชิญและคำขอเข้าทีม" description="ตอบรับคำเชิญ ติดตามคำขอที่คุณส่ง และดูคำขอที่รอให้คุณพิจารณาในฐานะหัวหน้าทีม" />
      <LinkTabs tabs={TEAM_TABS} active="invitations" />
      <TwoCol>
        <div className="stack">
          <Card title="คำเชิญถึงคุณ" subtitle={pendingInv.length ? `รอตอบ ${pendingInv.length} รายการ` : undefined}>
            {pendingInv.length === 0 ? <EmptyState icon={Inbox} title="ไม่มีคำเชิญที่รอตอบ" description="เมื่อหัวหน้าทีมเชิญคุณ คำเชิญจะแสดงที่นี่" /> : (
              <div>
                {pendingInv.map((i) => (
                  <div key={i.id} className="list-row" style={{ alignItems: "flex-start" }}>
                    <div className="person-row" style={{ flex: "1 1 260px" }}>
                      <Avatar name={nameOf(i.inviter_id)} size={36} />
                      <div className="stack-sm" style={{ gap: 4 }}>
                        <span><strong>{nameOf(i.inviter_id)}</strong> เชิญคุณเข้าทีม <Link href={`/teams/${i.team_id}`}>{i.teams?.name}</Link>{i.team_positions?.title ? ` ตำแหน่ง ${i.team_positions.title}` : ""}</span>
                        {i.message && <p data-no-translate className="sc-body-sm sc-secondary" style={{ margin: 0, whiteSpace: "pre-wrap" }}>“{i.message}”</p>}
                        <span className="sc-body-sm sc-muted">{relative(i.created_at)}</span>
                      </div>
                    </div>
                    <div className="inline-form">
                      <ActionForm action={respondInvitation} className="inline-form">
                        <input type="hidden" name="invitation_id" value={i.id} /><input type="hidden" name="accept" value="1" />
                        <SubmitButton size="sm" icon={Check} pendingText="กำลังเข้าร่วม">ตอบรับ</SubmitButton>
                        <FormMessage />
                      </ActionForm>
                      <ActionForm action={respondInvitation} className="inline-form">
                        <input type="hidden" name="invitation_id" value={i.id} /><input type="hidden" name="accept" value="0" />
                        <SubmitButton size="sm" variant="outline" icon={X}>ปฏิเสธ</SubmitButton>
                      </ActionForm>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card title="คำขอเข้าทีมที่คุณส่ง">
            {!apps?.length ? <EmptyState icon={Send} title="ยังไม่ได้ส่งคำขอ" description="ค้นหาทีมที่กำลังรับสมาชิกแล้วส่งคำขอเข้าร่วม" primary={<LinkButton href="/teams" size="sm" variant="outline">ค้นหาทีม</LinkButton>} /> : (
              <div>
                {apps.map((a) => (
                  <div key={a.id} className="list-row">
                    <div className="stack-sm" style={{ gap: 2 }}>
                      <Link href={`/teams/${a.team_id}`}><strong>{a.teams?.name}</strong></Link>
                      <span className="sc-body-sm sc-muted">{a.team_positions?.title ? `ตำแหน่ง ${a.team_positions.title} · ` : ""}{relative(a.created_at)}</span>
                    </div>
                    <div className="inline-form">
                      <Badge tone={STATUS[a.status][1]} size="sm">{STATUS[a.status][0]}</Badge>
                      {a.status === "pending" && (
                        <form action={withdrawApplication}><input type="hidden" name="application_id" value={a.id} />
                          <ConfirmSubmit title="ยกเลิกคำขอนี้?" description="หัวหน้าทีมจะไม่เห็นคำขอนี้อีก คุณส่งใหม่ภายหลังได้">ยกเลิกคำขอ</ConfirmSubmit></form>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
        <div className="stack">
          <Card title="คำขอที่รอคุณพิจารณา" subtitle="ในทีมที่คุณเป็นหัวหน้า">
            {!owned?.length ? <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>คุณยังไม่ได้เป็นหัวหน้าทีมใด</p> : (
              <div>
                {owned.map((t) => {
                  const n = (incoming ?? []).filter((x) => x.team_id === t.id).length;
                  return (
                    <div key={t.id} className="list-row">
                      <span>{t.name}</span>
                      <LinkButton href={`/teams/${t.id}/manage#applications`} size="sm" variant={n ? "primary" : "outline"}>{n ? `พิจารณา ${n} คำขอ` : "จัดการ"}</LinkButton>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
          <Card title="คำเชิญที่คุณส่ง" subtitle="ที่ยังรอคำตอบ">
            {!sent?.length ? <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>ไม่มีคำเชิญที่รอคำตอบ</p> : (
              <div>
                {sent.map((s) => (
                  <div key={s.id} className="list-row">
                    <span className="sc-body-sm"><strong>{nameOf(s.invitee_id)}</strong> → {s.teams?.name}</span>
                    <form action={cancelInvitation}><input type="hidden" name="invitation_id" value={s.id} /><input type="hidden" name="team_id" value={s.team_id} />
                      <ConfirmSubmit title="ยกเลิกคำเชิญ?" confirmLabel="ยกเลิกคำเชิญ">ยกเลิก</ConfirmSubmit></form>
                  </div>
                ))}
              </div>
            )}
          </Card>
          {pastInv.length > 0 && (
            <Card title="ประวัติคำเชิญ" variant="muted">
              {pastInv.slice(0, 10).map((i) => (
                <div key={i.id} className="list-row"><span className="sc-body-sm">{i.teams?.name}</span><Badge tone={STATUS[i.status][1]} size="sm">{STATUS[i.status][0]}</Badge></div>
              ))}
            </Card>
          )}
        </div>
      </TwoCol>
    </Page>
  );
}
