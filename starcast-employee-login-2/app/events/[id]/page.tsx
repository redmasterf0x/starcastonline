import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { db } from "@/lib/db"
import { bandEvents, bands } from "@/lib/db/schema"
import { and, desc, eq, sql } from "drizzle-orm"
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

  // If someone visits an archived/past link for a repeating event, redirect seamlessly to the current active week!
  if (row.event.status === "past" && row.event.recurrenceSeriesId) {
    const [currentOccurrence] = await db
      .select({ id: bandEvents.id })
      .from(bandEvents)
      .where(
        and(
          eq(bandEvents.recurrenceSeriesId, row.event.recurrenceSeriesId),
          sql`${bandEvents.status} IN ('active', 'sold_out')`
        )
      )
      .orderBy(desc(bandEvents.eventDate))
      .limit(1)

    if (currentOccurrence && currentOccurrence.id !== row.event.id) {
      redirect(`/events/${currentOccurrence.id}`)
    }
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

  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    "https://starcast.online"
  ).replace(/\/$/, "")

  const organizerLabel = row.band?.name || row.event.organizerName || "StarCast Media"
  const eventImageUrl = row.event.flyerUrl
    ? row.event.flyerUrl.startsWith("http")
      ? row.event.flyerUrl
      : `${baseUrl}${row.event.flyerUrl.startsWith("/") ? "" : "/"}${row.event.flyerUrl}`
    : `${baseUrl}/api/og-event/${row.event.id}`

  const eventEndIso = row.event.eventEndDate
    ? new Date(row.event.eventEndDate).toISOString()
    : new Date(new Date(row.event.eventDate).getTime() + 60 * 60 * 1000).toISOString()

  const eventJsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: row.event.title,
    description:
      row.event.description ||
      `Get official QR tickets to ${row.event.title} presented by ${organizerLabel} at ${row.event.venueName}.`,
    startDate: new Date(row.event.eventDate).toISOString(),
    endDate: eventEndIso,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus:
      row.event.status === "cancelled"
        ? "https://schema.org/EventCancelled"
        : "https://schema.org/EventScheduled",
    image: [eventImageUrl],
    location: {
      "@type": "Place",
      name: row.event.venueName,
      address: row.event.venueAddress || `${row.event.venueName}, Topeka, KS`,
    },
    organizer: {
      "@type": "Organization",
      name: organizerLabel,
      url: row.band?.slug ? `${baseUrl}/bands/${row.band.slug}` : baseUrl,
    },
    offers: {
      "@type": "Offer",
      url: `${baseUrl}/events/${row.event.id}`,
      price: (row.event.priceCents / 100).toFixed(2),
      priceCurrency: "USD",
      availability:
        row.event.status === "sold_out" || row.event.remainingInventory <= 0
          ? "https://schema.org/SoldOut"
          : "https://schema.org/InStock",
      validFrom: row.event.createdAt ? new Date(row.event.createdAt).toISOString() : undefined,
    },
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(eventJsonLd).replace(/</g, "\\u003c") }}
      />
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
    </>
  )
}
