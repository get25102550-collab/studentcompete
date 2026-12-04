import { getLocale } from "@/lib/i18n/server";
import { getEnglishContent, type EnglishTable } from "@/lib/data/english-content";
import { OriginalLanguageNote } from "./original-language-note";

/**
 * A competition's or camp's description. In English mode it shows the English
 * version an admin wrote, when there is one; otherwise the Thai original, kept as
 * written (never half-translated) with a note saying it is in Thai.
 */
export async function ListingDescription({ table, id, text }: { table: EnglishTable; id: string; text: string | null }) {
  const en = (await getLocale()) === "en" ? (await getEnglishContent(table, id))?.description_en : null;
  if (en) return <p lang="en" data-no-translate style={{ margin: 0, whiteSpace: "pre-line" }}>{en}</p>;
  if (!text) return <p className="sc-muted" style={{ margin: 0 }}>ผู้จัดไม่ได้ให้รายละเอียดเพิ่มเติม</p>;
  return <><p lang="th" data-no-translate style={{ margin: 0, whiteSpace: "pre-line" }}>{text}</p><OriginalLanguageNote /></>;
}
