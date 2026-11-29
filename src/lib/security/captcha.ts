import "server-only";

/**
 * Cloudflare Turnstile check for the auth forms. Active only when both
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY (public by design) and TURNSTILE_SECRET_KEY
 * (server only) are set; otherwise forms work without a challenge.
 */
export const captchaEnabled = () => !!(process.env.TURNSTILE_SECRET_KEY && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
export const CAPTCHA_FAILED = "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ กรุณาลองใหม่";

export async function verifyCaptcha(fd: FormData, ip: string): Promise<boolean> {
  if (!captchaEnabled()) return true;
  const token = fd.get("cf-turnstile-response");
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(8000),
    });
    const out = (await res.json()) as { success?: boolean };
    return out.success === true;
  } catch (e) {
    console.error("[captcha]", (e as Error).message);
    return false;
  }
}
