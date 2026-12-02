import { describe, expect, it } from "vitest";
import { checkPosterFile, posterExt } from "@/lib/posters";
import { toEnglish } from "@/lib/i18n/translate";

describe("poster upload", () => {
  it("accepts JPG, PNG and WebP up to 10 MB", () => {
    expect(checkPosterFile({ type: "image/jpeg", size: 3_000_000 })).toBeNull();
    expect(checkPosterFile({ type: "image/webp", size: 10 * 1024 * 1024 })).toBeNull();
    expect(checkPosterFile({ type: "image/gif", size: 1000 })).toMatch(/JPG/);
    expect(checkPosterFile({ type: "image/png", size: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/);
    expect(posterExt("image/png")).toBe("png");
    expect(posterExt("image/jpeg")).toBe("jpg");
  });

  it("has English for the new form text", () => {
    for (const th of ["โปสเตอร์", "เลือกรูปจากเครื่อง", "เปลี่ยนรูป", "เอารูปออก", "กำลังอัปโหลด", "อัปโหลดแล้ว กดบันทึกเพื่อใช้รูปนี้", "ไฟล์ต้องมีขนาดไม่เกิน 10 MB", "รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP"])
      expect(toEnglish(th), th).not.toBeNull();
  });
});
