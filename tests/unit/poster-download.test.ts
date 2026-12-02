import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchPosterFile, posterDownloadResponse, posterFileName } from "@/lib/poster-file";
import { toEnglish } from "@/lib/i18n/translate";

afterEach(() => vi.unstubAllGlobals());

describe("poster download", () => {
  it("names the file after the title and keeps Thai letters", () => {
    expect(posterFileName("poster-ค่าย AI: รุ่น 2/2026", "image/jpeg")).toBe("poster-ค่าย AI รุ่น 2 2026.jpg");
    expect(posterFileName("  ", "image/webp")).toBe("poster.webp");
  });

  it("refuses non-https and local hosts without fetching", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    for (const u of ["http://example.com/a.jpg", "https://127.0.0.1/a.jpg", "https://localhost/a.jpg", "not a url"]) expect(await fetchPosterFile(u)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("sends the image as an attachment with a UTF-8 filename", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } })));
    const res = await posterDownloadResponse("poster-แข่งหุ่นยนต์ 2026", "https://cdn.example.com/p.png");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    const cd = res.headers.get("content-disposition") ?? "";
    expect(cd).toContain('attachment; filename="poster.png"');
    expect(cd).toContain(`filename*=UTF-8''${encodeURIComponent("poster-แข่งหุ่นยนต์ 2026.png")}`);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("falls back to the original poster link when it can't be fetched", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 403, headers: { "content-type": "text/html" } })));
    const res = await posterDownloadResponse("poster-x", "https://cdn.example.com/p.png");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://cdn.example.com/p.png");
  });

  it("has an English label for the button", () => {
    expect(toEnglish("ดาวน์โหลดโปสเตอร์")).toBe("Download poster");
  });
});
