import type { Metadata } from "next";
import { Landing } from "@/components/landing/landing";
import { PUBLIC_BASE_URL } from "@/lib/env";
import { getLandingData } from "@/lib/data/landing";
import { DEFAULT_OG_IMAGE, HOME_DESCRIPTION, HOME_TITLE, SITE_NAME, absoluteUrl, jsonLdHtml } from "@/lib/seo";

// Real listing counts and the next competitions to close: refreshed at most every 10 minutes.
export const revalidate = 600;

export const metadata: Metadata = {
  title: { absolute: HOME_TITLE },
  description: HOME_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "th_TH", url: "/", title: HOME_TITLE, description: HOME_DESCRIPTION, images: [DEFAULT_OG_IMAGE] },
  twitter: { card: "summary_large_image", title: HOME_TITLE, description: HOME_DESCRIPTION, images: [DEFAULT_OG_IMAGE.url] },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${PUBLIC_BASE_URL}/#organization`,
      name: SITE_NAME,
      url: PUBLIC_BASE_URL,
      logo: absoluteUrl("/icon.png"),
      email: "studentcompete@gmail.com",
    },
    {
      "@type": "WebSite",
      "@id": `${PUBLIC_BASE_URL}/#website`,
      name: SITE_NAME,
      alternateName: ["Student Compete", "รวมงานแข่งขัน StudentCompete"],
      url: PUBLIC_BASE_URL,
      inLanguage: "th-TH",
      publisher: { "@id": `${PUBLIC_BASE_URL}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${PUBLIC_BASE_URL}/explore?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export default async function Home() {
  const data = await getLandingData();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />
      <Landing data={data} />
    </>
  );
}
