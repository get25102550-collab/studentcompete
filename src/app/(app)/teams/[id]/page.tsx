import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FolderKanban, LogOut, Settings, Sparkles, Trophy } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getMyLevelMap } from "@/lib/data/skills";
import { skillNameMap, toPerson } from "@/lib/data/teams";
import { matchTeam } from "@/lib/domain/matching";
import { levelName, numericLevel } from "@/lib/domain/levels";
import { relative } from "@/lib/format";
import { Avatar, Badge, Card, Ico, LinkButton } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { ActionForm, ConfirmSubmit, Field, FormMessage, Select, SubmitButton, Textarea } from "@/components/ui/forms";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { applyToTeam, leaveTeam } from "../actions";

export const metadata: Metadata = { title: "รายละเอียดทีม" };

export default async function TeamDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  const { data: t } = await supabase.from("teams")
    .select("id,name,description,requirements,capacity,is_recruiting,owner_id,created_at,competitions(id,title,category,deadline),team_members(user_id,role,position_title,joined_at),team_positions(id,title,skill_id,min_level,description,is_open)")
    .eq("id", id).maybeSingle();
  if (!t) notFound();
  const [levels, names, { data: myApp }, { data: cards }] = await Promise.all([
    getMyLevelMap(user.id), skillNameMap(),
    supabase.from("team_applications").select("id,status,created_at").eq("team_id", id).eq("user_id", user.id).eq("status", "pending").maybeSingle(),
    supabase.from("profile_cards").select("id,full_name,institution").in("id", t.team_members.map((m) => m.user_id)),
  ]);
  const me = t.team_members.find((m) => m.user_id === user.id);
  const isOwner = t.owner_id === user.id;
  const full = t.team_members.length >= t.capacity;
  const open = t.team_positions.filter((p) => p.is_open);
  const m = matchTeam(toPerson(profile, levels), { id: t.id, memberCount: t.team_members.length, capacity: t.capacity, competitionCategory: t.competitions?.category ?? null, positions: t.team_positions }, names);
  const card = (uid: string) => cards?.find((c) => c.id === uid);

  return (
    <Page>
      <PageHeader eyebrow="ทีม" title={t.name}
        description={t.competitions ? <>เตรียมแข่ง <Link href={`/competitions/${t.competitions.id}`}>{t.competitions.title}</Link></> : "ยังไม่ได้ระบุการแข่งขัน"}
        meta={<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Badge tone={t.is_recruiting && !full ? "success" : "neutral"} size="sm">{full ? "ทีมเต็มแล้ว" : t.is_recruiting ? "กำลังรับสมาชิก" : "ปิดรับสมาชิก"}</Badge><Badge size="sm">{t.team_members.length}/{t.capacity} คน</Badge></div>}
        actions={me ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <LinkButton href={`/teams/${id}/workspace`} icon={FolderKanban}>พื้นที่ทำงาน</LinkButton>
          {isOwner && <LinkButton href={`/teams/${id}/manage`} variant="outline" icon={Settings}>จัดการทีม</LinkButton>}
        </div> : undefined} />
      {sp.error && <Alert tone="error">{sp.error.slice(0, 200)}</Alert>}
      <TwoCol>
        <div className="stack">
          <Card title="เกี่ยวกับทีม">
            <p data-no-translate={t.description ? true : undefined} className="sc-body" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{t.description || "หัวหน้าทีมยังไม่ได้เขียนคำอธิบาย"}</p>
          </Card>
          {t.requirements && (
            <Card title="คุณสมบัติที่หัวหน้าทีมต้องการ" subtitle="อ่านก่อนส่งคำขอเข้าร่วม">
              <p data-no-translate className="sc-body" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{t.requirements}</p>
            </Card>
          )}
          <Card title="ตำแหน่งที่เปิดรับ" subtitle={open.length ? `${open.length} ตำแหน่ง` : undefined}>
            {open.length === 0 ? <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>ตอนนี้ไม่มีตำแหน่งเฉพาะที่เปิดรับ</p> : open.map((p) => {
              const mine = p.skill_id ? levels.get(p.skill_id) ?? "none" : null;
              const fits = p.skill_id != null && numericLevel(mine ?? "none") >= (p.min_level ?? 1);
              return (
                <div key={p.id} className="list-row" style={{ alignItems: "flex-start" }}>
                  <div className="stack-sm" style={{ gap: 4, flex: "1 1 240px" }}>
                    <strong>{p.title}</strong>
                    {p.skill_id && <span className="sc-body-sm sc-secondary">ต้องการ {names.get(p.skill_id)} ระดับ{levelName((p.min_level ?? 1) as 1)}ขึ้นไป · ของคุณ: {levelName(mine)}</span>}
                    {p.description && <span className="sc-body-sm sc-secondary">{p.description}</span>}
                  </div>
                  {p.skill_id && <Badge tone={fits ? "success" : "warning"} size="sm">{fits ? "ทักษะถึงเกณฑ์" : "ยังไม่ถึงเกณฑ์"}</Badge>}
                </div>
              );
            })}
          </Card>
          <Card title="สมาชิก">
            {t.team_members.map((mm) => {
              const c = card(mm.user_id);
              return (
                <div key={mm.user_id} className="list-row">
                  <div className="person-row" style={{ alignItems: "center" }}>
                    <Avatar name={c?.full_name ?? "สมาชิก"} size={32} />
                    <div><div>{c?.full_name ?? "สมาชิก (โปรไฟล์ส่วนตัว)"}</div><div className="sc-body-sm sc-muted">{mm.position_title ?? (mm.role === "owner" ? "หัวหน้าทีม" : "สมาชิก")}</div></div>
                  </div>
                  {mm.role === "owner" && <Badge tone="navy" size="sm">หัวหน้าทีม</Badge>}
                </div>
              );
            })}
          </Card>
        </div>
        <div className="stack">
          {!me && (
            <Card title="ความเหมาะสมกับคุณ">
              <ul className="stack-sm" style={{ margin: 0, paddingLeft: 0, listStyle: "none" }}>
                {m.reasons.map((r) => <li key={r} className="sc-body-sm" style={{ display: "flex", gap: 6 }}><Ico icon={Sparkles} size={14} /><span>{r}</span></li>)}
              </ul>
              <p className="sc-body-sm sc-muted" style={{ margin: "8px 0 0" }}>คำนวณจากระดับทักษะที่ประเมินแล้วและความสนใจของคุณ</p>
            </Card>
          )}
          {me ? (
            <Card title="คุณเป็นสมาชิกทีมนี้">
              <p className="sc-body-sm sc-secondary" style={{ marginTop: 0 }}>เข้าร่วมเมื่อ {relative(me.joined_at)}</p>
              {!isOwner && (
                <form action={leaveTeam}><input type="hidden" name="team_id" value={id} />
                  <ConfirmSubmit icon={LogOut} title="ออกจากทีมนี้?" description="งานที่มอบหมายให้คุณจะถูกปล่อยว่าง และคุณจะเข้าพื้นที่ทำงานของทีมไม่ได้อีก" confirmLabel="ออกจากทีม">ออกจากทีม</ConfirmSubmit></form>
              )}
              {isOwner && <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>หัวหน้าทีมออกจากทีมไม่ได้ หากต้องการปิดทีมให้ลบทีมในหน้าจัดการทีม</p>}
            </Card>
          ) : myApp ? (
            <Card title="ส่งคำขอแล้ว"><p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>ส่งเมื่อ {relative(myApp.created_at)} กำลังรอหัวหน้าทีมพิจารณา</p>
              <LinkButton href="/teams/invitations" size="sm" variant="outline" style={{ marginTop: 12 }}>ดูคำขอของฉัน</LinkButton></Card>
          ) : t.is_recruiting && !full ? (
            <Card title="ขอเข้าร่วมทีม">
              <ActionForm action={applyToTeam} className="stack">
                <input type="hidden" name="team_id" value={id} />
                {open.length > 0 && <Field label="ตำแหน่งที่สนใจ" name="position_id" optional><Select name="position_id" placeholder="ไม่ระบุ" options={open.map((p) => ({ value: p.id, label: p.title }))} defaultValue={m.fitPositionIds[0] ?? ""} /></Field>}
                <Field label="แนะนำตัว" name="message" optional hint="บอกทักษะ ประสบการณ์ และเหตุผลที่อยากเข้าทีม"><Textarea name="message" rows={4} maxLength={800} /></Field>
                <FormMessage />
                <div><SubmitButton pendingText="กำลังส่ง" icon={Trophy}>ส่งคำขอ</SubmitButton></div>
              </ActionForm>
            </Card>
          ) : (
            <Card variant="muted"><p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>{full ? "ทีมนี้มีสมาชิกครบแล้ว" : "ทีมนี้ปิดรับสมาชิกอยู่"}</p></Card>
          )}
        </div>
      </TwoCol>
    </Page>
  );
}
