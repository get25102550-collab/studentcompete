import type { Metadata } from "next";
import { ExternalLink, Sparkles, TrendingUp, Users } from "@/components/ui/icons";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfigured } from "@/lib/ai/gemini";
import { Badge, Card, LinkButton, StatCard } from "@/components/ui/core";
import { Alert, ProgressBar } from "@/components/ui/feedback";
import { Grid, Page, PageHeader } from "@/components/ui/page";
import { POSTER_WIDTHS_PER_IMAGE, VERCEL_HOBBY_TRANSFORMS, isOptimizablePoster } from "@/lib/poster-image";

export const metadata: Metadata = { title: "การใช้งานระบบ" };
export const dynamic = "force-dynamic";

/**
 * Plan limits are documented constants, not live values: neither Supabase nor
 * Gemini exposes the remaining quota to the app. Gemini's free tier changes
 * often, so its numbers can be overridden with env vars.
 */
const SUPABASE_FREE = { dbBytes: 500 * 1024 ** 2, storageBytes: 1024 ** 3, mau: 50_000 };
const GEMINI_FREE = {
  rpd: Number(process.env.GEMINI_FREE_RPD || 1000),
  rpm: Number(process.env.GEMINI_FREE_RPM || 15),
};
const AI_PER_USER_HOUR = Number(process.env.AI_RATE_LIMIT_PER_HOUR || 30);

type Day = { day: string; n: number; failed?: number };
type Explore = { today: number; d7: number; d30: number; d30_signed_in: number; all_time: number; by_day: { day: string; n: number; signed_in: number }[] };
type Stats = {
  generated_at: string;
  db_bytes: number;
  tables: { name: string; bytes: number; rows_estimate: number }[];
  storage: { bucket: string; files: number; bytes: number }[];
  users: { total: number; confirmed: number; new_7d: number; new_30d: number; active_1d: number; active_7d: number; active_30d: number };
  onboarded: number;
  signups_by_day: Day[];
  ai_by_day: Day[];
  ai_quota_day: { since: string; calls: number; failed: number; peak_per_minute: number };
  ai_by_feature_7d: { feature: string; n: number; failed: number }[];
  ai_max_per_user_24h: number;
  explore?: Explore;
};
type Engagement = {
  tracking_since: string | null;
  active: { today: number; d7: number; d30: number };
  returned: { eligible: number; n: number };
  d7: { eligible: number; n: number };
  cohorts: { week: string; size: number; returned: number; d7_eligible: number; d7: number }[];
  by_day: { day: string; n: number; new: number }[];
};

const FEATURE_TH: Record<string, string> = {
  camp_import: "นำเข้าค่ายจากลิงก์",
  competition_import: "นำเข้าการแข่งขันจากลิงก์",
  competition_search: "ค้นหาการแข่งขัน (Google)",
  competition_search_parse: "แยกผลค้นหาการแข่งขัน",
  competition_skills: "วิเคราะห์ทักษะการแข่งขัน",
  level_estimate: "ประเมินระดับทักษะ",
  portfolio_import: "นำเข้าไฟล์พอร์ตโฟลิโอ",
  question_calibration: "ปรับเทียบข้อสอบ",
  question_generate: "สร้างข้อสอบ",
  question_review: "ตรวจข้อสอบ",
  question_scope: "กำหนดขอบเขตข้อสอบ",
  workspace_tasks: "แตกงานในทีม",
  translate_content: "แปลข้อสอบเป็นภาษาอังกฤษ",
};

const nf = new Intl.NumberFormat("th-TH");
const num = (n: number) => nf.format(n);
function bytes(n: number) {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB"];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}
const pct = (v: number, max: number) => (max > 0 ? Math.round((v / max) * 100) : 0);
const tone = (v: number, max: number) => (v / max >= 0.8 ? "warning" : "green") as "warning" | "green";
const dayLabel = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "short" });

