import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * For future webhook Route Handlers (/app/api/webhooks/*). The app has none yet.
 *
 *   export async function POST(req: Request) {
 *     const raw = await req.text();                       // raw body, before JSON.parse
 *     if (!verifyHmacSha256(raw, req.headers.get("x-signature"), process.env.WEBHOOK_SECRET))
 *       return new Response("Unauthorized", { status: 401 });
 *     const event = JSON.parse(raw);
 *     ...
 *   }
 *
 * Stripe: use stripe.webhooks.constructEvent(raw, sig, secret) instead.
 */
export function verifyHmacSha256(rawBody: string, signature: string | null, secret: string | undefined): boolean {
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  const given = Buffer.from(signature.replace(/^sha256=/, ""), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
