import type { Domain } from "@/lib/data/skills";

/** Plain checkboxes so it works inside any form; posts repeated skill_ids values. */
export function SkillCheckboxes({ catalog, name = "skill_ids", legend = "ทักษะที่ใช้ (ไม่บังคับ) จะถูกบันทึกเป็นหลักฐานพิสูจน์ทักษะ" }: { catalog: Domain[]; name?: string; legend?: string }) {
  return (
    <fieldset className="skill-fieldset">
      <legend className="sc-field__label">{legend}</legend>
      <div className="skill-checks">
        {catalog.flatMap((d) => d.skills).map((s) => (
          <label key={s.id} className="sc-chip skill-check">
            <input type="checkbox" name={name} value={s.id} />
            <span>{s.name_th}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
