import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { thDateTime } from "@/lib/format";
import { Badge, Card, LinkButton, StatCard, type Tone } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Grid, Page, PageHeader } from "@/components/ui/page";
import { AiButton } from "@/components/ai/ai-button";
import { listCompetitionsForCheck, loadVerifyState, needsCheck, type Approval } from "@/lib/competitions/verify";
import {
  VERIFY_VERSION, FIELD_LABEL, canFix, FIELD_STATUS_TEXT, SOURCE_TEXT, STATUS_TEXT, sortResults,
  type FieldStatus, type OverallStatus, type VerifyCompetition, type VerifyResult,
} from "@/lib/competitions/verify-fields";
import { fixWithAi, setVerifyApproval, verifyOne, verifyPending } from "./actions";
import { FixButton } from "./fix-button";
import { ApproveButton } from "./approve-button";

export const metadata: Metadata = { title: "ตรวจข้อมูลกับโปสเตอร์" };
export const dynamic = "force-dynamic";
// One click checks several competitions, each with up to a few AI reads.
export const maxDuration = 300;

const STATUS_TONE: Record<OverallStatus, Tone> = { ok: "success", mismatch: "error", missing: "warning", unverified: "neutral", error: "error" };
const FIELD_TONE: Record<FieldStatus, Tone> = { match: "success", mismatch: "error", missing: "warning", not_found: "neutral", filled: "info", fixed: "success" };
const nf = new Intl.NumberFormat("th-TH");

async function load(): Promise<{ comps: VerifyCompetition[]; results: Record<string, VerifyResult>; approvals: Record<string, Approval> } | null> {
  try {
    const db = createAdminClient();
    const [comps, state] = await Promise.all([listCompetitionsForCheck(db), loadVerifyState(db)]);
    return { comps, ...state };
  } catch (e) {
    console.error("[admin verify page]", (e as Error).message);
    return null;
  }
}

function hostOf(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url.slice(0, 40); }
}

