import type { MetadataRoute } from "next";
import { PUBLIC_BASE_URL } from "@/lib/env";

/** Let search engines crawl public pages; keep them out of sign-in, account and admin areas. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Link-preview crawlers fetch only the page someone shared. Let them read any
      // public URL so a shared link always gets its card (signed-in-only URLs redirect
      // them to the public /explore page anyway).
      {
        userAgent: ["facebookexternalhit", "Facebot", "Twitterbot", "LinkedInBot", "Slackbot", "Discordbot", "TelegramBot", "WhatsApp", "Pinterestbot", "LineBot"],
        allow: "/",
        disallow: ["/admin", "/auth/", "/api/"],
      },
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/auth/", "/login", "/signup", "/forgot-password", "/reset-password", "/admin", "/setup", "/onboarding",
          "/dashboard", "/profile", "/settings", "/notifications", "/portfolio", "/skills", "/teams",
          "/search", "/assessments", "/learning-path", "/learn",
          // /competitions and /camps stay crawlable on purpose: visitors who are not
          // signed in (Googlebot included) are redirected to the public /explore pages,
          // so links in emails and shares lead Google to the indexable page.
        ],
      },
    ],
    sitemap: `${PUBLIC_BASE_URL}/sitemap.xml`,
    host: PUBLIC_BASE_URL,
  };
}
