import type { Metadata } from "next"
import { getArticleBySlug } from "@/app/actions/articles"
import ArticleContent from "./article-content"

export const dynamic = "force-dynamic"

type Props = {
  params: Promise<{ slug: string }>
}

function cleanText(input?: string | null): string {
  if (!input) return ""
  return input
    .replace(/<[^>]*>/g, "") // strip HTML tags
    .replace(/!\[.*?\]\(.*?\)/g, "") // strip markdown images
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // strip markdown links
    .replace(/[#*`_~]/g, "") // strip markdown format symbols
    .replace(/\s+/g, " ") // collapse whitespace
    .trim()
}

function extractFirstArticleImage(article: {
  thumbnailUrl?: string | null
  images?: unknown
  content?: string | null
}): string | null {
  if (article.thumbnailUrl?.trim()) return article.thumbnailUrl.trim()

  const imgs = article.images as Array<{ url?: string } | string> | null | undefined
  if (Array.isArray(imgs) && imgs.length > 0) {
    for (const item of imgs) {
      const url = typeof item === "string" ? item.trim() : item?.url?.trim()
      if (url) return url
    }
  }

  if (article.content) {
    const mdMatch = article.content.match(/!\[[^\]]*\]\(([^)\s]+)\)/)
    if (mdMatch?.[1]) return mdMatch[1].trim()
    const htmlMatch = article.content.match(/<img[^>]+src=["']([^"']+)["']/i)
    if (htmlMatch?.[1]) return htmlMatch[1].trim()
  }

  return null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const decodedSlug = decodeURIComponent(slug)

  let article: Awaited<ReturnType<typeof getArticleBySlug>> | null = null
  try {
    article = await getArticleBySlug(decodedSlug)
  } catch {
    article = null
  }

  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    "https://starcast.online"
  ).replace(/\/$/, "")
  const encodedSlug = encodeURIComponent(decodedSlug)
  const canonicalUrl = `${baseUrl}/articles/${encodedSlug}`

  if (!article) {
    return {
      title: { absolute: "Article Not Found | StarCast Media" },
      description: "Read the latest news and spotlight articles on StarCast Online.",
      alternates: { canonical: canonicalUrl },
    }
  }

  if (!article.approved) {
    return {
      title: { absolute: `[Preview] ${article.title} | StarCast Media` },
      description: "Previewing unapproved draft article.",
      robots: { index: false, follow: false },
      alternates: { canonical: canonicalUrl },
    }
  }

  const cleanTitle = cleanText(article.title) || "StarCast Article"
  const authorName =
    cleanText(`${article.authorFirstName || ""} ${article.authorLastName || ""}`) ||
    "StarCast Media"
  const rawExcerpt = cleanText(article.excerpt || article.subtitle || article.content)
  const description =
    rawExcerpt.length > 180
      ? rawExcerpt.slice(0, 177) + "..."
      : rawExcerpt || "Read this article on StarCast Online."

  const toAbsoluteUrl = (raw?: string | null) => {
    const clean = raw?.trim()
    if (!clean) return null
    if (clean.startsWith("https://") || clean.startsWith("http://")) return clean
    return `${baseUrl}${clean.startsWith("/") ? "" : "/"}${clean}`
  }

  const rawArticleImg = extractFirstArticleImage(article)
  const directImageUrl = toAbsoluteUrl(rawArticleImg)
  const fallbackOgUrl = `${baseUrl}/api/og-card/${encodedSlug}`
  const primaryImageUrl = directImageUrl || fallbackOgUrl

  return {
    title: { absolute: `${cleanTitle} | StarCast Media` },
    description,
    authors: authorName ? [{ name: authorName }] : undefined,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: cleanTitle,
      description,
      type: "article",
      url: canonicalUrl,
      publishedTime: article.createdAt ? new Date(article.createdAt).toISOString() : undefined,
      authors: authorName ? [authorName] : undefined,
      siteName: "StarCast Media",
      images: [
        {
          url: primaryImageUrl,
          secureUrl: primaryImageUrl,
          width: 1200,
          height: 630,
          alt: cleanTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: cleanTitle,
      description,
      images: [primaryImageUrl],
    },
  }
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params
  const decodedSlug = decodeURIComponent(slug)
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://starcast.online").replace(/\/$/, "")

  let article: Awaited<ReturnType<typeof getArticleBySlug>> | null = null
  try {
    article = await getArticleBySlug(decodedSlug)
  } catch {
    article = null
  }

  const authorName = article
    ? cleanText(`${article.authorFirstName || ""} ${article.authorLastName || ""}`) || "StarCast Media"
    : "StarCast Media"

  const articleJsonLd =
    article && article.approved
      ? {
          "@context": "https://schema.org",
          "@type": "NewsArticle",
          headline: article.title,
          description: cleanText(article.excerpt || article.content).slice(0, 180),
          image: article.thumbnailUrl
            ? [
                article.thumbnailUrl.startsWith("http")
                  ? article.thumbnailUrl
                  : `${baseUrl}${article.thumbnailUrl.startsWith("/") ? "" : "/"}${article.thumbnailUrl}`,
              ]
            : [`${baseUrl}/api/og-card/${encodeURIComponent(slug)}`],
          datePublished: article.createdAt ? new Date(article.createdAt).toISOString() : undefined,
          dateModified: article.createdAt ? new Date(article.createdAt).toISOString() : undefined,
          author: {
            "@type": "Person",
            name: authorName,
          },
          publisher: {
            "@id": "https://starcast.online/#organization",
          },
          mainEntityOfPage: {
            "@type": "WebPage",
            "@id": `${baseUrl}/articles/${encodeURIComponent(slug)}`,
          },
        }
      : null

  return (
    <>
      {articleJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd).replace(/</g, "\\u003c") }}
        />
      )}
      <ArticleContent />
    </>
  )
}
