import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/privacidade", "/termos", "/cookies"],
      disallow: ["/api/"],
    },
    sitemap: "https://creativelife.vercel.app/sitemap.xml",
  };
}
