"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/core";
import { autoStepAction } from "./actions";

type Line = { text: string; tone: "info" | "error" | "done" };

/** Runs automatic mode one step at a time while this page is open, and shows what happened. */
export function AutoRunner() {
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const stop = useRef(false);
  const router = useRouter();

  async function run() {
    stop.current = false;
    setRunning(true);
    setLines([]);
    let idle = 0;
    try {
      while (!stop.current) {
        const r = await autoStepAction();
        setLines((l) => [{ text: r.message, tone: (r.state === "error" ? "error" : r.state === "working" ? "info" : "done") as Line["tone"] }, ...l].slice(0, 12));
        router.refresh();
        if (r.state !== "working") break;
        idle = r.progressed ? 0 : idle + 1;
        if (idle >= 3) {
          setLines((l) => [{ text: "หยุดไว้ก่อน: AI ออกข้อสอบที่ผ่านการตรวจไม่ได้ 3 รอบติดกัน ลองดูขอบเขตเนื้อหาของทักษะนั้น", tone: "error" as const }, ...l]);
          break;
        }
      }
    } catch {
      setLines((l) => [{ text: "การเชื่อมต่อขาด กดเริ่มอีกครั้งเพื่อทำต่อจากเดิม", tone: "error" as const }, ...l]);
    }
    setRunning(false);
  }

  return (
    <div className="stack-sm">
      <div className="row">
        {running
          ? <Button variant="outline" onClick={() => { stop.current = true; }}>หยุดหลังจบงานนี้</Button>
          : <Button onClick={run}>ให้ AI เริ่มทำงาน</Button>}
        {running && <span className="sc-body-sm sc-muted" role="status">AI กำลังทำงาน รอบละประมาณ 1 นาที เปิดหน้านี้ค้างไว้</span>}
      </div>
      {!!lines.length && (
        <ul className="sc-body-sm" style={{ margin: 0, paddingLeft: 18 }} aria-live="polite">
          {lines.map((l, i) => <li key={i} style={{ color: l.tone === "error" ? "var(--color-error, #b42318)" : l.tone === "done" ? "var(--color-success, #157f3c)" : undefined }}>{l.text}</li>)}
        </ul>
      )}
    </div>
  );
}
