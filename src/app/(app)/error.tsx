"use client";
import { useEffect } from "react";
import { ErrorState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/core";

export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="sc-card" style={{ maxWidth: 560, margin: "48px auto" }}>
      <ErrorState title="โหลดหน้านี้ไม่สำเร็จ" description="เกิดข้อผิดพลาดชั่วคราว ข้อมูลของคุณไม่ได้หายไป ลองโหลดใหม่อีกครั้ง"
        action={<Button onClick={() => retry()} size="sm">ลองอีกครั้ง</Button>} />
      {error.digest && <p className="sc-body-sm sc-muted" style={{ textAlign: "center" }}>รหัสอ้างอิง: {error.digest}</p>}
    </div>
  );
}
