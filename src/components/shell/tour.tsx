"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CircleHelp, X } from "lucide-react";
import { Ico } from "@/components/ui/core";
import { TOUR_OPEN_GROUP } from "./tour-events";

/**
 * Guided onboarding tour: the page dims, one feature at a time is lit up with a
 * spotlight, and a speech-bubble explains it. It starts by itself once for a new
 * user; skipping or finishing remembers that (on the account, and in this
 * browser), and the help button in the top bar starts it again at any time.
 */

type Step = {
  title: string;
  body: string;
  /** Selectors tried in order; the first one that is visible on screen is lit. None = centred welcome card. */
  targets?: string[];
  /** Sidebar group to open first, so its page link is visible. */
  group?: string;
  /** On a phone the menu lives in the ☰ drawer: open it for this step. */
  drawer?: boolean;
};

const STEPS: Step[] = [
  {
    title: "ยินดีต้อนรับสู่ StudentCompete",
    body: "มาดูฟีเจอร์หลักกันสั้น ๆ ใช้เวลาไม่ถึง 1 นาที กด “ถัดไป” เพื่อเริ่ม หรือกด “ข้าม” ถ้ายังไม่สนใจ แล้วกลับมาดูใหม่ได้ทุกเมื่อจากปุ่ม ? ด้านบน",
  },
  {
    title: "ค้นหาการแข่งขัน",
    body: "รวมการแข่งขันสำหรับนักเรียนและนักศึกษา ค้นหาตามความสนใจ แล้วดูรายละเอียด คุณสมบัติผู้สมัคร และวันปิดรับสมัครได้ในที่เดียว",
    targets: ['[data-tour="nav:/competitions"]', '[data-tour="group:explore"]'], group: "explore", drawer: true,
  },
  {
    title: "การแข่งขันที่เหมาะกับคุณ",
    body: "ระบบเทียบทักษะของคุณกับสิ่งที่แต่ละรายการต้องการ แล้วจัดเป็น “พร้อมท้าทาย” “ควรเตรียมตัวเพิ่มเติม” หรือ “เป้าหมายในอนาคต” พร้อมบอกเหตุผลทุกข้อ",
    targets: ['[data-tour="nav:/competitions/matches"]', '[data-tour="group:explore"]'], group: "explore", drawer: true,
  },
  {
    title: "ค่ายวิชาการ",
    body: "รวมค่ายวิชาการสำหรับนักเรียนและนักศึกษา ดูวันจัดค่าย ค่าใช้จ่าย คุณสมบัติผู้สมัคร และวันปิดรับสมัคร แล้วกดบันทึกค่ายที่สนใจไว้ดูทีหลังได้",
    targets: ['[data-tour="nav:/camps"]', '[data-tour="group:explore"]'], group: "explore", drawer: true,
  },
  {
    title: "แบบประเมินทักษะ (สอบวัดระดับ)",
    body: "ทำแบบทดสอบเพื่อวัดระดับทักษะของคุณ ผลที่ได้ใช้แนะนำการแข่งขันและเส้นทางการเรียนรู้ ยิ่งประเมินหลายทักษะ คำแนะนำยิ่งแม่นยำ",
    targets: ['[data-tour="nav:/assessments"]', '[data-tour="group:development"]'], group: "development", drawer: true,
  },
  {
    title: "ทักษะที่ควรพัฒนา",
    body: "รายงานทักษะแสดงระดับของคุณทุกด้าน และบอกว่าทักษะไหนยังไม่ถึงระดับที่การแข่งขันต้องการ จากนั้นสร้างเส้นทางการเรียนรู้เพื่อพัฒนาทีละขั้นได้ทันที",
    targets: ['[data-tour="nav:/skills"]', '[data-tour="group:development"]'], group: "development", drawer: true,
  },
  {
    title: "อัปโหลดไฟล์พอร์ตโฟลิโอ",
    body: "มีพอร์ตโฟลิโออยู่แล้ว? อัปโหลดไฟล์ แล้ว AI จะช่วยแยกเป็นโครงงาน การแข่งขัน ใบประกาศ และหลักฐานทักษะให้ คุณตรวจและแก้ไขได้ก่อนบันทึก",
    targets: ['[data-tour="nav:/portfolio/import"]', '[data-tour="group:portfolio"]'], group: "portfolio", drawer: true,
  },
  {
    title: "ทีมและพื้นที่ทำงาน",
    body: "หาทีมหรือเพื่อนร่วมทีมที่มีทักษะเสริมกัน สร้างทีมของคุณเอง และทำงานร่วมกันในพื้นที่ทำงานส่วนตัวของทีม",
    targets: ['[data-tour="nav:/teams"]', '[data-tour="group:teams"]'], group: "teams", drawer: true,
  },
  {
    title: "ดูคำแนะนำอีกครั้งได้ทุกเมื่อ",
    body: "กดปุ่มนี้เมื่อไหร่ก็ได้เพื่อเริ่มทัวร์ใหม่ ขอให้สนุกกับการแข่งขันนะ!",
    targets: ['[data-tour="help"]'],
  },
];

