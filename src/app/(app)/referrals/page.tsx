import type { Metadata } from "next";
import { Award, CircleCheckBig, Gift, Hourglass, Link2, Sparkles, UserPlus, Users } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { getMyReferralSummary, requestOrigin } from "@/lib/referral-server";
import { REFERRAL_BADGE_AT, REFERRAL_POINTS, referralUrl } from "@/lib/referral";
import { thDate } from "@/lib/format";
import { Badge, Card, Ico, LinkButton, StatCard } from "@/components/ui/core";
import { Alert, EmptyState, ProgressBar } from "@/components/ui/feedback";
import { Grid, Page, PageHeader, TwoCol } from "@/components/ui/page";
import { CopyButton } from "@/components/referral/copy-button";
import { ReferralBadge } from "@/components/referral/referral-badge";

export const metadata: Metadata = { title: "ชวนเพื่อน" };

export default async function ReferralCenter() {
  const { user, profile } = await requireOnboardedUser();
  const [summary, origin] = await Promise.all([getMyReferralSummary(user.id), requestOrigin()]);
  const code = profile.public_handle;
  const link = code ? referralUrl(origin, code) : null;
  const left = Math.max(0, REFERRAL_BADGE_AT - summary.successful);

  return (
    <Page>
      <PageHeader title="ชวนเพื่อน" description="ชวนเพื่อนมาเป็นส่วนหนึ่งของ StudentCompete ไปด้วยกัน เมื่อเพื่อนสมัครสมาชิกและยืนยันอีเมลสำเร็จ คุณจะได้รับ 50 Referral Points ต่อคน" />
      {!summary.ready && <Alert tone="warning" title="ระบบชวนเพื่อนยังไม่พร้อมใช้งาน">ผู้ดูแลระบบกำลังตั้งค่าฐานข้อมูล ลิงก์และรหัสแนะนำของคุณยังแชร์ได้ตามปกติ</Alert>}

      <Grid min={200}>
        <StatCard label="เพื่อนที่สมัครสำเร็จ" value={summary.successful} icon={Users} caption={summary.pending ? `รอยืนยันอีเมลอีก ${summary.pending} คน` : undefined} />
        <StatCard label="Referral Points" value={summary.points} icon={Gift} caption={`ได้ ${REFERRAL_POINTS} พอยต์ต่อเพื่อน 1 คน`} />
        <section className="sc-card" style={{ gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <span className="sc-stat__label">Referral Badge</span>
            <span className="sc-stat__icon"><Ico icon={Award} size={18} /></span>
          </div>
          {summary.hasBadge ? <ReferralBadge /> : <Badge tone="neutral" icon={Hourglass}>{`อีก ${left} คนจะได้รับ`}</Badge>}
          <ProgressBar value={Math.min(summary.successful, REFERRAL_BADGE_AT)} max={REFERRAL_BADGE_AT} size="sm"
            label="ความคืบหน้า" valueText={`${Math.min(summary.successful, REFERRAL_BADGE_AT)} / ${REFERRAL_BADGE_AT} คน`} />
        </section>
      </Grid>

      <TwoCol side={340}>
        <div className="stack" style={{ gap: 24, minWidth: 0 }}>
          <Card title={<span className="inline-form"><Ico icon={Link2} size={18} />ลิงก์ชวนเพื่อน</span>} subtitle="ส่งลิงก์นี้ให้เพื่อน เมื่อเพื่อนเปิดลิงก์ ระบบจะใส่รหัสแนะนำของคุณในหน้าสมัครให้อัตโนมัติ">
            {link && code ? (
              <div className="stack">
                <div className="ref-share">
                  <code className="ref-share__value" data-no-translate>{link}</code>
                  <CopyButton text={link} label="คัดลอกลิงก์" toast="คัดลอกลิงก์เรียบร้อยแล้ว!" />
                </div>
                <div className="stack-sm">
                  <span className="sc-overline">รหัสแนะนำของคุณ</span>
                  <div className="ref-share">
                    <code className="ref-share__value ref-share__code" data-no-translate>{code}</code>
                    <CopyButton text={code} label="คัดลอกรหัส" toast="คัดลอกรหัสแนะนำเรียบร้อยแล้ว!" variant="outline" />
                  </div>
                  <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>เพียงให้เพื่อนเปิดลิงก์ของคุณ หรือกรอกรหัสแนะนำในหน้าสมัครสมาชิก ระบบจะบันทึกการแนะนำให้อัตโนมัติ</p>
                </div>
              </div>
            ) : (
              <EmptyState icon={UserPlus} title="ยังไม่มีรหัสแนะนำ" description="รหัสแนะนำสร้างจากชื่อภาษาอังกฤษของคุณ กรอกชื่อ-นามสกุลภาษาอังกฤษในหน้าโปรไฟล์แล้วกลับมาที่หน้านี้"
                primary={<LinkButton href="/profile" size="sm">ไปที่โปรไฟล์</LinkButton>} />
            )}
          </Card>

          <Card title="ประวัติการชวนเพื่อน" subtitle="สถานะจะเปลี่ยนเป็น “สำเร็จ” เมื่อเพื่อนยืนยันอีเมลแล้ว">
            {summary.rows.length ? (
              <div>
                {summary.rows.map((r) => (
                  <div key={r.id} className="list-row">
                    <div className="stack-sm" style={{ gap: 2, minWidth: 0 }}>
                      <strong className="sc-body-sm" lang="th" data-no-translate>{r.name ?? "ผู้ใช้ StudentCompete"}</strong>
                      <span className="sc-body-sm sc-muted">{r.status === "successful" && r.qualified_at ? `ยืนยันอีเมลเมื่อ ${thDate(r.qualified_at)}` : `สมัครเมื่อ ${thDate(r.created_at)}`}</span>
                    </div>
                    {r.status === "successful"
                      ? <Badge tone="success" icon={CircleCheckBig}>สำเร็จ</Badge>
                      : <Badge tone="warning" icon={Hourglass}>รอยืนยันอีเมล</Badge>}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon={Users} title="ยังไม่มีเพื่อนที่สมัครผ่านคุณ" description="แชร์ลิงก์หรือรหัสแนะนำให้เพื่อน แล้วรายชื่อจะแสดงที่นี่" />
            )}
          </Card>
        </div>

        <div className="stack">
          <Card title={<span className="inline-form"><Ico icon={Gift} size={18} />รางวัล</span>}>
            <div className="stack-sm">
              <div className="ref-reward"><Ico icon={Gift} size={16} /><span><strong>50 Referral Points</strong> ต่อเพื่อน 1 คนที่สมัครและยืนยันอีเมลสำเร็จ</span></div>
              <div className="ref-reward"><Ico icon={Award} size={16} /><span><strong>Referral Badge</strong> เมื่อชวนเพื่อนสำเร็จครบ 3 คน</span></div>
            </div>
          </Card>
          <Card title={<span className="inline-form"><Ico icon={Sparkles} size={18} />สิทธิพิเศษอื่น ๆ กำลังจะมา!</span>} variant="muted">
            <p className="sc-body-sm" style={{ margin: 0 }}>การสนับสนุนของคุณช่วยให้ StudentCompete เติบโต เมื่อชุมชนของเราใหญ่ขึ้น เรามีแผนจะเพิ่มสิทธิพิเศษสำหรับผู้สนับสนุนรุ่นแรกและคนที่ชวนเพื่อนอย่างต่อเนื่อง คุณอาจได้ใช้ฟีเจอร์ใหม่ก่อนใคร ได้ลองเครื่องมือใหม่ก่อนเปิดให้ทุกคน และได้รับโอกาสพิเศษอื่น ๆ ในอนาคต</p>
            <p className="sc-body-sm" style={{ margin: 0 }}>ชวนเพื่อนต่อไปเรื่อย ๆ นะ การสนับสนุนของคุณวันนี้อาจเปิดโอกาสดี ๆ ให้คุณในวันข้างหน้า</p>
            <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>สิทธิพิเศษเหล่านี้อยู่ระหว่างวางแผน ยังไม่ใช่รางวัลที่รับประกัน</p>
          </Card>
        </div>
      </TwoCol>
    </Page>
  );
}
