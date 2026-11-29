import "server-only";
import { embedMany } from "@/lib/ai/gemini";

/**
 * Duplicate check for new list entries. Two layers:
 *  1. exact: same text after normalising case, spaces and punctuation (also
 *     across Thai/English labels) — such entries are never stored;
 *  2. similar: meaning-level closeness from Gemini embeddings, with a
 *     character-trigram fallback when AI is unavailable. Similar entries are
 *     kept but flagged so the admin sees what they resemble.
 */
export const normalizeEntry = (s: string) => s.normalize("NFC").toLowerCase().replace(/[\s\-_/.,·&+()'"]+/g, "").trim();

function trigrams(s: string) {
  const t = ` ${normalizeEntry(s)} `;
  const g = new Set<string>();
  for (let i = 0; i < t.length - 2; i++) g.add(t.slice(i, i + 3));
  return g;
}
export function textSimilarity(a: string, b: string) {
  const A = trigrams(a), B = trigrams(b);
  if (!A.size || !B.size) return 0;
  let hit = 0;
  for (const x of A) if (B.has(x)) hit++;
  return (2 * hit) / (A.size + B.size);
}

export type Existing = { label: string; names: string[] };
export type Candidate = { names: string[] };
export type DupResult = { exact: string | null; similarTo: string | null; similarity: number };

/** Embedding cosine above this reads as "probably the same thing" for short labels. */
const EMBED_FLAG = 0.86;
const TEXT_FLAG = 0.6;

export async function checkDuplicates(candidates: Candidate[], existing: Existing[], opts: { semantic?: boolean } = {}): Promise<DupResult[]> {
  const exactIndex = new Map<string, string>();
  for (const e of existing) for (const n of e.names) if (n) exactIndex.set(normalizeEntry(n), e.label);

  const results: DupResult[] = candidates.map((c) => {
    const exact = c.names.map((n) => exactIndex.get(normalizeEntry(n))).find(Boolean) ?? null;
    let best = { label: null as string | null, score: 0 };
    for (const e of existing) for (const en of e.names) for (const cn of c.names) {
      const sc = textSimilarity(cn, en);
      if (sc > best.score) best = { label: e.label, score: sc };
    }
    return { exact, similarTo: best.score >= TEXT_FLAG ? best.label : null, similarity: best.score >= TEXT_FLAG ? best.score : 0 };
  });

  // Meaning-level check (catches "นักวิเคราะห์ข้อมูล" vs "Data analyst").
  const pending = results.map((r, i) => (r.exact ? -1 : i)).filter((i) => i >= 0);
  if (opts.semantic === false || !pending.length || !existing.length) return results;
  const texts = [...pending.map((i) => candidates[i].names.join(" / ")), ...existing.map((e) => e.names.join(" / "))];
  const vecs = await embedMany(texts);
  if (!vecs) return results;
  const exVecs = vecs.slice(pending.length);
  pending.forEach((ci, k) => {
    const v = vecs[k];
    let best = { j: -1, score: 0 };
    exVecs.forEach((w, j) => { const sc = v.reduce((s, x, d) => s + x * w[d], 0); if (sc > best.score) best = { j, score: sc }; });
    if (best.j >= 0 && best.score >= EMBED_FLAG && best.score > results[ci].similarity) {
      results[ci] = { exact: null, similarTo: existing[best.j].label, similarity: best.score };
    }
  });
  return results;
}
