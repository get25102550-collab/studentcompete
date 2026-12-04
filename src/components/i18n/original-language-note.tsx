/**
 * Shown only in English mode, under text that organizers or admins wrote in Thai
 * (competition and camp descriptions). That text has no English version, so it is
 * kept as written and marked lang="th" instead of being half-translated; this note
 * says why. The translator turns the Thai below into English.
 */
export function OriginalLanguageNote() {
  return <p className="sc-body-sm sc-muted en-only" style={{ margin: 0 }}>รายละเอียดนี้แสดงเป็นภาษาไทยตามประกาศของผู้จัด</p>;
}
