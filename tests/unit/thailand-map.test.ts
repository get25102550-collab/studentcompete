import { describe, expect, it } from "vitest";
import data from "@/lib/catalog/institutions-th.json";
import { provinceOfInstitution } from "@/lib/catalog/institutions";
import { UNIVERSITY_PROVINCE } from "@/lib/catalog/university-provinces";
import { ALL_PROVINCES, REGIONS, provinceInText, regionOf } from "@/lib/geo/thailand";
import { PROVINCE_SHAPES } from "@/lib/geo/thailand-shapes";
import { toEnglish } from "@/lib/i18n/translate";

describe("Thailand map data", () => {
  it("has 77 provinces in six regions, each with a map shape", () => {
    expect(ALL_PROVINCES).toHaveLength(77);
    expect(REGIONS).toHaveLength(6);
    expect(new Set(ALL_PROVINCES)).toEqual(new Set((data as { provinces: string[] }).provinces));
    expect(new Set(PROVINCE_SHAPES.map((s) => s.name))).toEqual(new Set(ALL_PROVINCES));
  });

  it("places every listed university in a known province", () => {
    for (const [name] of (data as unknown as { universities: [string][] }).universities) expect(regionOf(UNIVERSITY_PROVINCE[name]), name).not.toBeNull();
  });

  it("finds the province of schools, universities and typed names", () => {
    expect(provinceOfInstitution("มหาวิทยาลัยเชียงใหม่")).toBe("เชียงใหม่");
    expect(provinceOfInstitution("มหาวิทยาลัยสงขลานครินทร์")).toBe("สงขลา");
    expect(provinceOfInstitution("จุฬาลงกรณ์มหาวิทยาลัย")).toBe("กรุงเทพมหานคร");
    expect(provinceOfInstitution("โรงเรียนเตรียมอุดมศึกษา")).toBe("กรุงเทพมหานคร");
    expect(provinceOfInstitution("โรงเรียนบ้านใหม่ จ.นครศรีธรรมราช")).toBe("นครศรีธรรมราช");
    expect(provinceOfInstitution("โรงเรียนที่ไม่มีอยู่จริง")).toBeNull();
    expect(provinceOfInstitution(null)).toBeNull();
    expect(provinceInText("วิทยาลัยเทคนิคโคราช")).toBe("นครราชสีมา");
  });

  it("translates the map and filter text to English", () => {
    for (const t of ["ทุกภาค", "ภาคตะวันออกเฉียงเหนือ", "เชียงใหม่", "ดูทั้งประเทศ"]) expect(toEnglish(t), t).toBeTruthy();
    expect(toEnglish("เชียงใหม่ (3)")).toBe("Chiang Mai (3)");
  });
});
