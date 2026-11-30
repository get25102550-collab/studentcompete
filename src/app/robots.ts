import type { MetadataRoute } from "next";
import { PUBLIC_BASE_URL } from "@/lib/env";

/** Let search engines crawl public pages; keep them out of sign-in, account and admin areas. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/auth/", "/login", "/signup", "/forgot-password", "/reset-password", "/admin", "/setup", "/onboarding",
        "/dashboard", "/profile", "/settings", "/notifications", "/portfolio", "/skills", "/teams", "/growth",
        "/search", "/competitions", "/assessments", "/learning-path", "/learn",
      ],
    },
    sitemap: `${PUBLIC_BASE_URL}/sitemap.xml`,
    host: PUBLIC_BASE_URL,
  };
}
