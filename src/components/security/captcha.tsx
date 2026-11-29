"use client";
import { useEffect } from "react";
import Script from "next/script";
import { useFormResult } from "@/components/ui/forms";

declare global { interface Window { turnstile?: { reset: (el?: string | HTMLElement) => void } } }

/** Cloudflare Turnstile widget. Renders nothing unless the site key is configured. */
export function Captcha() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const result = useFormResult();
  // A token is single-use: after a failed submit, get a fresh one.
  useEffect(() => { if (siteKey && (result.error || result.fieldErrors)) window.turnstile?.reset(); }, [siteKey, result]);
  if (!siteKey) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
      <div className="cf-turnstile" data-sitekey={siteKey} data-theme="light" data-size="flexible" style={{ minHeight: 65 }} />
    </>
  );
}
