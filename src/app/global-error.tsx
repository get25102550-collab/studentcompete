"use client";
import { useEffect } from "react";
import Link from "next/link";

// Last-resort boundary for errors thrown in the root layout or shell (outside
// the per-route error boundaries). Renders its own <html>, as Next requires.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <html lang="th">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f6f8f9", margin: 0 }}>
        <main style={{ maxWidth: 520, margin: "80px auto", padding: 24, background: "#fff", borderRadius: 12, border: "1px solid #dde3e6" }}>
          <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>เกิดข้อผิดพลาด</h1>
          <p style={{ color: "#4b5a61", margin: "0 0 16px" }}>หน้านี้โหลดไม่สำเร็จ ลองโหลดใหม่อีกครั้ง หากยังไม่ได้ ให้แจ้งผู้ดูแลระบบพร้อมข้อความด้านล่าง</p>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, background: "#f1f4f5", padding: 12, borderRadius: 8, margin: "0 0 16px" }}>
            {error.message || "Unknown error"}{error.digest ? `\nรหัสอ้างอิง: ${error.digest}` : ""}
          </pre>
          <button type="button" onClick={() => retry()} style={{ padding: "8px 16px", borderRadius: 8, border: 0, background: "#FFEE00", color: "#16303F", cursor: "pointer" }}>ลองอีกครั้ง</button>{" "}
          <Link href="/" style={{ marginLeft: 8 }}>กลับหน้าแรก</Link>
        </main>
      </body>
    </html>
  );
}
