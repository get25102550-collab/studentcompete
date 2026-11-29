import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Fetch a public web page as plain text for the AI to read.
 * Guards against server-side request forgery: only http(s) on ports 80/443,
 * every hop's host must resolve to a public address, at most 3 redirects,
 * 10 s timeout, 2 MB cap, HTML/text only.
 */
export type FetchedPage = { ok: true; url: string; title: string; text: string; image: string | null } | { ok: false; error: string };

function isPrivate(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const m = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return m ? isPrivate(m[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function assertPublic(u: URL) {
  if (!/^https?:$/.test(u.protocol)) throw new Error("ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://");
  if (u.port && u.port !== "80" && u.port !== "443") throw new Error("ไม่รองรับพอร์ตนี้");
  if (u.username || u.password) throw new Error("ลิงก์ต้องไม่มีชื่อผู้ใช้หรือรหัสผ่าน");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new Error("เข้าถึงที่อยู่นี้ไม่ได้");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error("เข้าถึงที่อยู่นี้ไม่ได้");
}

const decode = (s: string) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

export function htmlToText(html: string) {
  return decode(html
    .replace(/<(script|style|noscript|svg|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " "))
    .replace(/[ \t\f\v]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}

export async function fetchPage(raw: string): Promise<FetchedPage> {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { return { ok: false, error: "ลิงก์ไม่ถูกต้อง" }; }
  try {
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      await assertPublic(url);
      res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; StudentCompeteBot/1.0)", Accept: "text/html,text/plain;q=0.9" },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        url = new URL(res.headers.get("location")!, url);
        continue;
      }
      break;
    }
    if (!res) return { ok: false, error: "เปิดลิงก์ไม่สำเร็จ" };
    if (res.status >= 300 && res.status < 400) return { ok: false, error: "ลิงก์ส่งต่อหลายครั้งเกินไป" };
    if (!res.ok) return { ok: false, error: `เว็บไซต์ตอบกลับ ${res.status}` };
    const type = res.headers.get("content-type") ?? "";
    if (!/text\/html|text\/plain|application\/xhtml/i.test(type)) return { ok: false, error: "ลิงก์นี้ไม่ใช่หน้าเว็บ" };
    const reader = res.body?.getReader();
    if (!reader) return { ok: false, error: "อ่านหน้าเว็บไม่สำเร็จ" };
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2_000_000) { await reader.cancel(); break; }
      chunks.push(value);
    }
    const html = new TextDecoder("utf-8").decode(Buffer.concat(chunks));
    const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "").slice(0, 200);
    const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1]
      ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1];
    let image: string | null = null;
    if (og) { try { const i = new URL(decode(og), url); image = i.protocol === "https:" ? i.href : null; } catch { /* ignore */ } }
    const text = htmlToText(html).slice(0, 24_000);
    if (text.length < 80) return { ok: false, error: "หน้าเว็บมีข้อความน้อยเกินไป (อาจต้องใช้ JavaScript ในการแสดงผล)" };
    return { ok: true, url: url.href, title, text, image };
  } catch (e) {
    const m = (e as Error).message ?? "";
    return { ok: false, error: /[฀-๿]/.test(m) ? m : (e as Error).name === "TimeoutError" ? "เว็บไซต์ตอบช้าเกินไป" : "เปิดลิงก์ไม่สำเร็จ" };
  }
}
