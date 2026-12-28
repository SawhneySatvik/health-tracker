import type { MetadataRoute } from "next";

/** Everything may be read but what answers one person: the server's own addresses, someone's invitation, and the builder's pages. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/with", "/parts", "/sight"] }, sitemap: "https://taal-health.vercel.app/sitemap.xml" };
}
