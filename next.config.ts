import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  // Authenticated, per-user pages are rendered at request time. Cache Components
  // is left off on purpose: almost every page reads the Supabase session.
  poweredByHeader: false,
  // Link-preview crawlers must find og:* tags inside <head>, so they get blocking
  // (non-streamed) metadata. This is Next.js' default list plus crawlers it leaves
  // out: Facebot / meta-externalagent (Facebook, Messenger), LINE, Telegram,
  // Pinterest, Zalo, Embedly, iframely and Mastodon. Googlebot is added too: by
  // default it gets the title, description and canonical streamed into <body>,
  // and Google ignores a rel="canonical" found outside <head> in the HTML.
  htmlLimitedBots:
    /Googlebot|[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Facebot|meta-externalagent|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|TelegramBot|Line\/|LineBot|line-poker|Pinterest|Zalo|Embedly|iframely|Mastodon|Snapchat|Viber|KakaoTalk/i,
  // The share-card image routes read these fonts from disk at runtime.
  outputFileTracingIncludes: {
    "/explore/**": ["./src/assets/fonts/**/*"],
  },
  experimental: {
    serverActions: { bodySizeLimit: "11mb" },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
