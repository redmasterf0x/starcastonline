import { MetadataRoute } from "next"
import { getApprovedArticlesForFeed } from "@/lib/articles-feed"
import { listPublicBands } from "@/app/actions/band-pages"
import { getLiveShopifyProducts } from "@/lib/shopify"
import { db } from "@/lib/db"
import { bandEvents, bandTracks } from "@/lib/db/schema"
import { sql } from "drizzle-orm"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://starcast.online"

  // Fetch approved live/upcoming events for Google Events indexing
  let eventUrls: MetadataRoute.Sitemap = []
  try {
    const events = await db
      .select({ id: bandEvents.id, updatedAt: bandEvents.updatedAt, createdAt: bandEvents.createdAt })
      .from(bandEvents)
      .where(sql`${bandEvents.status} IN ('active', 'sold_out')`)
      .limit(200)
    eventUrls = events.map((ev) => ({
      url: `${baseUrl}/events/${ev.id}`,
      lastModified: new Date(ev.updatedAt || ev.createdAt || new Date()),
      changeFrequency: "daily" as const,
      priority: 0.9,
    }))
  } catch {
    // Database unavailable
  }

  // Fetch public music tracks for sitemap
  let trackUrls: MetadataRoute.Sitemap = []
  try {
    const tracks = await db
      .select({ slug: bandTracks.slug, createdAt: bandTracks.createdAt })
      .from(bandTracks)
      .where(sql`${bandTracks.slug} IS NOT NULL`)
      .limit(300)
    trackUrls = tracks
      .filter((t) => t.slug)
      .map((t) => ({
        url: `${baseUrl}/music/${t.slug}`,
        lastModified: new Date(t.createdAt || new Date()),
        changeFrequency: "weekly" as const,
        priority: 0.72,
      }))
  } catch {
    // Database unavailable
  }

  // Fetch approved articles for sitemap
  let articleUrls: MetadataRoute.Sitemap = []
  try {
    const rows = await getApprovedArticlesForFeed(500)
    articleUrls = rows
      .filter((article) => article.slug)
      .map((article) => ({
        url: `${baseUrl}/articles/${article.slug}`,
        lastModified: new Date(article.createdAt),
        changeFrequency: "weekly" as const,
        priority: 0.75,
      }))
  } catch {
    // Database unavailable — serve static routes only
  }

  // Fetch public bands for sitemap
  let bandUrls: MetadataRoute.Sitemap = []
  try {
    const bands = await listPublicBands()
    bandUrls = bands
      .filter((b) => b.slug)
      .map((b) => ({
        url: `${baseUrl}/bands/${b.slug}`,
        lastModified: new Date(),
        changeFrequency: "weekly" as const,
        priority: 0.7,
      }))
  } catch {
    // Fallback if band listing is unavailable
  }

  // Fetch live Shopify products for sitemap
  let merchUrls: MetadataRoute.Sitemap = []
  try {
    const products = await getLiveShopifyProducts()
    merchUrls = products
      .filter((p) => p.handle)
      .map((p) => ({
        url: `${baseUrl}/merch/${p.handle}`,
        lastModified: new Date(),
        changeFrequency: "weekly" as const,
        priority: 0.75,
      }))
  } catch {
    // Fallback if Shopify is unavailable
  }

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/watch`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.95,
    },
    {
      url: `${baseUrl}/shows`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/shows/theobservationdeck`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/shows/star-talk`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/shows/psyco-g-spot`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/shows/hollywood-after-babylon`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/articles`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/music`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/bands`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/community`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/sponsors`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/information`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/merch`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/tickets`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/legal`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.55,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.55,
    },
    {
      url: `${baseUrl}/music/agreement`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${baseUrl}/return-policy`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.65,
    },
    ...eventUrls,
    ...merchUrls,
    ...articleUrls,
    ...bandUrls,
    ...trackUrls,
  ]
}

