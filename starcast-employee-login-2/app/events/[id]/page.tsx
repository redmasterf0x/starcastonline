import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import { bandEvents, bands } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { getViewerPermissions } from "@/lib/permissions"
import { isAssignedEventScanner } from "@/app/actions/band-tickets"
import { rollForwardRecurringEvents } from "@/lib/recurring-events"
import { EventBuyClient } from "./event-buy-client"

export const dynamic = "force-dynamic"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  await rollForwardRecurringEvents().catch(() => 0)
  const [row] = await db
    .select({
      event: bandEvents,
      bandName: bands.name,
      bandBannerUrl: bands.bannerUrl,
      bandLogoUrl: bands.logoUrl,
    })
    .from(bandEvents)
    .leftJoin(bands, eq(bands.id, bandEvents.bandId))
    .where(eq(bandEvents.id, id))
    .limit(1)

  if (!row || row.event.status === "pending_approval" || row.event.status === "rejected") {
    return { title: "Event | StarCast Tickets" }
  }

  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    "https://starcast.online"
  ).replace(/\/$/, "")

  const hostName = row.bandName || row.event.organizerName || "StarCast Event"
  const eventTitle = row.event.title
  const ogTitle = `Get tickets to ${eventTitle} now!`

  const formattedDate = new Date(row.event.eventDate).toLocaleDateString("en-US", {
    timeZone: "America/Chicago",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  })
  const priceText =
    row.event.priceCents > 0 ? `$${(row.event.priceCents / 100).toFixed(2)}` : "Free Entry"
  const summaryParts = [
    `${formattedDate}${row.event.startTime ? ` at ${row.event.startTime}` : ""}`,
    row.event.venueName,
    priceText,
  ].filter(Boolean)

  const description = row.event.description?.trim()
    ? `${summaryParts.join(" • ")} — ${row.event.description.trim().slice(0, 140)}`
    : `${summaryParts.join(" • ")} — Grab your official QR tickets for ${eventTitle} (${hostName}) on StarCast Online!`

  const versionStamp = row.event.updatedAt
    ? new Date(row.event.updatedAt).getTime()
    : Date.now()
  const canonicalUrl = `${baseUrl}/events/${id}`

  const toAbsoluteUrl = (raw?: string | null) => {
    const clean = raw?.trim()
    if (!clean) return null
    if (clean.startsWith("https://") || clean.startsWith("http://")) return clean
    return `${baseUrl}${clean.startsWith("/") ? "" : "/"}${clean}`
  }

  // Prefer the direct event flyer image URL first so Facebook/iMessage load the exact flyer instantly (no Satori timeout)
  const directFlyerUrl =
    toAbsoluteUrl(row.event.flyerUrl) ||
    toAbsoluteUrl(row.bandBannerUrl) ||
    toAbsoluteUrl(row.bandLogoUrl)
  const fallbackOgUrl = `${baseUrl}/api/og-event/${id}?v=${versionStamp}`
  const primaryImageUrl = directFlyerUrl || fallbackOgUrl

  return {
    title: `${ogTitle} | ${hostName} — StarCast Tickets`,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: "website",
      url: canonicalUrl,
      siteName: "StarCast Online",
      title: ogTitle,
      description,
      images: [
        {
          url: primaryImageUrl,
          secureUrl: primaryImageUrl,
          width: 1200,
          height: 630,
          alt: ogTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: [primaryImageUrl],
    },
  }
}

export default async function PublicEventPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  await rollForwardRecurringEvents().catch(() => 0)
  const [row] = await db
    .select({
      event: bandEvents,
      band: {
        id: bands.id,
        name: bands.name,
        slug: bands.slug,
        logoUrl: bands.logoUrl,
        ownerUserId: bands.ownerUserId,
      },
    })
    .from(bandEvents)
    .leftJoin(bands, eq(bands.id, bandEvents.bandId))
    .where(eq(bandEvents.id, id))
    .limit(1)

  if (!row) {
    notFound()
  }

  const viewer = await getViewerPermissions().catch(() => null)
  const isCreator = Boolean(
    viewer &&
      ((row.event.ownerUserId && row.event.ownerUserId === viewer.userId) ||
        (row.band?.ownerUserId && row.band.ownerUserId === viewer.userId))
  )
  const isAdmin = Boolean(viewer?.isAdmin)

  // Unapproved or rejected events are only visible to their creator or StarCast Admins
  if (
    (row.event.status === "pending_approval" || row.event.status === "rejected") &&
    !isCreator &&
    !isAdmin
  ) {
    notFound()
  }

  const isAssignedScanner = viewer ? await isAssignedEventScanner(row.event.id, viewer.userId) : false
  const canScan = Boolean(isCreator || isAdmin || isAssignedScanner)
  const canEdit = Boolean(isCreator || isAdmin)

  const {
    stripeTransferId: _st,
    platformTransferId: _pt,
    ownerUserId: _ou,
    ...safeEvent
  } = row.event

  return (
    <EventBuyClient
      event={safeEvent as any}
      band={{
        id: row.band?.id || "",
        name: row.band?.name || row.event.organizerName || "StarCast Event",
        slug: row.band?.slug || null,
        logoUrl: row.band?.logoUrl || null,
      }}
      canScan={canScan}
      canEdit={canEdit}
      isAdmin={isAdmin}
    />
  )
}