const PAD = 6; // space between the lit element and the spotlight edge
const GAP = 14; // space between the spotlight and the bubble (room for its tail)
const MARGIN = 12; // keep the bubble this far from the viewport edge

type Rect = { top: number; left: number; width: number; height: number };
type Side = "right" | "left" | "bottom" | "top" | "center";

function visible(el: Element) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}
function findTarget(step: Step, primaryOnly: boolean): HTMLElement | null {
  for (const sel of (step.targets ?? []).slice(0, primaryOnly ? 1 : undefined)) {
    const el = Array.from(document.querySelectorAll<HTMLElement>(sel)).find(visible);
    if (el) return el;
  }
  return null;
}
const isPhone = () => window.matchMedia("(max-width: 767px)").matches;
const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);

/** Where the bubble goes: beside the lit element if it fits, otherwise below or above it. */
function place(t: Rect | null, bw: number, bh: number) {
  const vw = window.innerWidth, vh = window.innerHeight;
  if (!t) return { side: "center" as Side, top: Math.max(MARGIN, (vh - bh) / 2), left: Math.max(MARGIN, (vw - bw) / 2), tail: 0 };
  const s = { top: t.top - PAD, left: t.left - PAD, right: t.left + t.width + PAD, bottom: t.top + t.height + PAD };
  const cx = t.left + t.width / 2, cy = t.top + t.height / 2;
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  let side: Side;
  if (vw - s.right - GAP >= bw + MARGIN) side = "right";
  else if (vh - s.bottom - GAP >= bh + MARGIN) side = "bottom";
  else if (s.top - GAP >= bh + MARGIN) side = "top";
  else if (s.left - GAP >= bw + MARGIN) side = "left";
  else side = "bottom";
  let top: number, left: number, tail: number;
  if (side === "right" || side === "left") {
    left = side === "right" ? s.right + GAP : s.left - GAP - bw;
    top = clamp(cy - bh / 2, MARGIN, vh - bh - MARGIN);
    tail = clamp(cy - top, 18, bh - 18);
  } else {
    top = side === "bottom" ? s.bottom + GAP : s.top - GAP - bh;
    top = clamp(top, MARGIN, vh - bh - MARGIN);
    left = clamp(cx - bw / 2, MARGIN, vw - bw - MARGIN);
    tail = clamp(cx - left, 18, bw - 18);
  }
  return { side, top, left, tail };
}

const doneKey = (uid: string) => `sc-tour-done:${uid}`;

export function useTour({ userId, seen, markSeen, setDrawer }: {
  userId: string; seen: boolean; markSeen: () => Promise<void>; setDrawer: (open: boolean) => void;
}) {
  const [step, setStep] = useState<number | null>(null);
  const start = useCallback(() => setStep(0), []);
  const end = useCallback(() => {
    setStep(null);
    setDrawer(false);
    try { localStorage.setItem(doneKey(userId), "1"); } catch {}
    if (!seen) markSeen().catch(() => {});
  }, [userId, seen, markSeen, setDrawer]);

  // New users: start once, shortly after the page settles.
  useEffect(() => {
    if (seen) return;
    try { if (localStorage.getItem(doneKey(userId))) return; } catch {}
    const t = setTimeout(() => setStep((s) => s ?? 0), 700);
    return () => clearTimeout(t);
  }, [seen, userId]);

  return { step, setStep, start, end };
}

export function TourButton({ onClick, className = "" }: { onClick: () => void; className?: string }) {
  return (
    <button type="button" data-tour="help" className={`sc-btn sc-btn--ghost sc-tour-help ${className}`} onClick={onClick}
      aria-label="แนะนำการใช้งาน" title="แนะนำการใช้งาน">
      <Ico icon={CircleHelp} size={20} /><span className="sc-tour-help__label">แนะนำการใช้งาน</span>
    </button>
  );
}

