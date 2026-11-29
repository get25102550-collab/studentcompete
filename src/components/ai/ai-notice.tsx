import { Sparkles } from "lucide-react";
import { Ico } from "@/components/ui/core";

export function AiBadge({ children = "AI ช่วยอธิบาย" }: { children?: React.ReactNode }) {
  return <span className="sc-badge sc-badge--info sc-badge--sm"><Ico icon={Sparkles} size={12} />{children}</span>;
}

export function AiDisclaimer() {
  return <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ข้อความนี้สร้างโดย AI จากข้อมูลในบัญชีของคุณเท่านั้น ใช้เป็นคำแนะนำ ไม่ใช่การตัดสินขั้นสุดท้าย</p>;
}