async function countRows(db: ReturnType<typeof createAdminClient>, table: string, filter?: [string, unknown]) {
  // Table names come from the fixed list below, never from user input.
  let q = db.from(table as "competitions").select("*", { count: "exact", head: true });
  if (filter) q = q.eq(filter[0] as "id", filter[1] as string);
  const { count, error } = await q;
  return error ? null : count ?? 0;
}

/** Distinct posters that cards and detail pages resize through Vercel image optimization. */
async function optimizedPosterCount(db: ReturnType<typeof createAdminClient>) {
  const [comps, camps] = await Promise.all([
    db.from("competitions").select("poster_url").not("poster_url", "is", null),
    db.from("camps").select("poster_url").not("poster_url", "is", null),
  ]);
  if (comps.error || camps.error) return null;
  const urls = new Set([...(comps.data ?? []), ...(camps.data ?? [])].map((r) => r.poster_url).filter(isOptimizablePoster));
  return urls.size;
}

/** Daily bars, server-rendered. Failed calls are stacked on top in a muted tone. */
function DayBars({ data, label, unit, partLabel = "ล้มเหลว", partColor = "var(--color-warning)" }: { data: Day[]; label: string; unit: string; partLabel?: string; partColor?: string }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  const total = data.reduce((s, d) => s + d.n, 0);
  return (
    <figure style={{ margin: 0 }} aria-label={`${label} รวม ${num(total)} ${unit}`}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 96 }}>
        {data.map((d) => {
          const failed = d.failed ?? 0;
          return (
            <div key={d.day} title={`${dayLabel(d.day)}: ${num(d.n)} ${unit}${failed ? ` (${partLabel} ${num(failed)})` : ""}`}
              style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
              {failed > 0 && <div style={{ height: `${(failed / max) * 100}%`, background: partColor, borderRadius: "2px 2px 0 0" }} />}
              <div style={{ height: `${((d.n - failed) / max) * 100}%`, minHeight: d.n ? 2 : 1, background: d.n ? "var(--color-primary-brand)" : "var(--color-border)", borderRadius: failed ? 0 : "2px 2px 0 0" }} />
            </div>
          );
        })}
      </div>
      <figcaption className="sc-body-sm sc-muted" style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
        <span>{data[0] && dayLabel(data[0].day)}</span>
        <span>สูงสุด {num(max)} {unit}/วัน</span>
        <span>{data.at(-1) && dayLabel(data.at(-1)!.day)}</span>
      </figcaption>
    </figure>
  );
}

function LimitNote({ children }: { children: React.ReactNode }) {
  return <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>{children}</p>;
}