export function Tour({ step, setStep, end, setDrawer }: {
  step: number | null; setStep: (n: number) => void; end: () => void; setDrawer: (open: boolean) => void;
}) {
  const [rect, setRect] = useState<Rect | null>(null);
  const [size, setSize] = useState({ w: 340, h: 220 });
  const [readyStep, setReadyStep] = useState<number | null>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const open = step !== null;
  const s = open ? STEPS[step] : null;
  const last = open && step === STEPS.length - 1;
  const ready = open && readyStep === step;

  // Prepare the step: open the menu group (and on a phone the ☰ drawer), then find and follow the element.
  useEffect(() => {
    if (!s || step === null) return;
    let raf = 0, tries = 0, scrolled = false, cur: Rect | null = null;
    const tick = () => {
      // For the first frames insist on the page link itself (opening the group / drawer can take a moment),
      // then accept the group button, e.g. on a tablet where the menu shows icons only.
      const el = findTarget(s, tries < 20);
      if (!el && s.group) window.dispatchEvent(new CustomEvent(TOUR_OPEN_GROUP, { detail: s.group }));
      if (el) {
        if (!scrolled) { el.scrollIntoView({ block: "nearest", inline: "nearest" }); scrolled = true; }
        const r = el.getBoundingClientRect();
        const next = { top: r.top, left: r.left, width: r.width, height: r.height };
        if (!sameRect(cur, next)) { cur = next; setRect(next); }
        setReadyStep(step);
      } else if (!s.targets || ++tries > 60) { // nothing to point at (welcome card, or a hidden menu): centred card
        setRect(null); setReadyStep(step); return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(() => {
      if (s.group) window.dispatchEvent(new CustomEvent(TOUR_OPEN_GROUP, { detail: s.group }));
      if (isPhone()) setDrawer(!!s.drawer);
      // Give the drawer / group a frame to render before looking for the element.
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [s, step, setDrawer]);

  useLayoutEffect(() => {
    if (!open || !bubble.current) return;
    const b = bubble.current;
    const w = b.offsetWidth, h = b.offsetHeight;
    if (w !== size.w || h !== size.h) setSize({ w, h });
  }, [open, step, rect, readyStep, size.w, size.h]);

  useEffect(() => { if (ready) nextBtn.current?.focus({ preventScroll: true }); }, [ready, step]);

  // Keyboard: Esc skips, arrows move between steps.
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); end(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); if (last) end(); else setStep(step + 1); }
      else if (e.key === "ArrowLeft" && step > 0) { e.preventDefault(); setStep(step - 1); }
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, step, last, end, setStep]);

  // Re-place on rotate / resize.
  const [, force] = useState(0);
  useEffect(() => {
    if (!open) return;
    const r = () => force((n) => n + 1);
    window.addEventListener("resize", r);
    return () => window.removeEventListener("resize", r);
  }, [open]);

  if (!open || !s) return null;
  const pos = place(rect, size.w, size.h);
  const spot = rect ? { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 } : null;

  return (
    <div className="sc-tour">
      {/* Catches clicks so the page underneath can't be used mid-tour. */}
      <div className="sc-tour__shield" aria-hidden="true" />
      {spot
        ? <div className="sc-tour__spot" style={spot} aria-hidden="true" />
        : <div className="sc-tour__dim" aria-hidden="true" />}
      <div ref={bubble} role="dialog" aria-modal="true" aria-labelledby="sc-tour-title" aria-describedby="sc-tour-body"
        className={`sc-tour__bubble sc-tour__bubble--${pos.side}`} data-ready={ready || undefined}
        style={{ top: pos.top, left: pos.left, ["--tail" as string]: `${pos.tail}px` }}>
        <button type="button" className="sc-tour__close" onClick={end} aria-label="ปิดคำแนะนำ"><Ico icon={X} size={16} /></button>
        <p className="sc-tour__count">{`ขั้นที่ ${step + 1} จาก ${STEPS.length}`}</p>
        <h2 id="sc-tour-title" className="sc-tour__title">{s.title}</h2>
        <p id="sc-tour-body" className="sc-tour__body">{s.body}</p>
        <div className="sc-tour__dots" aria-hidden="true">
          {STEPS.map((_, i) => <span key={i} data-on={i === step || undefined} />)}
        </div>
        <div className="sc-tour__foot">
          {last ? <span /> : <button type="button" className="sc-btn sc-btn--ghost sc-btn--sm" onClick={end}>ข้าม</button>}
          <div className="sc-tour__nav">
            {step > 0 && <button type="button" className="sc-btn sc-btn--outline sc-btn--sm" onClick={() => setStep(step - 1)}>ย้อนกลับ</button>}
            <button ref={nextBtn} type="button" className="sc-btn sc-btn--primary sc-btn--sm" onClick={() => (last ? end() : setStep(step + 1))}>
              {last ? "เสร็จสิ้น" : step === 0 ? "เริ่มเลย" : "ถัดไป"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
