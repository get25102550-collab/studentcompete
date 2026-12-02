import { getCamp } from "@/lib/data/camps";
import { posterDownloadResponse } from "@/lib/poster-file";

const UUID = /^[0-9a-f-]{36}$/i;

/** Downloads a camp's official poster as a file. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = UUID.test(id) ? await getCamp(id) : null;
  if (!c || !c.is_published || !c.poster_url) return Response.redirect(new URL(`/explore/camps/${UUID.test(id) ? id : ""}`, req.url), 302);
  return posterDownloadResponse(`poster-${c.title}`, c.poster_url);
}