function ResultCard({ r, stale, approval }: { r: VerifyResult; stale: boolean; approval?: Approval }) {
  const shown = r.fields.filter((f) => f.status !== "not_found");
  const notFound = r.fields.filter((f) => f.status === "not_found");
  const problem = !approval && (r.status === "mismatch" || r.status === "missing");
  const fixable = approval ? [] : r.fields.filter(canFix);
  return (
    <Card padding="compact" title={<Link href={`/admin/competitions/${r.id}`}>{r.title}</Link>}
      subtitle={`ตรวจเมื่อ ${thDateTime(r.checked_at)}${(r.version ?? 1) !== VERIFY_VERSION ? " · ผลจากเกณฑ์เก่า รอตรวจใหม่" : stale ? " · ข้อมูลถูกแก้ไขหลังตรวจ" : ""}`}
      action={<div className="inline-form">
        {approval && <Badge tone="success" size="sm">{`อนุมัติแล้ว ${thDateTime(approval.at)}`}</Badge>}
        <Badge tone={approval ? "neutral" : STATUS_TONE[r.status]} size="sm">{`AI: ${STATUS_TEXT[r.status]}`}</Badge></div>}>
      {r.error && <p className="sc-body-sm sc-muted" style={{ margin: "0 0 8px" }}>{r.error}</p>}
      {r.tracks_filled && ("error" in r.tracks_filled
        ? <p className="sc-body-sm" style={{ margin: "0 0 8px" }}>{`พบประเภทการแข่งขันหลายแบบในแหล่งข้อมูล แต่${r.tracks_filled.error}`}</p>
        : <p className="sc-body-sm" style={{ margin: "0 0 8px" }}>{`AI กรอกประเภทการแข่งขัน ${r.tracks_filled.count} ประเภทให้แล้ว จาก${SOURCE_TEXT[r.tracks_filled.source]} ตรวจหรือแก้ได้ในหน้าแก้ไขการแข่งขัน`}</p>)}
      {shown.length > 0 && (
        <details open={problem}>
          <summary className="sc-body-sm" style={{ cursor: "pointer" }}>{`ผลรายช่อง (${shown.length} ช่องที่พบในแหล่งข้อมูล)`}</summary>
          <div className="sc-table-wrap"><table className="sc-table">
            <thead><tr><th>ช่อง</th><th>ข้อมูลในระบบ</th><th>ที่พบในแหล่งข้อมูล</th><th>ผล</th><th>แหล่ง</th></tr></thead>
            <tbody>{shown.map((f) => (
              <tr key={f.key}>
                <td>{FIELD_LABEL[f.key]}</td>
                <td>{f.stored}</td>
                <td>{f.found}{f.note ? <div className="sc-body-sm sc-muted">{f.note}</div> : null}</td>
                <td><div className="stack-sm" style={{ gap: 6, alignItems: "flex-start" }}><Badge tone={FIELD_TONE[f.status]} size="sm">{FIELD_STATUS_TEXT[f.status]}</Badge>
                  {!approval && canFix(f) && <FixButton action={fixWithAi.bind(null, r.id, f.key)} variant="ghost">แก้ตามนี้</FixButton>}</div></td>
                <td className="sc-body-sm">{f.source ? (f.source_url ? <a href={f.source_url} target="_blank" rel="noreferrer">{SOURCE_TEXT[f.source]}</a> : SOURCE_TEXT[f.source]) : "–"}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </details>
      )}
      {notFound.length > 0 && <p className="sc-body-sm sc-muted" style={{ margin: "8px 0 0" }}>{`ไม่พบในโปสเตอร์และลิงก์: ${notFound.map((f) => FIELD_LABEL[f.key]).join(", ")}`}</p>}
      {r.sources.length > 0 && (
        <p className="sc-body-sm sc-muted" style={{ margin: "6px 0 0" }}>
          {"แหล่งที่อ่าน: "}{r.sources.map((s, i) => (
            <span key={i}>{i > 0 ? " → " : ""}<a href={s.url} target="_blank" rel="noreferrer">{s.kind === "poster" || s.kind === "gallery" ? SOURCE_TEXT[s.kind] : `${s.label} (${hostOf(s.url)})`}</a>
              {s.ok ? (s.fields_checked ? ` ✓ ${s.fields_checked} ช่อง` : "") : ` ✗ ${s.error ?? "อ่านไม่ได้"}`}</span>
          ))}
        </p>
      )}
      <div className="inline-form" style={{ marginTop: 8, alignItems: "flex-start" }}>
        {fixable.length > 0 && <FixButton action={fixWithAi.bind(null, r.id, "all")} variant="primary">{`แก้ทุกช่องตาม AI (${fixable.length})`}</FixButton>}
        <ApproveButton action={setVerifyApproval.bind(null, r.id, !approval)} approved={!!approval} />
        {!approval && <AiButton action={verifyOne.bind(null, r.id)} variant="ghost">ตรวจใหม่</AiButton>}
      </div>
      {approval && <p className="sc-body-sm sc-muted" style={{ margin: "6px 0 0" }}>AI จะไม่ตรวจรายการนี้ซ้ำ จนกว่าจะกดยกเลิกอนุมัติ</p>}
    </Card>
  );
}

export default async function VerifyPage() {
  await requireAdmin();
  const data = await load();
  if (!data) {
    return (
      <Page>
        <PageHeader title="ตรวจข้อมูลกับโปสเตอร์" />
        <Alert tone="error">โหลดข้อมูลไม่สำเร็จ เซิร์ฟเวอร์ต้องตั้งค่า SUPABASE_SECRET_KEY</Alert>
      </Page>
    );
  }
  const { comps, results, approvals } = data;
  const byId = new Map(comps.map((c) => [c.id, c]));
  // Approved items go to the bottom and no longer count as problems.
  const checked = Object.values(results).filter((r) => byId.has(r.id)).sort((a, b) => Number(!!approvals[a.id]) - Number(!!approvals[b.id]) || sortResults(a, b));
  const pending = comps.filter((c) => !approvals[c.id] && needsCheck(c, results[c.id]));
  const neverChecked = comps.filter((c) => !approvals[c.id] && !results[c.id]);
  const approvedCount = comps.filter((c) => approvals[c.id]).length;
  const count = (s: OverallStatus) => checked.filter((r) => !approvals[r.id] && r.status === s).length;

  return (
    <Page>
      <PageHeader title="ตรวจข้อมูลกับโปสเตอร์"
        description="AI อ่านโปสเตอร์ (และรูปเพิ่มเติม) ของแต่ละการแข่งขันก่อน แล้วเทียบกับข้อมูลที่บันทึกไว้ ช่องที่โปสเตอร์ไม่มีจะไปดูต่อที่เว็บไซต์ทางการ แล้วจึงดูลิงก์เพิ่มเติมตามลำดับ"
        actions={<LinkButton href="/admin" variant="outline">กลับหน้าผู้ดูแล</LinkButton>} />
      <Grid min={160} gap={12}>
        <StatCard label="ตรวจแล้ว" value={`${nf.format(checked.length)} / ${nf.format(comps.length)}`} />
        <StatCard label="ข้อมูลไม่ตรง" value={nf.format(count("mismatch"))} />
        <StatCard label="ขาดข้อมูลที่โปสเตอร์มี" value={nf.format(count("missing"))} />
        <StatCard label="ตรงกับแหล่งข้อมูล" value={nf.format(count("ok"))} />
        <StatCard label="อนุมัติแล้ว" value={nf.format(approvedCount)} />
        <StatCard label="ยืนยันไม่ได้ / ตรวจไม่สำเร็จ" value={nf.format(count("unverified") + count("error"))} />
      </Grid>
      <Card title="ตรวจรายการที่ยังไม่ได้ตรวจ" subtitle={`รอตรวจ ${nf.format(pending.length)} รายการ (ยังไม่เคยตรวจ ${nf.format(neverChecked.length)} · แก้ไขหลังตรวจหรือตรวจนานเกิน 30 วัน ${nf.format(pending.length - neverChecked.length)})`}>
        <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>ตรวจครั้งละ 5 รายการ ระบบจะตรวจรายการใหม่หรือที่ถูกแก้ไขให้เองทุกคืนช่วง 00:00–03:00 น. ถ้างานไหนยังไม่มีประเภทการแข่งขัน แต่โปสเตอร์หรือลิงก์แบ่งไว้หลายประเภท AI จะกรอกให้เอง ผลเป็นคำแนะนำจาก AI ควรเปิดโปสเตอร์ดูอีกครั้งก่อนแก้ข้อมูล รายการที่กดอนุมัติแล้ว AI จะไม่ตรวจซ้ำ</p>
        {pending.length > 0 && <AiButton action={verifyPending} variant="primary">{`ตรวจตอนนี้ (${Math.min(5, pending.length)} จาก ${pending.length} รายการ)`}</AiButton>}
      </Card>
      {!checked.length ? <EmptyState title="ยังไม่มีผลการตรวจ" description="กดปุ่มตรวจตอนนี้ หรือรอระบบตรวจอัตโนมัติ" /> : checked.map((r) => {
        const c = byId.get(r.id)!;
        return <ResultCard key={r.id} r={r} stale={needsCheck(c, r, 0)} approval={approvals[r.id]} />;
      })}
    </Page>
  );
}
