import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return ["", "/menu", "/location", "/about", "/faq", "/contact", "/pickup-policy", "/privacy", "/terms"].map((p) => ({
    url: `${base}${p}`,
    changeFrequency: p === "" || p === "/menu" ? "daily" : "monthly",
    priority: p === "" ? 1 : 0.6,
  }));
}
