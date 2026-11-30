import "server-only";

/*
  Where the daily job gets new competition links (no paid search API needed).

  A scheduled Claude task searches the web every morning and appends what it
  finds to leads.json on the `competition-leads` branch of this repository
  (that branch is never deployed). The daily cron reads that file, skips links
  already in the system, and reads each new page with the same AI extraction as
  the admin's "นำเข้าจาก URL" button. Anyone can also add a link to leads.json
  by hand.
*/
export const LEADS_URL = process.env.COMPETITION_LEADS_URL
  || "https://raw.githubusercontent.com/get25102550-collab/studentcompete/competition-leads/leads.json";

export type Lead = { url: string; title: string; found_at?: string };

/** Leads, newest first. */
export async function readLeads(): Promise<{ ok: true; leads: Lead[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(LEADS_URL, { cache: "no-store", signal: AbortSignal.timeout(15_000), headers: { accept: "application/json" } });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const raw: unknown = JSON.parse((await res.text()).slice(0, 2_000_000));
    const list = Array.isArray(raw) ? raw : Array.isArray((raw as { leads?: unknown })?.leads) ? (raw as { leads: unknown[] }).leads : [];
    const leads = list.flatMap((x) => {
      const o = x as Record<string, unknown>;
      const url = typeof o?.url === "string" ? o.url.trim() : "";
      if (!/^https?:\/\/\S+$/i.test(url) || url.length > 500) return [];
      return [{ url, title: typeof o.title === "string" ? o.title.trim().slice(0, 200) : "", found_at: typeof o.found_at === "string" ? o.found_at : undefined }];
    });
    // Newest first: by found_at when present, else file order reversed (appended at the end).
    const indexed = leads.map((l, i) => ({ l, i }));
    indexed.sort((a, b) => (b.l.found_at ?? "").localeCompare(a.l.found_at ?? "") || b.i - a.i);
    return { ok: true, leads: indexed.map((x) => x.l) };
  } catch (e) {
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}
