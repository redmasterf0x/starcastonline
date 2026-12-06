import { MetadataRoute } from "next"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/api/og-card/", "/api/og-event/", "/api/og-band/", "/api/blobs/"],
        disallow: [
          "/admin",
          "/dashboard",
          "/portal",
          "/production",
          "/staff",
          "/tickets/success",
          "/tickets/door-confirmed",
          "/api/auth",
          "/api/stripe",
          "/api/cron",
        ],
      },
    ],
    sitemap: "https://starcast.online/sitemap.xml",
    host: "https://starcast.online",
  }
}
