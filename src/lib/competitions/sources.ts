import "server-only";

/*
  Public Thai pages that list open student competitions. The daily job reads
  these listings (no AI needed), then reads each new competition page with the
  same AI extraction as "นำเข้าจาก URL". To add a source, add an entry here:
  `url` is the listing page and `link` matches the address of one competition.
*/
export type CompetitionSource = { name: string; url: string; link: RegExp; exclude?: RegExp };

const CAMPHUB_NAV = /^https:\/\/www\.camphub\.in\.th\/(contest|feed|wp-json|sendcamp|ad|privacy-policy|search-results|medical-health|engineer|science|computer|aviation|architect-design|agri-fishery|law|political|account-commerce|commarts|teacher|lang-human|social|economic|logistics|hospitality|music|type|article|about|contact|upskill-[^/]*|camptrick-[^/]*|trick-[^/]*|soft-skill[^/]*)\/$/i;

export const COMPETITION_SOURCES: CompetitionSource[] = [
  { name: "Dek-D งานประกวด-แข่งขัน", url: "https://www.dek-d.com/activity/?mg=6", link: /^https:\/\/www\.dek-d\.com\/activity\/view\/\d+\/?$/ },
  { name: "CAMPHUB ประกวด/แข่งขัน", url: "https://www.camphub.in.th/type/contest/", link: /^https:\/\/www\.camphub\.in\.th\/[a-z0-9-]+\/$/i, exclude: CAMPHUB_NAV },
];

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");

/** Competition links on a listing page, in page order (newest first on these sites), with their link text. */
export async function readListing(src: CompetitionSource): Promise<{ ok: true; links: { url: string; title: string }[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(src.url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; StudentCompeteBot/1.0; +https://studentcompete.online)", accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(15_000),
      redirect: "follow",
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const html = (await res.text()).slice(0, 3_000_000);
    const seen = new Map<string, string>();
    for (const m of html.matchAll(/<a\b[^>]*?href=["']([^"'#]+)["'][^>]*>([\s\S]{0,600}?)<\/a>/gi)) {
      let url: string;
      try { url = new URL(decode(m[1]), src.url).href; } catch { continue; }
      if (!src.link.test(url) || src.exclude?.test(url)) continue;
      const title = decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 200);
      if (!seen.has(url) || (!seen.get(url) && title)) seen.set(url, title);
    }
    return { ok: true, links: [...seen].map(([url, title]) => ({ url, title })) };
  } catch (e) {
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}
