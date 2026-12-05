"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Ico } from "@/components/ui/core";
import { Check, CircleCheckBig, Copy, X } from "@/components/ui/icons";

/** Copies text to the clipboard and shows a short toast. */
export function CopyButton({ text, label, toast, variant = "primary" }: { text: string; label: string; toast: string; variant?: "primary" | "outline" | "secondary" }) {
  const [shown, setShown] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function copy() {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      // Older browsers / insecure contexts: fall back to a hidden textarea.
      try {
        const ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); ok = document.execCommand("copy"); ta.remove();
      } catch { ok = false; }
    }
    setDone(ok);
    setShown(ok ? toast : "คัดลอกไม่สำเร็จ กดค้างที่ข้อความแล้วเลือกคัดลอกแทน");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { setShown(null); setDone(false); }, 2600);
  }

  return (
    <>
      <Button variant={variant} icon={done ? Check : Copy} onClick={copy}>{label}</Button>
      {shown && (
        <div className="sc-toast ref-toast" role="status" aria-live="polite">
          <Ico icon={done ? CircleCheckBig : X} size={18} />
          <div className="sc-toast__body">{shown}</div>
          <button type="button" aria-label="ปิด" onClick={() => setShown(null)}><Ico icon={X} size={16} /></button>
        </div>
      )}
    </>
  );
}