const rate = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 100)}%` : "–");

/** Active users and 7-day retention, from public.user_activity_days (migration 038). */
function EngagementSection({ data }: { data: Engagement | null }) {
  if (!data) return <Alert tone="info" title="ยังไม่ได้เริ่มนับผู้ใช้ที่กลับมาใช้งาน">รันไฟล์ 20261206000038_user_activity.sql ใน Supabase SQL Editor แล้วระบบจะเริ่มนับ Active Users และ Retention ตั้งแต่ตอนนั้น</Alert>;
  const since = data.tracking_since ? new Date(data.tracking_since + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : null;
  return (
    <Card title="Active Users และ Retention" subtitle={since ? `นับการเข้าใช้จริงตั้งแต่ ${since} · หนึ่งคนนับวันละครั้ง (เวลาไทย)` : "เริ่มนับแล้ว รอผู้ใช้คนแรกเข้าระบบ"}>
      <Grid min={180} gap={12}>
        <StatCard label="Active วันนี้" value={num(data.active.today)} icon={Users} caption={`7 วัน ${num(data.active.d7)} · 30 วัน ${num(data.active.d30)} คน`} />
        <StatCard label="สมัครแล้วกลับมาใช้" value={rate(data.returned.n, data.returned.eligible)} icon={TrendingUp}
          caption={`${num(data.returned.n)} จาก ${num(data.returned.eligible)} คน กลับมาอีกอย่างน้อย 1 วันหลังวันสมัคร`} />
        <StatCard label="Retention 7 วัน" value={rate(data.d7.n, data.d7.eligible)}
          caption={`${num(data.d7.n)} จาก ${num(data.d7.eligible)} คน ยังกลับมาในวันที่ 7 หลังสมัครหรือหลังจากนั้น`} />
      </Grid>
      <DayBars data={data.by_day.map((d) => ({ day: d.day, n: d.n, failed: d.new }))} label="ผู้ใช้ที่เข้าใช้งาน" unit="คน"
        partLabel="สมัครวันนั้น" partColor="var(--color-secondary)" />
      {data.cohorts.length > 0 && (
        <div className="sc-table-wrap"><table className="sc-table">
          <thead><tr><th>สมัครสัปดาห์ของ</th><th style={{ textAlign: "right" }}>จำนวนสมัคร</th><th style={{ textAlign: "right" }}>กลับมาใช้</th><th style={{ textAlign: "right" }}>Retention 7 วัน</th></tr></thead>
          <tbody>{data.cohorts.map((c) => (
            <tr key={c.week}><td>{dayLabel(c.week)}</td><td style={{ textAlign: "right" }}>{num(c.size)}</td>
              <td style={{ textAlign: "right" }}>{`${num(c.returned)} (${rate(c.returned, c.size)})`}</td>
              <td style={{ textAlign: "right" }}>{c.d7_eligible ? `${num(c.d7)} (${rate(c.d7, c.d7_eligible)})` : "ยังไม่ครบ 7 วัน"}</td></tr>
          ))}</tbody>
        </table></div>
      )}
      <LimitNote>สีน้ำเงินในกราฟคือคนที่สมัครวันนั้น ส่วนสีเขียวคือคนที่กลับมาใช้ Retention 7 วันนับเฉพาะคนที่สมัครมาแล้วอย่างน้อย 7 วัน ผู้ใช้ที่สมัครก่อนเริ่มนับมีข้อมูลแค่วันสมัครและวันล็อกอินล่าสุด ตัวเลขของกลุ่มนี้จึงต่ำกว่าความจริง และจะแม่นขึ้นเรื่อย ๆ หลังจากนี้</LimitNote>
    </Card>
  );
}

export default async function AdminUsage() {
  await requireAdmin();

  let stats: Stats | null = null;
  let engagement: Engagement | null = null;
  let problem: "no_key" | "no_function" | null = null;
  let counts: Record<string, number | null> = {};
  try {
    const db = createAdminClient();
    const [rpc, eng, ...c] = await Promise.all([
      db.rpc("admin_usage_stats"),
      db.rpc("admin_engagement_stats"),
      countRows(db, "competitions"),
      countRows(db, "competitions", ["is_published", true]),
      countRows(db, "camps"),
      countRows(db, "camps", ["is_published", true]),
      countRows(db, "teams"),
      countRows(db, "projects"),
      countRows(db, "question_bank"),
      countRows(db, "practical_submissions", ["status", "submitted"]),
      countRows(db, "competition_imports", ["status", "pending"]),
      countRows(db, "option_entries", ["status", "pending"]),
      optimizedPosterCount(db),
    ]);
    if (rpc.error) { problem = "no_function"; console.error("[admin-usage]", rpc.error.message); } else stats = rpc.data as unknown as Stats;
    if (eng.error) console.error("[admin-usage] engagement", eng.error.message); else engagement = eng.data as unknown as Engagement;
    const keys = ["competitions", "competitionsPublished", "camps", "campsPublished", "teams", "projects", "questions", "reviewsPending", "importsPending", "entriesPending", "posters"];
    counts = Object.fromEntries(keys.map((k, i) => [k, c[i]]));
  } catch {
    problem = "no_key";
  }

  const storageBytes = stats?.storage.reduce((s, b) => s + Number(b.bytes), 0) ?? 0;
  const storageFiles = stats?.storage.reduce((s, b) => s + Number(b.files), 0) ?? 0;
  const show = (n: number | null | undefined) => (n == null ? "–" : num(n));

  return (
    <Page>
      <PageHeader title="การใช้งานระบบ" eyebrow="ผู้ดูแลระบบ"
        description="จำนวนผู้ใช้ การใช้ AI และพื้นที่ฐานข้อมูล เทียบกับขีดจำกัดของแพ็กเกจฟรี ตัวเลขการใช้งานเป็นค่าจริงจากฐานข้อมูล ส่วนขีดจำกัดเป็นค่าตามเอกสารของผู้ให้บริการ"
        meta={stats ? <span className="sc-body-sm sc-muted">อัปเดต {new Date(stats.generated_at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })} · รีเฟรชหน้าเพื่อดูค่าล่าสุด</span> : undefined}
        actions={<LinkButton href="/admin" variant="ghost">กลับ</LinkButton>} />

      {problem === "no_key" && <Alert tone="warning" title="ยังไม่ได้ตั้งค่า SUPABASE_SECRET_KEY">หน้านี้อ่านสถิติด้วยคีย์ฝั่งเซิร์ฟเวอร์ เพิ่ม SUPABASE_SECRET_KEY ใน Vercel แล้ว deploy ใหม่</Alert>}
      {problem === "no_function" && <Alert tone="warning" title="ยังไม่ได้รัน migration ของหน้านี้">รันไฟล์ 20261201000019_admin_usage_stats.sql ใน Supabase SQL Editor แล้วรีเฟรชหน้านี้ ระหว่างนี้แสดงเฉพาะจำนวนเนื้อหา</Alert>}

      {stats && (
        <>
          <Grid min={200}>
            <StatCard label="สมัครสำเร็จ (กรอกครบ)" value={num(stats.onboarded)} icon={Users} caption={`บัญชีทั้งหมด ${num(stats.users.total)} · ยังกรอกไม่ครบ ${num(Math.max(stats.users.total - stats.onboarded, 0))} · ยืนยันอีเมลแล้ว ${num(stats.users.confirmed)}`} />
            <StatCard label="สมัครใหม่ 7 วัน" value={num(stats.users.new_7d)} icon={TrendingUp} caption={`30 วัน ${num(stats.users.new_30d)} คน`} />
            <StatCard label="เข้าสู่ระบบ 24 ชม." value={num(stats.users.active_1d)} caption={`7 วัน ${num(stats.users.active_7d)} · 30 วัน ${num(stats.users.active_30d)}`} />
            <StatCard label="เรียก AI วันนี้" value={num(stats.ai_quota_day.calls)} icon={Sparkles} caption={`ล้มเหลว ${num(stats.ai_quota_day.failed)} · นับจากเที่ยงคืนเวลาแปซิฟิก`} />
          </Grid>

          <EngagementSection data={engagement} />

          <Card title="ผู้ใช้สมัครใหม่รายวัน" subtitle="30 วันล่าสุด (เวลาไทย)">
            <DayBars data={stats.signups_by_day} label="ผู้ใช้สมัครใหม่" unit="คน" />
          </Card>

          {stats.explore ? (
            <Card title="ผู้เข้าชมหน้า Explore" subtitle="นับคนไม่ซ้ำ (ทั้งที่ล็อกอินและไม่ล็อกอิน) · หนึ่งเบราว์เซอร์นับเป็นหนึ่งคน">
              <Grid min={160} gap={12}>
                <StatCard label="วันนี้" value={num(stats.explore.today)} />
                <StatCard label="7 วัน" value={num(stats.explore.d7)} />
                <StatCard label="30 วัน" value={num(stats.explore.d30)} caption={`ล็อกอินอยู่ ${num(stats.explore.d30_signed_in)} คน`} />
                <StatCard label="ทั้งหมดตั้งแต่เริ่มนับ" value={num(stats.explore.all_time)} />
              </Grid>
              <DayBars data={stats.explore.by_day.map((d) => ({ day: d.day, n: d.n, failed: d.signed_in }))} label="ผู้เข้าชม Explore" unit="คน"
                partLabel="ล็อกอินอยู่" partColor="var(--color-secondary)" />
              <LimitNote>สีน้ำเงินคือผู้ใช้ที่ล็อกอินอยู่ ไม่นับบอตของเสิร์ชเอนจิน คนที่เปิดจากหลายเครื่องหรือล้างข้อมูลเบราว์เซอร์จะนับซ้ำ</LimitNote>
            </Card>
          ) : (
            <Alert tone="info" title="ยังไม่ได้เริ่มนับผู้เข้าชมหน้า Explore">รันไฟล์ 20261202000020_explore_visits.sql ใน Supabase SQL Editor แล้วระบบจะเริ่มนับตั้งแต่ตอนนั้น</Alert>
          )}

          <Grid min={320}>
            <Card title="Supabase" subtitle="แพ็กเกจ Free · ขีดจำกัดตามเอกสาร"
              action={<a className="sc-btn sc-btn--sm sc-btn--ghost" href="https://supabase.com/dashboard/project/_/settings/billing/usage" target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden />ดูใน Supabase</a>}>
              <ProgressBar label="ขนาดฐานข้อมูล" value={stats.db_bytes} max={SUPABASE_FREE.dbBytes} tone={tone(stats.db_bytes, SUPABASE_FREE.dbBytes)}
                valueText={`${bytes(stats.db_bytes)} / 500 MB (${pct(stats.db_bytes, SUPABASE_FREE.dbBytes)}%)`} />
              <ProgressBar label={`ไฟล์ใน Storage (${num(storageFiles)} ไฟล์)`} value={storageBytes} max={SUPABASE_FREE.storageBytes} tone={tone(storageBytes, SUPABASE_FREE.storageBytes)}
                valueText={`${bytes(storageBytes)} / 1 GB (${pct(storageBytes, SUPABASE_FREE.storageBytes)}%)`} />
              <ProgressBar label="ผู้ใช้ที่เข้าระบบใน 30 วัน (ประมาณ MAU)" value={stats.users.active_30d} max={SUPABASE_FREE.mau} tone={tone(stats.users.active_30d, SUPABASE_FREE.mau)}
                valueText={`${num(stats.users.active_30d)} / ${num(SUPABASE_FREE.mau)}`} />
              <LimitNote>ค่าที่แอปวัดเองไม่ได้: ปริมาณรับส่งข้อมูล (egress 5 GB/เดือน) และจำนวนอีเมลที่ระบบส่ง ดูได้ในหน้า Usage ของ Supabase โปรเจกต์ฟรีจะถูกพักถ้าไม่มีการใช้งาน 7 วัน</LimitNote>
            </Card>

            <Card title="Gemini" subtitle={aiConfigured() ? "คีย์แพ็กเกจฟรี · ขีดจำกัดเป็นค่าประมาณ" : "ยังไม่ได้ตั้งค่า GEMINI_API_KEY"}
              action={<a className="sc-btn sc-btn--sm sc-btn--ghost" href="https://aistudio.google.com/usage" target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden />ดูใน AI Studio</a>}>
              <ProgressBar label="คำขอวันนี้ (RPD)" value={stats.ai_quota_day.calls} max={GEMINI_FREE.rpd} tone={tone(stats.ai_quota_day.calls, GEMINI_FREE.rpd)}
                valueText={`${num(stats.ai_quota_day.calls)} / ~${num(GEMINI_FREE.rpd)}`} />
              <ProgressBar label="สูงสุดต่อนาทีวันนี้ (RPM)" value={stats.ai_quota_day.peak_per_minute} max={GEMINI_FREE.rpm} tone={tone(stats.ai_quota_day.peak_per_minute, GEMINI_FREE.rpm)}
                valueText={`${num(stats.ai_quota_day.peak_per_minute)} / ~${num(GEMINI_FREE.rpm)}`} />
              <ProgressBar label="ผู้ใช้ที่ใช้มากที่สุดใน 24 ชม. เทียบลิมิตรายชั่วโมงของแอป" value={stats.ai_max_per_user_24h} max={AI_PER_USER_HOUR * 24} size="sm"
                valueText={`${num(stats.ai_max_per_user_24h)} ครั้ง · ลิมิต ${num(AI_PER_USER_HOUR)}/ชม./คน`} />
              <LimitNote>นับเฉพาะการเรียกที่แอปบันทึกไว้ ถ้าโมเดลแรกไม่ว่าง แอปจะลองโมเดลถัดไป จึงอาจใช้โควตาจริงมากกว่านี้ โควตาฟรีรีเซ็ตเที่ยงคืนเวลาแปซิฟิก (15:00 น. เวลาไทย) และ Google เปลี่ยนตัวเลขบ่อย ปรับได้ด้วย GEMINI_FREE_RPD และ GEMINI_FREE_RPM การค้นหาผ่าน Google ต้องเปิด billing</LimitNote>
            </Card>
          </Grid>

          <Grid min={320}>
            <Card title="การเรียก AI รายวัน" subtitle="14 วันล่าสุด · สีส้มคือครั้งที่ล้มเหลว">
              <DayBars data={stats.ai_by_day} label="การเรียก AI" unit="ครั้ง" />
            </Card>
            <Card title="AI แยกตามฟีเจอร์" subtitle="7 วันล่าสุด">
              {!stats.ai_by_feature_7d.length ? <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มีการใช้ AI ใน 7 วันนี้</p> : (
                <div className="sc-table-wrap"><table className="sc-table">
                  <thead><tr><th>ฟีเจอร์</th><th style={{ textAlign: "right" }}>ครั้ง</th><th style={{ textAlign: "right" }}>ล้มเหลว</th></tr></thead>
                  <tbody>{stats.ai_by_feature_7d.map((f) => (
                    <tr key={f.feature}><td>{FEATURE_TH[f.feature] ?? f.feature}</td><td style={{ textAlign: "right" }}>{num(f.n)}</td>
                      <td style={{ textAlign: "right" }}>{f.failed ? <Badge tone="warning" size="sm">{num(f.failed)}</Badge> : 0}</td></tr>
                  ))}</tbody>
                </table></div>
              )}
            </Card>
          </Grid>

          <Grid min={320}>
            <Card title="ตารางที่ใหญ่ที่สุด" subtitle="รวมดัชนี · จำนวนแถวเป็นค่าประมาณของ Postgres">
              <div className="sc-table-wrap"><table className="sc-table">
                <thead><tr><th>ตาราง</th><th style={{ textAlign: "right" }}>ขนาด</th><th style={{ textAlign: "right" }}>แถว</th></tr></thead>
                <tbody>{stats.tables.map((t) => (
                  <tr key={t.name}><td><code>{t.name}</code></td><td style={{ textAlign: "right" }}>{bytes(Number(t.bytes))}</td><td style={{ textAlign: "right" }}>{num(Number(t.rows_estimate))}</td></tr>
                ))}</tbody>
              </table></div>
            </Card>
            <Card title="Storage แยกตาม bucket">
              {!stats.storage.length ? <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มีไฟล์</p> : (
                <div className="sc-table-wrap"><table className="sc-table">
                  <thead><tr><th>Bucket</th><th style={{ textAlign: "right" }}>ไฟล์</th><th style={{ textAlign: "right" }}>ขนาด</th></tr></thead>
                  <tbody>{stats.storage.map((b) => (
                    <tr key={b.bucket}><td><code>{b.bucket}</code></td><td style={{ textAlign: "right" }}>{num(Number(b.files))}</td><td style={{ textAlign: "right" }}>{bytes(Number(b.bytes))}</td></tr>
                  ))}</tbody>
                </table></div>
              )}
            </Card>
          </Grid>
        </>
      )}

      {problem !== "no_key" && (
        <Card title="เนื้อหาและงานที่รออยู่">
          <Grid min={160} gap={12}>
            <StatCard label="การแข่งขัน" value={show(counts.competitions)} caption={`เผยแพร่ ${show(counts.competitionsPublished)}`} />
            <StatCard label="ค่ายวิชาการ" value={show(counts.camps)} caption={`เผยแพร่ ${show(counts.campsPublished)}`} />
            <StatCard label="ทีม" value={show(counts.teams)} />
            <StatCard label="ผลงานในพอร์ต" value={show(counts.projects)} />
            <StatCard label="ข้อสอบในคลัง" value={show(counts.questions)} />
            <StatCard label="งานรอตรวจ" value={show(counts.reviewsPending)} />
            <StatCard label="นำเข้า AI รออนุมัติ" value={show(counts.importsPending)} />
            <StatCard label="ตัวเลือกรออนุมัติ" value={show(counts.entriesPending)} />
          </Grid>
        </Card>
      )}

      {problem !== "no_key" && counts.posters != null && (() => {
        // Upper estimate: each poster at every width it can be requested at, once per month.
        const used = Math.min(counts.posters * POSTER_WIDTHS_PER_IMAGE, VERCEL_HOBBY_TRANSFORMS);
        const left = VERCEL_HOBBY_TRANSFORMS - used;
        return (
          <Card title="Vercel · ย่อรูปโปสเตอร์" subtitle="แพ็กเกจ Hobby · ย่อรูปได้ 5,000 ครั้งต่อเดือน · ตัวเลขเป็นค่าประมาณสูงสุด"
            action={<a className="sc-btn sc-btn--sm sc-btn--ghost" href="https://vercel.com/dashboard/usage" target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden />ดูค่าจริงใน Vercel</a>}>
            <Grid min={160} gap={12}>
              <StatCard label="ย่อรูปได้อีกประมาณ" value={`${num(left)} ครั้ง`} caption={`จาก ${num(VERCEL_HOBBY_TRANSFORMS)} ครั้งต่อเดือน`} />
              <StatCard label="โปสเตอร์ที่ย่อให้" value={`${num(counts.posters)} รูป`} caption={`สูงสุด ${num(POSTER_WIDTHS_PER_IMAGE)} ขนาดต่อรูป`} />
            </Grid>
            <ProgressBar label="ใช้ไปแล้วประมาณ" value={used} max={VERCEL_HOBBY_TRANSFORMS} tone={tone(used, VERCEL_HOBBY_TRANSFORMS)}
              valueText={`${num(used)} / ${num(VERCEL_HOBBY_TRANSFORMS)} (${pct(used, VERCEL_HOBBY_TRANSFORMS)}%)`} />
            <LimitNote>คิดจากจำนวนโปสเตอร์ที่เก็บใน Supabase Storage คูณจำนวนขนาดที่เว็บขอได้ รูปที่ย่อแล้วจะถูกเก็บไว้ 31 วันจึงไม่นับซ้ำ ค่าจริงมักน้อยกว่านี้ ถ้าโควตาหมด รูปที่ยังไม่เคยย่อจะแสดงไฟล์ต้นฉบับแทนโดยอัตโนมัติ (โหลดช้ากว่าแต่ไม่หาย) และโควตาจะรีเซ็ตเองในรอบเดือนถัดไป</LimitNote>
          </Card>
        );
      })()}

      <Card title="บริการอื่น" variant="muted">
        <LimitNote>Vercel (Hobby): ดูจำนวนคำขอ เวลาประมวลผลฟังก์ชัน และ cron ได้ในหน้า Usage ของ Vercel แอปมี cron 2 งาน (ค้นหาการแข่งขันทุกวัน 08:00 น. และปรับเทียบข้อสอบทุกวัน 02:00 น. เวลาไทย)</LimitNote>
        <div><a className="sc-btn sc-btn--sm sc-btn--outline" href="https://vercel.com/dashboard/usage" target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden />ดูใน Vercel</a></div>
      </Card>
    </Page>
  );
}
