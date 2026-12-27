"use server"

import { stripe } from "@/lib/stripe"
import { db } from "@/lib/db"
import { bands, bandEvents, bandTicketOrders, bandTicketInstances, bandEventScanners, user, profiles } from "@/lib/db/schema"
import { eq, and, desc, gte, sql, asc, ilike, inArray, or } from "drizzle-orm"
import { requireViewer, requireStaff, requireAdmin, getViewerPermissions } from "@/lib/permissions"
import { revalidatePath } from "next/cache"
import { sendEventCancelledRefundEmail } from "@/lib/email"
import { broadcastNewTicketNotification } from "@/app/actions/notifications"
import {
  resolveSellerStripeStatusInternal,
  type SellerStripeStatus,
} from "@/lib/seller-stripe-internal"
import {
  executeEscrowReleaseInternal,
  resolveActiveDestinationStripeAccount,
  sweepMatureTicketEscrowsInternal,
} from "@/lib/escrow-sweep"
import { rollForwardRecurringEvents } from "@/lib/recurring-events"
import { verifyAndFulfillTicketOrder } from "@/app/actions/ticket-purchase"
import QRCode from "qrcode"
import crypto from "crypto"

function isDoorCardSession(stripeSessionId: string | null | undefined): boolean {
  return stripeSessionId === "card-door" || Boolean(stripeSessionId?.startsWith("card-door:"))
}

function isNonOnlineOrder(stripeSessionId: string | null | undefined): boolean {
  return (
    stripeSessionId === "cash-door" ||
    stripeSessionId === "physical-print" ||
    isDoorCardSession(stripeSessionId)
  )
}

function maskEmailForPublicDisplay(email: string | null | undefined): string {
  if (!email || !email.includes("@")) return ""
  const [local, domain] = email.split("@")
  if (!local) return `***@${domain}`
  const prefix = local.slice(0, Math.min(2, local.length))
  return `${prefix}***@${domain}`
}

export type EventCustomLink = {
  title: string
  url: string
}

export type CreateEventInput = {
  title: string
  description?: string
  organizerName?: string
  venueName: string
  venueAddress?: string
  eventDate: string // ISO string (Event Start)
  eventEndDate?: string // ISO string (Event End — escrow releases 24h after this)
  doorsOpenTime?: string // e.g. "7:00 PM"
  startTime?: string // e.g. "8:00 PM"
  priceCents: number // e.g. 1500 for $15.00
  totalInventory: number // e.g. 20
  ageRestriction?: string // "All Ages" | "18+" | "21+"
  flyerUrl?: string
  recurrenceFrequency?: "one_time" | "weekly" | "monthly" | "yearly"
  customLinks?: EventCustomLink[]
  physicalPrintQuantity?: number
  // Admin-only VIP tier with Table Bar Service & Food Service
  vipEnabled?: boolean
  vipPriceCents?: number
  vipTotalInventory?: number
  vipTableBarService?: boolean
  vipFoodService?: boolean
  vipPerksNote?: string
  vipPhysicalPrintQuantity?: number
}

function sanitizeEventLinks(links?: EventCustomLink[]): EventCustomLink[] {
  if (!Array.isArray(links)) return []
  return links
    .map((l) => {
      const title = (l?.title || "").trim().slice(0, 80)
      let url = (l?.url || "").trim().slice(0, 500)
      if (!url) return null
      if (!/^https?:\/\//i.test(url)) url = `https://${url}`
      return { title: title || url, url }
    })
    .filter((l): l is EventCustomLink => Boolean(l))
    .slice(0, 10)
}

function isEventOwner(
  event: { ownerUserId?: string | null },
  band: { ownerUserId?: string | null } | null | undefined,
  userId: string
) {
  return Boolean(
    (event.ownerUserId && event.ownerUserId === userId) ||
      (band?.ownerUserId && band.ownerUserId === userId)
  )
}

function isSameRecurringSeries(
  a: {
    id: string
    recurrenceSeriesId?: string | null
    recurrenceFrequency?: string | null
    title: string
    ownerUserId?: string | null
    bandId?: string | null
  },
  b: {
    id: string
    recurrenceSeriesId?: string | null
    recurrenceFrequency?: string | null
    title: string
    ownerUserId?: string | null
    bandId?: string | null
  }
): boolean {
  if (a.id === b.id) return true
  if (a.recurrenceSeriesId && b.recurrenceSeriesId && a.recurrenceSeriesId === b.recurrenceSeriesId) {
    return true
  }
  const isRec = (f?: string | null) => f === "weekly" || f === "monthly" || f === "yearly"
  if (!isRec(a.recurrenceFrequency) || !isRec(b.recurrenceFrequency)) return false
  if (a.recurrenceFrequency !== b.recurrenceFrequency) return false
  if (a.title.trim().toLowerCase() !== b.title.trim().toLowerCase()) return false
  if (a.bandId && b.bandId && a.bandId === b.bandId) return true
  if (a.ownerUserId && b.ownerUserId && a.ownerUserId === b.ownerUserId) return true
  return false
}

/** Resolve the effective end timestamp of an event (defaults to 1 hour after start if omitted) */
function resolveEventEndDate(startDate: Date, rawEndDate?: string | Date | null): Date {
  if (rawEndDate) {
    const parsed = rawEndDate instanceof Date ? rawEndDate : new Date(rawEndDate)
    if (!isNaN(parsed.getTime()) && parsed.getTime() >= startDate.getTime()) {
      return parsed
    }
  }
  return new Date(startDate.getTime() + 60 * 60 * 1000)
}

function formatCentralTimeShort(d: Date): string {
  return d.toLocaleTimeString("en-US", {
    timeZone: "America/Chicago",
    hour: "numeric",
    minute: "2-digit",
  })
}

export type UpdateEventInput = Partial<CreateEventInput> & {
  status?: "draft" | "active" | "sold_out" | "past" | "cancelled"
}

// ---------------------------------------------------------------------------
// 1. Ticketing Feature Application & Admin Review (User-level & Band-level)
// ---------------------------------------------------------------------------

/** Submit a standalone user application to unlock Ticket Seller Central (no band page required) */
export async function applyForUserTicketing(input: { organizerName?: string; notes?: string }) {
  try {
    const viewer = await requireViewer()
    const [profile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, viewer.userId))
      .limit(1)

    if (!profile) {
      return { success: false, error: "Profile not found." }
    }

    const cleanOrg = input.organizerName?.trim() || profile.sellerOrganizerName || null
    const cleanNotes = input.notes?.trim() || null
    if (!cleanOrg && !cleanNotes) {
      return {
        success: false,
        error: "Please enter your organizer/promoter name or brief event details to apply.",
      }
    }

    await db
      .update(profiles)
      .set({
        ticketingStatus: profile.ticketingStatus === "approved" ? "approved" : "applied",
        sellerOrganizerName: cleanOrg,
        ticketingApplicationNotes: cleanNotes,
        ticketingAppliedAt: new Date(),
      })
      .where(eq(profiles.id, profile.id))

    revalidatePath("/tickets/seller-central")
    revalidatePath("/tickets")
    revalidatePath("/admin")
    return { success: true }
  } catch (err: any) {
    console.error("applyForUserTicketing error:", err)
    return { success: false, error: err?.message || "Failed to submit ticket seller application" }
  }
}

/** Submit an application for a band to unlock ticketing & Stripe payouts */
export async function applyForBandTicketing(bandId: string, notes: string = "") {
  try {
    const viewer = await requireViewer()
    const rows = await db.select().from(bands).where(eq(bands.id, bandId)).limit(1)
    const band = rows[0]
    if (!band) return { success: false, error: "Band not found" }
    if (band.ownerUserId !== viewer.userId && !viewer.isAdmin) {
      return { success: false, error: "Unauthorized" }
    }

    await db
      .update(bands)
      .set({
        ticketingStatus: band.ticketingStatus === "approved" ? "approved" : "applied",
        ticketingApplicationNotes: notes.trim() || band.ticketingApplicationNotes || null,
        ticketingAppliedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(bands.id, bandId))

    revalidatePath("/portal")
    revalidatePath("/tickets")
    revalidatePath("/tickets/seller-central")
    revalidatePath("/admin")
    return { success: true }
  } catch (err: any) {
    console.error("applyForBandTicketing error:", err)
    return { success: false, error: err?.message || "Failed to submit application" }
  }
}

/** Admin review: approve or reject a user's or band's ticketing application (Admin only) */
export async function adminReviewTicketingApplication(
  id: string,
  approved: boolean,
  reason?: string,
  applicationType: "user" | "band" = "band"
) {
  try {
    await requireAdmin()
    const status = approved ? "approved" : "rejected"

    if (applicationType === "user") {
      await db
        .update(profiles)
        .set({
          ticketingStatus: status,
          ticketingApprovedAt: approved ? new Date() : null,
        })
        .where(eq(profiles.id, id))
    } else {
      const updatedBands = await db
        .update(bands)
        .set({
          ticketingStatus: status,
          updatedAt: new Date(),
        })
        .where(eq(bands.id, id))
        .returning({ id: bands.id })

      if (updatedBands.length === 0) {
        await db
          .update(profiles)
          .set({
            ticketingStatus: status,
            ticketingApprovedAt: approved ? new Date() : null,
          })
          .where(eq(profiles.id, id))
      }
    }

    revalidatePath("/admin")
    revalidatePath("/portal")
    revalidatePath("/tickets")
    revalidatePath("/tickets/seller-central")
    return { success: true, status }
  } catch (err: any) {
    console.error("adminReviewTicketingApplication error:", err)
    return { success: false, error: err?.message || "Failed to review application" }
  }
}

/** Admin list: retrieve all pending and reviewed ticketing applications (both standalone users and bands) */
export async function adminListTicketingApplications() {
  try {
    await requireAdmin()

    const [userRows, bandRows] = await Promise.all([
      db
        .select({
          id: profiles.id,
          userId: profiles.userId,
          email: profiles.email,
          username: profiles.username,
          firstName: profiles.firstName,
          lastName: profiles.lastName,
          sellerOrganizerName: profiles.sellerOrganizerName,
          ticketingStatus: profiles.ticketingStatus,
          ticketingApplicationNotes: profiles.ticketingApplicationNotes,
          ticketingAppliedAt: profiles.ticketingAppliedAt,
          stripeAccountId: profiles.stripeAccountId,
          stripeAccountStatus: profiles.stripeAccountStatus,
          createdAt: profiles.createdAt,
        })
        .from(profiles)
        .where(sql`${profiles.ticketingStatus} != 'none'`)
        .orderBy(desc(profiles.ticketingAppliedAt)),
      db
        .select({
          id: bands.id,
          name: bands.name,
          slug: bands.slug,
          ownerUserId: bands.ownerUserId,
          contactEmail: bands.contactEmail,
          ticketingStatus: bands.ticketingStatus,
          ticketingApplicationNotes: bands.ticketingApplicationNotes,
          ticketingAppliedAt: bands.ticketingAppliedAt,
          stripeAccountId: bands.stripeAccountId,
          stripeAccountStatus: bands.stripeAccountStatus,
          createdAt: bands.createdAt,
        })
        .from(bands)
        .where(sql`${bands.ticketingStatus} != 'none'`)
        .orderBy(desc(bands.ticketingAppliedAt)),
    ])

    const mappedUsers = userRows.map((u) => {
      const fullName = `${u.firstName || ""} ${u.lastName || ""}`.trim()
      const displayName =
        u.sellerOrganizerName?.trim() || fullName || (u.username ? `@${u.username}` : u.email)
      return {
        id: u.id,
        applicationType: "user" as const,
        name: displayName,
        slug: u.username || null,
        ownerUserId: u.userId,
        contactEmail: u.email,
        ticketingStatus: u.ticketingStatus,
        ticketingApplicationNotes: u.ticketingApplicationNotes,
        ticketingAppliedAt: u.ticketingAppliedAt,
        stripeAccountId: u.stripeAccountId,
        stripeAccountStatus: u.stripeAccountStatus,
        createdAt: u.createdAt,
      }
    })

    const mappedBands = bandRows.map((b) => ({
      ...b,
      applicationType: "band" as const,
    }))

    return [...mappedUsers, ...mappedBands].sort((a, b) => {
      const aTime = a.ticketingAppliedAt ? new Date(a.ticketingAppliedAt).getTime() : 0
      const bTime = b.ticketingAppliedAt ? new Date(b.ticketingAppliedAt).getTime() : 0
      return bTime - aTime
    })
  } catch (err: any) {
    console.error("adminListTicketingApplications error:", err)
    return []
  }
}

// ---------------------------------------------------------------------------
// 2. Event Ticket Creation ("POST a ticket") & Management
// ---------------------------------------------------------------------------

/** Create a new event ticket listing (neutral standalone event when bandId is null, or band-linked) */
export async function createBandEvent(bandId: string | null, input: CreateEventInput) {
  try {
    const viewer = await requireViewer()

    const [viewerProfile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, viewer.userId))
      .limit(1)

    let band: typeof bands.$inferSelect | null = null
    if (bandId) {
      const [foundBand] = await db.select().from(bands).where(eq(bands.id, bandId)).limit(1)
      if (!foundBand) return { success: false, error: "Band not found" }
      if (foundBand.ownerUserId !== viewer.userId && !viewer.isAdmin) {
        return { success: false, error: "Unauthorized to post tickets for this band" }
      }
      if (
        foundBand.ticketingStatus !== "approved" &&
        viewerProfile?.ticketingStatus !== "approved" &&
        !viewer.isAdmin
      ) {
        return {
          success: false,
          error: "You are not approved for ticketing yet. Please submit an application in Seller Central first.",
        }
      }
      band = foundBand
    } else {
      // Neutral / standalone event: caller must be an approved ticket seller (user-level OR band-level) OR admin
      if (!viewer.isAdmin && viewerProfile?.ticketingStatus !== "approved") {
        const approvedBands = await db
          .select({ id: bands.id })
          .from(bands)
          .where(and(eq(bands.ownerUserId, viewer.userId), eq(bands.ticketingStatus, "approved")))
          .limit(1)
        if (approvedBands.length === 0) {
          return {
            success: false,
            error: "Only approved ticket sellers can post events. Apply first in Ticket Seller Central.",
          }
        }
      }
    }

    // Approved sellers MUST link their Stripe payout account in Seller Central before requesting an event/ticket
    const stripeState = await resolveSellerStripeStatusInternal(viewer.userId)
    const bandStripeActive = band?.stripeAccountStatus === "active" && Boolean(band?.stripeAccountId)
    if (stripeState.status !== "active" && !bandStripeActive) {
      return {
        success: false,
        error: "Please link and finish setting up your Stripe payout account in Ticket Seller Central before requesting a ticketed event.",
      }
    }

    if (!input.title?.trim()) {
      return { success: false, error: "Event title is required" }
    }
    if (!input.venueName?.trim()) {
      return { success: false, error: "Venue name is required" }
    }

    const eventDate = new Date(input.eventDate)
    if (isNaN(eventDate.getTime())) {
      return { success: false, error: "Valid event start date and time is required" }
    }

    const eventEndDate = resolveEventEndDate(eventDate, input.eventEndDate)
    if (input.eventEndDate) {
      const explicitEnd = new Date(input.eventEndDate)
      if (!isNaN(explicitEnd.getTime()) && explicitEnd.getTime() < eventDate.getTime()) {
        return { success: false, error: "Event end date & time must be after the start date & time." }
      }
    }
    if (!viewer.isAdmin && eventEndDate.getTime() < Date.now()) {
      return { success: false, error: "Event date & time cannot be set in the past." }
    }

    const rawTotalInv = Number(input.totalInventory)
    const totalInventory = Number.isFinite(rawTotalInv)
      ? Math.max(1, Math.min(50000, Math.floor(rawTotalInv)))
      : 20
    const rawPrice = Number(input.priceCents ?? 0)
    const priceCents = Number.isFinite(rawPrice) ? Math.max(0, Math.round(rawPrice)) : 0
    if (priceCents > 0 && priceCents < 50) {
      return {
        success: false,
        error: "Ticket price must be Free ($0.00) or at least $0.50 USD (Stripe minimum).",
      }
    }
    if (priceCents > 5000) {
      return {
        success: false,
        error: "Ticket price cannot exceed $50.00 USD.",
      }
    }
    const fallbackSellerName =
      viewerProfile?.sellerOrganizerName?.trim() ||
      `${viewerProfile?.firstName || ""} ${viewerProfile?.lastName || ""}`.trim() ||
      "Top City Live Event"
    const organizerLabel = band?.name || input.organizerName?.trim() || fallbackSellerName

    // Calculate escrow release date: strictly 24 hours after the END of the event
    const escrowReleaseDate = new Date(eventEndDate.getTime() + 24 * 60 * 60 * 1000)

    // Optionally create Stripe product & price for this event if priced
    let stripeProductId: string | null = null
    let stripePriceId: string | null = null

    if (priceCents > 0) {
      try {
        const product = await stripe.products.create({
          name: `${organizerLabel} - ${input.title.trim()}`,
          description: input.description?.slice(0, 500) || `Ticket for ${input.title} at ${input.venueName}`,
          metadata: {
            band_id: band?.id || "",
            band_name: organizerLabel,
            venue: input.venueName,
          },
        })
        stripeProductId = product.id

        const price = await stripe.prices.create({
          product: product.id,
          unit_amount: priceCents,
          currency: "usd",
        })
        stripePriceId = price.id
      } catch (stripeErr: any) {
        console.warn("Stripe product creation warning:", stripeErr?.message)
      }
    }

    // Repeatable events are Admin-only and automatically approved
    const recurrenceFrequency =
      viewer.isAdmin &&
      input.recurrenceFrequency &&
      ["weekly", "monthly", "yearly"].includes(input.recurrenceFrequency)
        ? input.recurrenceFrequency
        : null

    const cleanLinks = sanitizeEventLinks(input.customLinks)
    const physicalQty = Math.min(
      totalInventory,
      Math.max(0, Math.min(200, Math.floor(Number(input.physicalPrintQuantity || 0))))
    )
    const initialRemaining = Math.max(0, totalInventory - physicalQty)

    // Admin-only VIP tier with Table Bar Service & Food Service
    const vipEnabled = Boolean(viewer.isAdmin && input.vipEnabled)
    const vipTotalInventory = vipEnabled
      ? Math.max(1, Math.min(5000, Math.floor(Number(input.vipTotalInventory || 10))))
      : 0
    const vipPriceCents = vipEnabled
      ? Math.max(0, Math.round(Number(input.vipPriceCents ?? 0)))
      : 0
    if (vipEnabled && vipPriceCents > 0 && vipPriceCents < 50) {
      return {
        success: false,
        error: "VIP ticket price must be Free ($0.00) or at least $0.50 USD.",
      }
    }
    if (vipEnabled && vipPriceCents > 5000) {
      return {
        success: false,
        error: "VIP ticket price cannot exceed $50.00 USD.",
      }
    }
    const vipTableBarService = vipEnabled ? input.vipTableBarService !== false : false
    const vipFoodService = vipEnabled ? input.vipFoodService !== false : false
    const vipPerksNote = vipEnabled ? input.vipPerksNote?.trim() || null : null
    const vipPhysicalQty = vipEnabled
      ? Math.min(
          vipTotalInventory,
          Math.max(0, Math.min(200, Math.floor(Number(input.vipPhysicalPrintQuantity || 0))))
        )
      : 0
    const initialVipRemaining = Math.max(0, vipTotalInventory - vipPhysicalQty)
    const allPoolsExhausted = initialRemaining <= 0 && (!vipEnabled || initialVipRemaining <= 0)

    const [newEvent] = await db
      .insert(bandEvents)
      .values({
        bandId: band?.id || null,
        ownerUserId: band ? band.ownerUserId : viewer.userId,
        organizerName: band ? band.name : input.organizerName?.trim() || "StarCast Event",
        title: input.title.trim(),
        description: input.description?.trim() || null,
        venueName: input.venueName.trim(),
        venueAddress: input.venueAddress?.trim() || null,
        eventDate,
        eventEndDate,
        doorsOpenTime: input.doorsOpenTime?.trim() || "7:00 PM",
        startTime: input.startTime?.trim() || formatCentralTimeShort(eventDate),
        priceCents,
        totalInventory,
        remainingInventory: initialRemaining,
        vipEnabled,
        vipPriceCents,
        vipTotalInventory,
        vipRemainingInventory: initialVipRemaining,
        vipTableBarService,
        vipFoodService,
        vipPerksNote,
        ageRestriction: input.ageRestriction || "All Ages",
        flyerUrl: input.flyerUrl?.trim() || null,
        recurrenceFrequency,
        recurrenceSeriesId: recurrenceFrequency ? crypto.randomUUID() : null,
        customLinks: cleanLinks,
        // Admin-created repeating events go live immediately; non-admin events require one-time initial Admin approval,
        // after which every weekly/monthly/yearly rollover is automatically approved.
        status: viewer.isAdmin && recurrenceFrequency
          ? allPoolsExhausted
            ? "sold_out"
            : "active"
          : "pending_approval",
        escrowStatus: "held",
        escrowReleaseDate,
        stripeProductId,
        stripePriceId,
      })
      .returning()

    // If the seller requested physical pre-sale tickets to print immediately, mint them with unique scannable QR codes
    let nextTicketNumber = 1
    if (physicalQty > 0) {
      const [physOrder] = await db
        .insert(bandTicketOrders)
        .values({
          eventId: newEvent.id,
          bandId: band?.id || null,
          buyerUserId: viewer.userId,
          buyerEmail: "physical@print.starcast.online",
          buyerName: "Physical Pre-Sale Ticket",
          ticketTier: "general",
          quantity: physicalQty,
          unitPriceCents: priceCents,
          totalCents: priceCents * physicalQty,
          platformFeeCents: 0,
          stripeSessionId: "physical-print",
          status: "paid",
        })
        .returning()

      const physInstances = []
      for (let i = 0; i < physicalQty; i++) {
        physInstances.push({
          orderId: physOrder.id,
          eventId: newEvent.id,
          bandId: band?.id || null,
          ticketNumber: nextTicketNumber++,
          ticketTier: "general" as const,
          qrToken: crypto.randomUUID(),
          holderName: "Physical Pre-Sale Ticket",
          holderEmail: "physical@print.starcast.online",
          status: "valid" as const,
        })
      }
      await db.insert(bandTicketInstances).values(physInstances)
    }

    if (vipEnabled && vipPhysicalQty > 0) {
      const [vipPhysOrder] = await db
        .insert(bandTicketOrders)
        .values({
          eventId: newEvent.id,
          bandId: band?.id || null,
          buyerUserId: viewer.userId,
          buyerEmail: "physical@print.starcast.online",
          buyerName: "VIP Physical Pre-Sale Pass",
          ticketTier: "vip",
          quantity: vipPhysicalQty,
          unitPriceCents: vipPriceCents,
          totalCents: vipPriceCents * vipPhysicalQty,
          platformFeeCents: 0,
          stripeSessionId: "physical-print",
          status: "paid",
        })
        .returning()

      const vipPhysInstances = []
      for (let i = 0; i < vipPhysicalQty; i++) {
        vipPhysInstances.push({
          orderId: vipPhysOrder.id,
          eventId: newEvent.id,
          bandId: band?.id || null,
          ticketNumber: nextTicketNumber++,
          ticketTier: "vip" as const,
          qrToken: crypto.randomUUID(),
          holderName: "VIP Physical Pre-Sale Pass",
          holderEmail: "physical@print.starcast.online",
          status: "valid" as const,
        })
      }
      await db.insert(bandTicketInstances).values(vipPhysInstances)
    }

    revalidatePath("/portal")
    revalidatePath("/tickets")
    revalidatePath("/tickets/seller-central")
    if (band?.slug) revalidatePath(`/bands/${band.slug}`)

    return {
      success: true,
      event: newEvent,
      physicalTicketsCount: physicalQty + vipPhysicalQty,
    }
  } catch (err: any) {
    console.error("createBandEvent error:", err)
    return { success: false, error: err?.message || "Failed to post ticket event" }
  }
}

/** Update an existing event (creator or admin; price locks once any ticket is sold) */
export async function updateBandEvent(eventId: string, input: UpdateEventInput) {
  try {
    const viewer = await requireViewer()
    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null

    if (!isEventOwner(event, band, viewer.userId) && !viewer.isAdmin) {
      return { success: false, error: "Only the creator of this ticket or an admin can edit it." }
    }

    // Check if any ticket has already been purchased/claimed for this event
    const [{ count: issuedCount }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(bandTicketInstances)
      .where(
        and(
          eq(bandTicketInstances.eventId, eventId),
          sql`${bandTicketInstances.status} != 'cancelled'`
        )
      )

    const soldCount = Math.max(issuedCount || 0, event.totalInventory - event.remainingInventory)
    const hasSoldTickets = soldCount > 0

    const nextPriceCents =
      input.priceCents !== undefined && Number.isFinite(Number(input.priceCents))
        ? Math.max(0, Math.round(Number(input.priceCents)))
        : event.priceCents

    if (nextPriceCents > 0 && nextPriceCents < 50) {
      return {
        success: false,
        error: "Ticket price must be Free ($0.00) or at least $0.50 USD.",
      }
    }
    if (nextPriceCents > 5000) {
      return {
        success: false,
        error: "Ticket price cannot exceed $50.00 USD.",
      }
    }

    if (hasSoldTickets && nextPriceCents !== event.priceCents) {
      return {
        success: false,
        error: "Ticket price is locked and cannot be edited after someone has purchased a ticket.",
      }
    }

    let eventDate = event.eventDate
    let eventEndDate = resolveEventEndDate(event.eventDate, event.eventEndDate)
    let escrowReleaseDate = event.escrowReleaseDate

    if (input.eventDate) {
      const parsed = new Date(input.eventDate)
      if (!isNaN(parsed.getTime())) {
        eventDate = parsed
      }
    }

    if (input.eventEndDate) {
      const parsedEnd = new Date(input.eventEndDate)
      if (!isNaN(parsedEnd.getTime())) {
        if (parsedEnd.getTime() < eventDate.getTime()) {
          return { success: false, error: "Event end date & time must be after the start date & time." }
        }
        eventEndDate = parsedEnd
      }
    } else if (input.eventDate) {
      eventEndDate = resolveEventEndDate(eventDate, undefined)
    }

    if (input.eventDate || input.eventEndDate || !escrowReleaseDate) {
      const candidateReleaseDate = new Date(eventEndDate.getTime() + 24 * 60 * 60 * 1000)
      // Security: Prevent sellers from backdating an event with sold tickets to trigger premature escrow payout!
      if (!viewer.isAdmin && hasSoldTickets) {
        if (eventEndDate.getTime() < Date.now()) {
          return {
            success: false,
            error: "Cannot move an event with sold tickets to a past date/time. Contact StarCast Admin if you need assistance.",
          }
        }
        if (escrowReleaseDate && candidateReleaseDate.getTime() < escrowReleaseDate.getTime()) {
          return {
            success: false,
            error: "Cannot move the event end time earlier once tickets have been sold (escrow hold protection).",
          }
        }
      }
      escrowReleaseDate = candidateReleaseDate
    }

    // If total inventory changed, ensure it never drops below already-sold tickets
    const generalSoldCount = Math.max(0, event.totalInventory - event.remainingInventory)
    let remainingInventory = event.remainingInventory
    let totalInventory = event.totalInventory
    if (
      input.totalInventory !== undefined &&
      Number.isFinite(Number(input.totalInventory)) &&
      Math.floor(Number(input.totalInventory)) !== event.totalInventory
    ) {
      totalInventory = Math.max(
        Math.max(1, generalSoldCount),
        Math.min(50000, Math.floor(Number(input.totalInventory)))
      )
      remainingInventory = Math.max(0, totalInventory - generalSoldCount)
    }

    // Admin-only VIP tier updates
    let vipEnabled = event.vipEnabled
    let vipPriceCents = event.vipPriceCents
    let vipTotalInventory = event.vipTotalInventory
    let vipRemainingInventory = event.vipRemainingInventory
    let vipTableBarService = event.vipTableBarService
    let vipFoodService = event.vipFoodService
    let vipPerksNote = event.vipPerksNote

    if (viewer.isAdmin) {
      const vipSoldCount = Math.max(0, event.vipTotalInventory - event.vipRemainingInventory)
      if (input.vipEnabled !== undefined) {
        if (!input.vipEnabled && vipSoldCount > 0) {
          return {
            success: false,
            error: "Cannot disable VIP tier after VIP tickets have already been sold.",
          }
        }
        vipEnabled = Boolean(input.vipEnabled)
      }
      if (vipEnabled) {
        if (input.vipPriceCents !== undefined) {
          const candidateVipPrice = Math.max(0, Math.round(input.vipPriceCents))
          if (candidateVipPrice > 0 && candidateVipPrice < 50) {
            return {
              success: false,
              error: "VIP ticket price must be Free ($0.00) or at least $0.50 USD.",
            }
          }
          if (candidateVipPrice > 5000) {
            return {
              success: false,
              error: "VIP ticket price cannot exceed $50.00 USD.",
            }
          }
          if (vipSoldCount > 0 && candidateVipPrice !== event.vipPriceCents) {
            return {
              success: false,
              error: "VIP ticket price is locked after a VIP ticket has been sold.",
            }
          }
          vipPriceCents = candidateVipPrice
        }
        if (input.vipTotalInventory !== undefined) {
          vipTotalInventory = Math.max(Math.max(1, vipSoldCount), Math.floor(input.vipTotalInventory))
          vipRemainingInventory = Math.max(0, vipTotalInventory - vipSoldCount)
        } else if (vipTotalInventory === 0) {
          vipTotalInventory = 10
          vipRemainingInventory = 10
        }
        if (input.vipTableBarService !== undefined) {
          vipTableBarService = Boolean(input.vipTableBarService)
        }
        if (input.vipFoodService !== undefined) {
          vipFoodService = Boolean(input.vipFoodService)
        }
        if (input.vipPerksNote !== undefined) {
          vipPerksNote = input.vipPerksNote?.trim() || null
        }
      }
    }

    const [updated] = await db
      .update(bandEvents)
      .set({
        title: input.title !== undefined ? input.title.trim() : event.title,
        description: input.description !== undefined ? (input.description.trim() || null) : event.description,
        organizerName:
          input.organizerName !== undefined
            ? input.organizerName.trim() || event.organizerName
            : event.organizerName,
        venueName: input.venueName !== undefined ? input.venueName.trim() : event.venueName,
        venueAddress: input.venueAddress !== undefined ? (input.venueAddress.trim() || null) : event.venueAddress,
        eventDate,
        eventEndDate,
        doorsOpenTime: input.doorsOpenTime !== undefined ? input.doorsOpenTime : event.doorsOpenTime,
        startTime:
          input.eventDate && eventDate.getTime() !== event.eventDate.getTime() && (!input.startTime || input.startTime === event.startTime)
            ? formatCentralTimeShort(eventDate)
            : input.startTime !== undefined
              ? input.startTime
              : event.startTime,
        priceCents: nextPriceCents,
        totalInventory,
        remainingInventory,
        vipEnabled,
        vipPriceCents,
        vipTotalInventory,
        vipRemainingInventory,
        vipTableBarService,
        vipFoodService,
        vipPerksNote,
        ageRestriction: input.ageRestriction !== undefined ? input.ageRestriction : event.ageRestriction,
        flyerUrl: input.flyerUrl !== undefined ? (input.flyerUrl?.trim() || null) : event.flyerUrl,
        recurrenceFrequency:
          viewer.isAdmin && input.recurrenceFrequency !== undefined
            ? ["weekly", "monthly", "yearly"].includes(input.recurrenceFrequency)
              ? input.recurrenceFrequency
              : null
            : event.recurrenceFrequency,
        recurrenceSeriesId:
          viewer.isAdmin && input.recurrenceFrequency !== undefined
            ? ["weekly", "monthly", "yearly"].includes(input.recurrenceFrequency)
              ? event.recurrenceSeriesId || event.id
              : null
            : event.recurrenceSeriesId,
        customLinks:
          input.customLinks !== undefined ? sanitizeEventLinks(input.customLinks) : event.customLinks,
        status:
          viewer.isAdmin && input.status
            ? input.status
            : viewer.isAdmin &&
                input.recurrenceFrequency !== undefined &&
                ["weekly", "monthly", "yearly"].includes(input.recurrenceFrequency) &&
                event.status === "pending_approval"
              ? remainingInventory > 0 || (vipEnabled && vipRemainingInventory > 0)
                ? "active"
                : "sold_out"
              : !viewer.isAdmin && event.status === "rejected"
                ? "pending_approval"
                : event.status === "sold_out" && (remainingInventory > 0 || (vipEnabled && vipRemainingInventory > 0))
                  ? "active"
                  : event.status,
        escrowReleaseDate,
        updatedAt: new Date(),
      })
      .where(eq(bandEvents.id, eventId))
      .returning()

    revalidatePath("/portal")
    revalidatePath(`/portal/events/${eventId}`)
    revalidatePath(`/events/${eventId}`)
    revalidatePath("/tickets")
    revalidatePath("/tickets/seller-central")
    if (band?.slug) revalidatePath(`/bands/${band.slug}`)

    return { success: true, event: updated }
  } catch (err: any) {
    console.error("updateBandEvent error:", err)
    return { success: false, error: err?.message || "Failed to update event" }
  }
}

/** Cancel an event and automatically refund all paid online ticket buyers via Stripe */
export async function cancelBandEvent(eventId: string, reason?: string) {
  try {
    const viewer = await requireViewer()
    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null
    if (!isEventOwner(event, band, viewer.userId) && !viewer.isAdmin) {
      return { success: false, error: "Unauthorized" }
    }
    if (event.escrowStatus === "released") {
      return {
        success: false,
        error: "Cannot cancel an event after ticket payouts have already been disbursed.",
      }
    }

    const paidOrders = await db
      .select()
      .from(bandTicketOrders)
      .where(and(eq(bandTicketOrders.eventId, eventId), eq(bandTicketOrders.status, "paid")))

    const organizerName = band?.name || event.organizerName || "StarCast Event"
    for (const order of paidOrders) {
      if (isNonOnlineOrder(order.stripeSessionId)) {
        continue
      }
      if (order.totalCents > 0) {
        let paymentIntentId = order.stripePaymentIntentId || null
        if (!paymentIntentId && order.stripeSessionId?.startsWith("cs_")) {
          const checkoutSession = await stripe.checkout.sessions.retrieve(order.stripeSessionId)
          if (typeof checkoutSession.payment_intent === "string") {
            paymentIntentId = checkoutSession.payment_intent
          }
        }
        if (!paymentIntentId) {
          return {
            success: false,
            error: `Cannot refund order ${order.id}: missing Stripe payment intent.`,
          }
        }
        try {
          await stripe.refunds.create({
            payment_intent: paymentIntentId,
            amount: order.totalCents,
            reason: "requested_by_customer",
            metadata: { event_id: event.id, order_id: order.id, reason: reason || "event_cancelled" },
          })
        } catch (refundErr: any) {
          if (refundErr?.code !== "charge_already_refunded") {
            return {
              success: false,
              error: `Stripe refund failed for ${order.buyerEmail}: ${refundErr?.message || "Unknown error"}`,
            }
          }
        }
        await db
          .update(bandTicketOrders)
          .set({ status: "refunded", updatedAt: new Date() })
          .where(eq(bandTicketOrders.id, order.id))
      } else {
        await db
          .update(bandTicketOrders)
          .set({ status: "cancelled", updatedAt: new Date() })
          .where(eq(bandTicketOrders.id, order.id))
      }

      if (order.buyerEmail && !order.buyerEmail.endsWith("@door.starcast.online") && !order.buyerEmail.endsWith("@print.starcast.online")) {
        await sendEventCancelledRefundEmail({
          to: order.buyerEmail,
          buyerName: order.buyerName || "Ticket Holder",
          organizerName,
          eventTitle: event.title,
          venueName: event.venueName,
          eventDate: event.eventDate,
          quantity: order.quantity,
          refundAmountCents: order.totalCents,
        })
      }
    }

    await db
      .update(bandEvents)
      .set({
        status: "cancelled",
        escrowStatus: "refunded",
        updatedAt: new Date(),
      })
      .where(eq(bandEvents.id, eventId))

    await db
      .update(bandTicketInstances)
      .set({
        status: "cancelled",
        updatedAt: new Date(),
      })
      .where(eq(bandTicketInstances.eventId, eventId))

    revalidatePath("/portal")
    revalidatePath(`/events/${eventId}`)
    revalidatePath("/tickets")
    revalidatePath("/tickets/seller-central")
    revalidatePath("/admin")
    if (band?.slug) revalidatePath(`/bands/${band.slug}`)

    return { success: true }
  } catch (err: any) {
    console.error("cancelBandEvent error:", err)
    return { success: false, error: err?.message || "Failed to cancel event" }
  }
}

/** Permanently delete an event and automatically refund all paid online ticket buyers via Stripe */
export async function deleteBandEvent(eventId: string) {
  try {
    const viewer = await requireViewer()
    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null

    const isCreator = isEventOwner(event, band, viewer.userId)
    if (!isCreator && !viewer.isAdmin) {
      return { success: false, error: "Unauthorized to delete this event." }
    }

    if (event.escrowStatus === "released" && event.stripeTransferId) {
      return {
        success: false,
        error: "Cannot delete an event after Stripe Connect ticket payouts have already been transferred.",
      }
    }
    if (event.escrowStatus === "released" && !viewer.isAdmin) {
      return {
        success: false,
        error: "Cannot delete an event after ticket payouts have already been disbursed.",
      }
    }

    // Fetch all paid orders for this event so we can issue full refunds before removing the event
    const paidOrders = await db
      .select()
      .from(bandTicketOrders)
      .where(and(eq(bandTicketOrders.eventId, eventId), eq(bandTicketOrders.status, "paid")))

    const organizerName = band?.name || event.organizerName || "StarCast Event"
    let refundedOrdersCount = 0
    let refundedTotalCents = 0
    let cashOrdersCount = 0

    for (const order of paidOrders) {
      if (order.stripeSessionId === "physical-print") {
        continue
      }
      if (order.stripeSessionId === "cash-door" || isDoorCardSession(order.stripeSessionId)) {
        cashOrdersCount += 1
        continue
      }

      // Refund paid online Stripe orders for the exact amount the buyer paid
      if (order.totalCents > 0) {
        let paymentIntentId = order.stripePaymentIntentId || null
        if (!paymentIntentId && order.stripeSessionId) {
          const checkoutSession = await stripe.checkout.sessions.retrieve(order.stripeSessionId)
          if (typeof checkoutSession.payment_intent === "string") {
            paymentIntentId = checkoutSession.payment_intent
          }
        }

        if (!paymentIntentId) {
          return {
            success: false,
            error: `Cannot refund order ${order.id} (${order.buyerEmail}): missing Stripe payment intent. Event was not deleted.`,
          }
        }

        try {
          await stripe.refunds.create({
            payment_intent: paymentIntentId,
            amount: order.totalCents,
            reason: "requested_by_customer",
            metadata: {
              event_id: event.id,
              order_id: order.id,
              reason: "event_deleted",
            },
          })
        } catch (refundErr: any) {
          // If already refunded in Stripe, treat as refunded; otherwise abort before deleting event
          if (refundErr?.code !== "charge_already_refunded") {
            console.error("Stripe refund error during deleteBandEvent:", refundErr)
            return {
              success: false,
              error: `Stripe refund failed for ${order.buyerEmail} ($${(order.totalCents / 100).toFixed(2)}): ${refundErr?.message || "Unknown Stripe error"}. Event was not deleted.`,
            }
          }
        }

        await db
          .update(bandTicketOrders)
          .set({ status: "refunded", updatedAt: new Date() })
          .where(eq(bandTicketOrders.id, order.id))

        refundedOrdersCount += 1
        refundedTotalCents += order.totalCents
      }

      // Notify buyer by email (both paid refunds and free pass cancellations)
      if (order.buyerEmail && order.buyerEmail !== "cash@door.starcast.online") {
        await sendEventCancelledRefundEmail({
          to: order.buyerEmail,
          buyerName: order.buyerName || "Ticket Holder",
          organizerName,
          eventTitle: event.title,
          venueName: event.venueName,
          eventDate: event.eventDate,
          quantity: order.quantity,
          refundAmountCents: order.totalCents,
        })
      }
    }

    // Remove event records cleanly
    await db.delete(bandTicketInstances).where(eq(bandTicketInstances.eventId, eventId))
    await db.delete(bandTicketOrders).where(eq(bandTicketOrders.eventId, eventId))
    await db.delete(bandEventScanners).where(eq(bandEventScanners.eventId, eventId))
    await db.delete(bandEvents).where(eq(bandEvents.id, eventId))

    revalidatePath("/portal")
    revalidatePath("/tickets")
    revalidatePath("/tickets/seller-central")
    revalidatePath("/admin")
    if (band?.slug) revalidatePath(`/bands/${band.slug}`)

    const parts: string[] = [`Deleted "${event.title}".`]
    if (refundedOrdersCount > 0) {
      parts.push(
        `Refunded ${refundedOrdersCount} online order${refundedOrdersCount === 1 ? "" : "s"} totaling $${(refundedTotalCents / 100).toFixed(2)} via Stripe.`
      )
    }
    if (cashOrdersCount > 0) {
      parts.push(
        `${cashOrdersCount} door cash sale${cashOrdersCount === 1 ? "" : "s"} must be refunded in person.`
      )
    }

    return {
      success: true,
      refundedOrdersCount,
      refundedTotalCents,
      cashOrdersCount,
      message: parts.join(" "),
    }
  } catch (err: any) {
    console.error("deleteBandEvent error:", err)
    return { success: false, error: err?.message || "Failed to delete event" }
  }
}

/** Fetch all events for a specific band (portal view — owner or admin only) */
export async function getBandEvents(bandId: string) {
  try {
    const viewer = await requireViewer()
    const [band] = await db.select().from(bands).where(eq(bands.id, bandId)).limit(1)
    if (!band || (band.ownerUserId !== viewer.userId && !viewer.isAdmin)) {
      return []
    }

    const rows = await db
      .select()
      .from(bandEvents)
      .where(eq(bandEvents.bandId, bandId))
      .orderBy(desc(bandEvents.eventDate))

    return rows
  } catch (err: any) {
    console.error("getBandEvents error:", err)
    return []
  }
}

/** Fetch active upcoming events for public display on a band page */
export async function getPublicBandEvents(bandSlugOrId: string) {
  try {
    await rollForwardRecurringEvents().catch(() => 0)
    // Find band by slug or ID
    const [band] = await db
      .select({ id: bands.id, name: bands.name, slug: bands.slug })
      .from(bands)
      .where(sql`${bands.slug} = ${bandSlugOrId} OR ${bands.id}::text = ${bandSlugOrId}`)
      .limit(1)

    if (!band) return []

    const now = new Date()
    const rows = await db
      .select()
      .from(bandEvents)
      .where(
        and(
          eq(bandEvents.bandId, band.id),
          sql`${bandEvents.status} IN ('active', 'sold_out')`,
          sql`COALESCE(${bandEvents.eventEndDate}, ${bandEvents.eventDate} + interval '1 hour') >= ${now}`
        )
      )
      .orderBy(asc(bandEvents.eventDate))

    return rows.map((ev) => ({
      ...ev,
      bandName: band.name,
      bandSlug: band.slug,
    }))
  } catch (err: any) {
    console.error("getPublicBandEvents error:", err)
    return []
  }
}

/** Fetch single event details (sanitized public fields) */
export async function getBandEventById(eventId: string) {
  try {
    const [event] = await db
      .select({
        event: bandEvents,
        band: {
          id: bands.id,
          name: bands.name,
          slug: bands.slug,
          logoUrl: bands.logoUrl,
          type: bands.type,
        },
      })
      .from(bandEvents)
      .leftJoin(bands, eq(bands.id, bandEvents.bandId))
      .where(eq(bandEvents.id, eventId))
      .limit(1)

    if (!event || event.event.status === "pending_approval" || event.event.status === "rejected") {
      return null
    }

    const { stripeTransferId: _st, platformTransferId: _pt, ownerUserId: _ou, ...publicEvent } = event.event
    return {
      ...publicEvent,
      band: event.band,
    }
  } catch (err: any) {
    console.error("getBandEventById error:", err)
    return null
  }
}

// ---------------------------------------------------------------------------
// 3. Ticket Instances, Printable Ticket Data & Door Scanner
// ---------------------------------------------------------------------------

/** Get printable ticket data by its unique QR verification token (redacts internal Stripe IDs & masks email) */
export async function getTicketByToken(qrToken: string) {
  try {
    const rows = await db
      .select({
        instance: bandTicketInstances,
        event: bandEvents,
        band: {
          id: bands.id,
          name: bands.name,
          slug: bands.slug,
          logoUrl: bands.logoUrl,
          type: bands.type,
        },
        order: bandTicketOrders,
      })
      .from(bandTicketInstances)
      .innerJoin(bandEvents, eq(bandEvents.id, bandTicketInstances.eventId))
      .leftJoin(bands, eq(bands.id, bandTicketInstances.bandId))
      .innerJoin(bandTicketOrders, eq(bandTicketOrders.id, bandTicketInstances.orderId))
      .where(eq(bandTicketInstances.qrToken, qrToken))
      .limit(1)

    if (rows.length === 0) return null
    const row = rows[0]

    // Fetch all passes from the same order so multi-ticket guest buyers can view/print every pass without needing an account
    const siblingRows = await db
      .select({
        id: bandTicketInstances.id,
        ticketNumber: bandTicketInstances.ticketNumber,
        qrToken: bandTicketInstances.qrToken,
        ticketTier: bandTicketInstances.ticketTier,
        status: bandTicketInstances.status,
      })
      .from(bandTicketInstances)
      .where(eq(bandTicketInstances.orderId, row.order.id))
      .orderBy(asc(bandTicketInstances.ticketNumber))

    const { stripeTransferId: _st, platformTransferId: _pt, ownerUserId: _ou, ...safeEvent } = row.event
    return {
      instance: {
        ...row.instance,
        holderEmail: maskEmailForPublicDisplay(row.instance.holderEmail),
      },
      siblingTickets: siblingRows,
      event: safeEvent,
      order: {
        id: row.order.id,
        ticketTier: row.order.ticketTier,
        quantity: row.order.quantity,
        unitPriceCents: row.order.unitPriceCents,
        totalCents: row.order.totalCents,
        status: row.order.status,
        createdAt: row.order.createdAt,
      },
      band: row.band || {
        id: "",
        name: row.event.organizerName || "StarCast Event",
        slug: null,
        logoUrl: null,
        type: "event",
      },
    }
  } catch (err: any) {
    console.error("getTicketByToken error:", err)
    return null
  }
}

/** Fetch attendee guestlist and check-in statuses for a band's event (Door Check-In) */
export async function getEventTicketGuestlist(eventId: string) {
  try {
    const viewer = await requireViewer()
    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null
    if (!isEventOwner(event, band, viewer.userId) && !viewer.isAdmin) {
      return { success: false, error: "Unauthorized" }
    }

    const tickets = await db
      .select({
        id: bandTicketInstances.id,
        ticketNumber: bandTicketInstances.ticketNumber,
        qrToken: bandTicketInstances.qrToken,
        holderName: bandTicketInstances.holderName,
        holderEmail: bandTicketInstances.holderEmail,
        status: bandTicketInstances.status,
        checkedInAt: bandTicketInstances.checkedInAt,
        createdAt: bandTicketInstances.createdAt,
      })
      .from(bandTicketInstances)
      .where(eq(bandTicketInstances.eventId, eventId))
      .orderBy(asc(bandTicketInstances.ticketNumber))

    return {
      success: true,
      event,
      tickets,
      totalSold: tickets.length,
      checkedInCount: tickets.filter((t) => t.status === "checked_in").length,
    }
  } catch (err: any) {
    console.error("getEventTicketGuestlist error:", err)
    return { success: false, error: err?.message || "Failed to load guest list" }
  }
}

/** Check if a user is assigned as a door scanner for a specific event */
export async function isAssignedEventScanner(eventId: string, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: bandEventScanners.id })
    .from(bandEventScanners)
    .where(and(eq(bandEventScanners.eventId, eventId), eq(bandEventScanners.userId, userId)))
    .limit(1)
  return Boolean(row)
}

/** Add a registered StarCast user as a door scanner for an event by email (creator or admin only) */
export async function addEventScannerByEmail(eventId: string, email: string) {
  try {
    const viewer = await requireViewer()
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !/^[^\s@%_]+@[^\s@%_]+\.[^\s@%_]+$/.test(cleanEmail)) {
      return { success: false, error: "Please enter a valid email address." }
    }

    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null
    if (!isEventOwner(event, band, viewer.userId) && !viewer.isAdmin) {
      return { success: false, error: "Only the event creator or an admin can add scanners." }
    }

    const [registeredUser] = await db
      .select({ id: user.id, email: user.email, name: user.name })
      .from(user)
      .where(sql`lower(${user.email}) = ${cleanEmail}`)
      .limit(1)

    if (!registeredUser) {
      return {
        success: false,
        error: "No registered StarCast user found with that email. They must sign up first.",
      }
    }

    const existing = await db
      .select()
      .from(bandEventScanners)
      .where(and(eq(bandEventScanners.eventId, eventId), eq(bandEventScanners.userId, registeredUser.id)))
      .limit(1)

    if (existing.length > 0) {
      return { success: false, error: "This user is already a scanner for this event." }
    }

    const [inserted] = await db
      .insert(bandEventScanners)
      .values({
        eventId,
        userId: registeredUser.id,
        email: registeredUser.email.toLowerCase(),
        addedByUserId: viewer.userId,
      })
      .returning()

    revalidatePath(`/portal/events/${eventId}`)
    return { success: true, scanner: { ...inserted, name: registeredUser.name } }
  } catch (err: any) {
    console.error("addEventScannerByEmail error:", err)
    return { success: false, error: err?.message || "Failed to add scanner" }
  }
}

/** Remove a door scanner from an event (creator or admin only) */
export async function removeEventScanner(eventId: string, scannerId: string) {
  try {
    const viewer = await requireViewer()
    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null
    if (!isEventOwner(event, band, viewer.userId) && !viewer.isAdmin) {
      return { success: false, error: "Unauthorized" }
    }

    await db
      .delete(bandEventScanners)
      .where(and(eq(bandEventScanners.id, scannerId), eq(bandEventScanners.eventId, eventId)))

    revalidatePath(`/portal/events/${eventId}`)
    return { success: true }
  } catch (err: any) {
    console.error("removeEventScanner error:", err)
    return { success: false, error: err?.message || "Failed to remove scanner" }
  }
}

/** Seller Event Page & Scanner data: returns event, band, and all issued ticket instances */
export async function getEventScannerData(eventId: string) {
  try {
    const viewer = await requireViewer()
    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null

    const isCreator = isEventOwner(event, band, viewer.userId)
    const isAssigned = await isAssignedEventScanner(eventId, viewer.userId)
    if (!isCreator && !viewer.isAdmin && !isAssigned) {
      return { success: false, error: "Forbidden: Not authorized to manage or scan for this event" }
    }

    const fallbackBand = band || {
      id: "",
      name: event.organizerName || "StarCast Event",
      slug: null,
      logoUrl: null,
      ownerUserId: event.ownerUserId || "",
    }

    const canEdit = isCreator || viewer.isAdmin
    const canManageScanners = isCreator || viewer.isAdmin
    const isScannerOnly = isAssigned && !isCreator && !viewer.isAdmin

    // Reconcile any recently paid in-person door card Stripe checkouts before loading guest list & door totals
    try {
      const pendingDoorCardOrders = await db
        .select({ stripeSessionId: bandTicketOrders.stripeSessionId })
        .from(bandTicketOrders)
        .where(
          and(
            eq(bandTicketOrders.eventId, eventId),
            eq(bandTicketOrders.status, "pending"),
            sql`${bandTicketOrders.stripeSessionId} LIKE 'card-door:cs_%'`
          )
        )
        .limit(6)
      for (const p of pendingDoorCardOrders) {
        if (p.stripeSessionId) {
          await verifyAndFulfillDoorCardSale(p.stripeSessionId, { skipRevalidate: true }).catch(() => {})
        }
      }
    } catch {
      // Non-fatal reconciliation
    }

    const currentInstances = await db
      .select()
      .from(bandTicketInstances)
      .where(eq(bandTicketInstances.eventId, eventId))
      .orderBy(asc(bandTicketInstances.ticketNumber))

    // For repeating events, also include unused ('valid') flex tickets from other weeks in the same
    // series (plus any flex tickets already redeemed at THIS week's door) so door staff can look up
    // or check in rollover guests by name as well as by QR scan.
    let flexRolloverInstances: Array<typeof bandTicketInstances.$inferSelect & { isFlexRollover?: boolean; sourceEventDate?: Date | null }> = []
    if (event.recurrenceSeriesId) {
      const siblingEvents = await db
        .select({ id: bandEvents.id, eventDate: bandEvents.eventDate })
        .from(bandEvents)
        .where(
          and(
            eq(bandEvents.recurrenceSeriesId, event.recurrenceSeriesId),
            sql`${bandEvents.id} != ${eventId}`
          )
        )
      if (siblingEvents.length > 0) {
        const siblingIds = siblingEvents.map((s) => s.id)
        const siblingDateMap = new Map(siblingEvents.map((s) => [s.id, s.eventDate]))
        const siblingTickets = await db
          .select()
          .from(bandTicketInstances)
          .where(
            and(
              inArray(bandTicketInstances.eventId, siblingIds),
              or(
                eq(bandTicketInstances.status, "valid"),
                eq(bandTicketInstances.redeemedEventId, eventId)
              )
            )
          )
          .orderBy(desc(bandTicketInstances.createdAt))

        flexRolloverInstances = siblingTickets.map((t) => ({
          ...t,
          isFlexRollover: true,
          sourceEventDate: t.intendedEventDate || siblingDateMap.get(t.eventId) || null,
        }))
      }
    }

    const rawInstances = [
      ...currentInstances.map((t) => ({
        ...t,
        isFlexRollover: false,
        sourceEventDate: t.intendedEventDate || event.eventDate,
      })),
      ...flexRolloverInstances,
    ]

    // Security: Door-only helpers never receive raw QR tokens or unmasked attendee emails
    const instances = isScannerOnly
      ? rawInstances.map((inst) => ({
          ...inst,
          qrToken: "",
          holderEmail: maskEmailForPublicDisplay(inst.holderEmail),
        }))
      : rawInstances

    let scanners: Array<{ id: string; userId: string; email: string; name: string | null; createdAt: Date }> = []
    if (canManageScanners) {
      const scannerRows = await db
        .select({
          id: bandEventScanners.id,
          userId: bandEventScanners.userId,
          email: bandEventScanners.email,
          name: user.name,
          createdAt: bandEventScanners.createdAt,
        })
        .from(bandEventScanners)
        .leftJoin(user, eq(user.id, bandEventScanners.userId))
        .where(eq(bandEventScanners.eventId, eventId))
        .orderBy(asc(bandEventScanners.createdAt))
      scanners = scannerRows
    }

    const rawDoorOrders = await db
      .select({
        id: bandTicketOrders.id,
        buyerName: bandTicketOrders.buyerName,
        quantity: bandTicketOrders.quantity,
        unitPriceCents: bandTicketOrders.unitPriceCents,
        totalCents: bandTicketOrders.totalCents,
        stripeSessionId: bandTicketOrders.stripeSessionId,
        createdAt: bandTicketOrders.createdAt,
      })
      .from(bandTicketOrders)
      .where(
        and(
          eq(bandTicketOrders.eventId, eventId),
          eq(bandTicketOrders.status, "paid"),
          sql`(${bandTicketOrders.stripeSessionId} = 'cash-door' OR ${bandTicketOrders.stripeSessionId} = 'card-door' OR ${bandTicketOrders.stripeSessionId} LIKE 'card-door:%')`
        )
      )
      .orderBy(desc(bandTicketOrders.createdAt))

    const doorOrders = rawDoorOrders.map((o) => ({
      id: o.id,
      buyerName: o.buyerName,
      quantity: o.quantity,
      unitPriceCents: o.unitPriceCents,
      totalCents: o.totalCents,
      paymentMethod: isDoorCardSession(o.stripeSessionId) ? ("in_person_card" as const) : ("cash" as const),
      createdAt: o.createdAt,
    }))

    const cashOnlyOrders = doorOrders.filter((o) => o.paymentMethod === "cash")
    const cardOnlyOrders = doorOrders.filter((o) => o.paymentMethod === "in_person_card")

    const cashTicketsCount = cashOnlyOrders.reduce((sum, o) => sum + (o.quantity || 0), 0)
    const cashTotalCents = cashOnlyOrders.reduce((sum, o) => sum + (o.totalCents || 0), 0)
    const cardTicketsCount = cardOnlyOrders.reduce((sum, o) => sum + (o.quantity || 0), 0)
    const cardTotalCents = cardOnlyOrders.reduce((sum, o) => sum + (o.totalCents || 0), 0)
    const inPersonTicketsCount = cashTicketsCount + cardTicketsCount
    const inPersonTotalCents = cashTotalCents + cardTotalCents

    return {
      success: true,
      event,
      band: fallbackBand,
      instances,
      canEdit,
      canManageScanners,
      isAdmin: viewer.isAdmin,
      isScannerOnly,
      scanners,
      cashSales: isScannerOnly
        ? {
            ticketsCount: cashTicketsCount,
            totalCents: 0,
            cardTicketsCount,
            cardTotalCents: 0,
            inPersonTicketsCount,
            inPersonTotalCents: 0,
            orders: [],
          }
        : {
            ticketsCount: cashTicketsCount,
            totalCents: cashTotalCents,
            cardTicketsCount,
            cardTotalCents,
            inPersonTicketsCount,
            inPersonTotalCents,
            orders: doorOrders,
          },
    }
  } catch (err: any) {
    console.error("getEventScannerData error:", err)
    return { success: false, error: err?.message || "Failed to load event scanner data" }
  }
}

/** Door Check-In: check in a fan via QR code token, full ticket URL, ticket ID, or ticket # */
export async function checkInTicket(tokenOrId: string, eventId?: string) {
  try {
    const viewer = await requireViewer()

    let cleanToken = tokenOrId.trim()
    if (cleanToken.includes("/tickets/")) {
      const parts = cleanToken.split("/tickets/")
      cleanToken = (parts[1] || "").split(/[?#]/)[0].trim()
    }

    const numericMatch = cleanToken.match(/^#?(\d+)$/)
    const ticketNum = numericMatch ? parseInt(numericMatch[1], 10) : null

    const [ticket] = await db
      .select({
        instance: bandTicketInstances,
        event: bandEvents,
        band: bands,
      })
      .from(bandTicketInstances)
      .innerJoin(bandEvents, eq(bandEvents.id, bandTicketInstances.eventId))
      .leftJoin(bands, eq(bands.id, bandTicketInstances.bandId))
      .where(
        ticketNum !== null && eventId
          ? and(
              eq(bandTicketInstances.eventId, eventId),
              eq(bandTicketInstances.ticketNumber, ticketNum)
            )
          : sql`${bandTicketInstances.qrToken} = ${cleanToken} OR ${bandTicketInstances.id}::text = ${cleanToken}`
      )
      .limit(1)

    if (!ticket) {
      return { success: false, error: "Invalid ticket QR code / token" }
    }

    let isFlexRollover = false
    let scannerEvent: typeof bandEvents.$inferSelect | null = null
    if (eventId && ticket.instance.eventId !== eventId) {
      const [foundScannerEvent] = await db
        .select()
        .from(bandEvents)
        .where(eq(bandEvents.id, eventId))
        .limit(1)
      if (!foundScannerEvent || !isSameRecurringSeries(foundScannerEvent, ticket.event)) {
        return { success: false, error: "Ticket is for a different event!" }
      }
      scannerEvent = foundScannerEvent
      isFlexRollover = true
    }

    const targetEvent = scannerEvent || ticket.event
    const targetBand =
      scannerEvent && scannerEvent.bandId && scannerEvent.bandId !== ticket.band?.id
        ? (await db.select().from(bands).where(eq(bands.id, scannerEvent.bandId)).limit(1))[0] || null
        : ticket.band

    const isAssigned =
      (await isAssignedEventScanner(targetEvent.id, viewer.userId)) ||
      (isFlexRollover ? await isAssignedEventScanner(ticket.event.id, viewer.userId) : false)
    if (
      !isEventOwner(targetEvent, targetBand, viewer.userId) &&
      !isEventOwner(ticket.event, ticket.band, viewer.userId) &&
      !viewer.isAdmin &&
      !isAssigned
    ) {
      return { success: false, error: "Unauthorized to check in tickets for this event" }
    }

    if (
      targetEvent.status === "pending_approval" ||
      targetEvent.status === "cancelled" ||
      ticket.event.status === "cancelled"
    ) {
      return {
        success: false,
        error:
          targetEvent.status === "pending_approval"
            ? "This event is still awaiting StarCast Admin approval and cannot check in tickets yet."
            : "This event has been cancelled and tickets are no longer valid.",
      }
    }

    if (ticket.instance.status === "checked_in") {
      return {
        success: false,
        alreadyCheckedIn: true,
        error: `Ticket #${ticket.instance.ticketNumber} was already scanned & checked in at ${new Date(
          ticket.instance.checkedInAt!
        ).toLocaleTimeString()}!`,
        ticket: ticket.instance,
      }
    }

    if (ticket.instance.status === "cancelled" || ticket.instance.status === "refunded") {
      return {
        success: false,
        error: `This ticket is ${ticket.instance.status} and cannot be used for entry.`,
        ticket: ticket.instance,
      }
    }

    // Atomic check-in guard: only transitions 'valid' -> 'checked_in' so two scanners never both flash green!
    const [updated] = await db
      .update(bandTicketInstances)
      .set({
        status: "checked_in",
        checkedInAt: new Date(),
        checkedInByUserId: viewer.userId,
        redeemedEventId: targetEvent.id,
        updatedAt: new Date(),
      })
      .where(and(eq(bandTicketInstances.id, ticket.instance.id), eq(bandTicketInstances.status, "valid")))
      .returning()

    if (!updated) {
      const [latest] = await db
        .select()
        .from(bandTicketInstances)
        .where(eq(bandTicketInstances.id, ticket.instance.id))
        .limit(1)
      return {
        success: false,
        alreadyCheckedIn: latest?.status === "checked_in",
        error:
          latest?.status === "checked_in" && latest.checkedInAt
            ? `Ticket #${ticket.instance.ticketNumber} was just scanned moments ago at ${new Date(latest.checkedInAt).toLocaleTimeString()}!`
            : `Ticket #${ticket.instance.ticketNumber} is no longer valid.`,
        ticket: latest || ticket.instance,
      }
    }

    revalidatePath("/portal")
    revalidatePath(`/portal/events/${targetEvent.id}`)
    if (isFlexRollover && ticket.event.id !== targetEvent.id) {
      revalidatePath(`/portal/events/${ticket.event.id}`)
    }
    return {
      success: true,
      ticket: updated,
      holderName: ticket.instance.holderName,
      ticketNumber: ticket.instance.ticketNumber,
      ticketTier: (ticket.instance.ticketTier || "general") as "general" | "vip",
      vipTableBarService: targetEvent.vipTableBarService,
      vipFoodService: targetEvent.vipFoodService,
      vipPerksNote: targetEvent.vipPerksNote,
      eventTitle: targetEvent.title,
      isFlexRollover,
      intendedEventDate: ticket.instance.intendedEventDate || ticket.event.eventDate,
    }
  } catch (err: any) {
    console.error("checkInTicket error:", err)
    return { success: false, error: err?.message || "Failed to check in ticket" }
  }
}

/** Record an in-person door ticket sale — either Cash or External Card Terminal (Square/Clover/Tap-to-Pay) — strictly excluded from online ticket sales */
export async function recordDoorCashSale({
  eventId,
  quantity,
  customTotalCents,
  guestName,
  paymentMethod = "cash",
}: {
  eventId: string
  quantity: number
  customTotalCents?: number
  guestName?: string
  paymentMethod?: "cash" | "in_person_card"
}) {
  try {
    const viewer = await requireViewer()
    const qty = Math.max(1, Math.min(50, Math.floor(quantity || 1)))
    const isCard = paymentMethod === "in_person_card"

    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null

    const isCreator = isEventOwner(event, band, viewer.userId)
    const isAssigned = await isAssignedEventScanner(eventId, viewer.userId)
    if (!isCreator && !viewer.isAdmin && !isAssigned) {
      return { success: false, error: "Unauthorized to record door sales for this event" }
    }
    const isScannerOnly = isAssigned && !isCreator && !viewer.isAdmin

    if (event.status !== "active" && event.status !== "sold_out") {
      return {
        success: false,
        error:
          event.status === "pending_approval"
            ? "This event must be approved by StarCast Admin before door sales can be recorded."
            : `Cannot record door sales while event status is ${event.status}.`,
      }
    }

    if (event.remainingInventory < qty) {
      return {
        success: false,
        error:
          event.remainingInventory <= 0
            ? "No remaining tickets left in inventory."
            : `Only ${event.remainingInventory} ticket(s) remaining.`,
      }
    }

    const [updatedEvent] = await db
      .update(bandEvents)
      .set({
        remainingInventory: sql`${bandEvents.remainingInventory} - ${qty}`,
        status: sql`CASE WHEN (${bandEvents.remainingInventory} - ${qty}) <= 0 AND (NOT ${bandEvents.vipEnabled} OR ${bandEvents.vipRemainingInventory} <= 0) THEN 'sold_out' ELSE ${bandEvents.status} END`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(bandEvents.id, event.id),
          sql`${bandEvents.remainingInventory} >= ${qty}`
        )
      )
      .returning()

    if (!updatedEvent) {
      return { success: false, error: "Not enough tickets remaining." }
    }

    const unitPriceCents = event.priceCents || 0
    // Security: Door-only helpers cannot override customTotalCents (e.g. $0) to drain event inventory
    const totalCents =
      !isScannerOnly && customTotalCents !== undefined && Number.isFinite(customTotalCents) && customTotalCents >= 0
        ? Math.round(customTotalCents)
        : unitPriceCents * qty

    const holderLabel = guestName?.trim() || (isCard ? "Door Card Guest" : "Door Cash Guest")
    const doorEmail = isCard ? "card@door.starcast.online" : "cash@door.starcast.online"
    const doorSessionMarker = isCard ? "card-door" : "cash-door"

    const [order] = await db
      .insert(bandTicketOrders)
      .values({
        eventId: event.id,
        bandId: band?.id || null,
        buyerUserId: viewer.userId,
        buyerEmail: doorEmail,
        buyerName: holderLabel,
        quantity: qty,
        unitPriceCents: qty > 0 ? Math.round(totalCents / qty) : unitPriceCents,
        totalCents,
        platformFeeCents: 0,
        stripeSessionId: doorSessionMarker,
        status: "paid",
      })
      .returning()

    const [{ maxNum: baseMaxNum }] = await db
      .select({ maxNum: sql<number>`COALESCE(MAX(${bandTicketInstances.ticketNumber}), 0)::int` })
      .from(bandTicketInstances)
      .where(eq(bandTicketInstances.eventId, event.id))

    const instancesToInsert = []
    for (let i = 0; i < qty; i++) {
      instancesToInsert.push({
        orderId: order.id,
        eventId: event.id,
        bandId: band?.id || null,
        ticketNumber: (baseMaxNum || 0) + i + 1,
        qrToken: crypto.randomUUID(),
        holderName: holderLabel,
        holderEmail: doorEmail,
        status: "checked_in" as const,
        checkedInAt: new Date(),
        checkedInByUserId: viewer.userId,
      })
    }

    await db.insert(bandTicketInstances).values(instancesToInsert)

    revalidatePath(`/portal/events/${eventId}`)
    revalidatePath("/portal")
    revalidatePath(`/events/${eventId}`)
    revalidatePath("/tickets")
    revalidatePath("/tickets/seller-central")

    return {
      success: true,
      order,
      ticketsSold: qty,
      totalCents,
      paymentMethod: isCard ? ("in_person_card" as const) : ("cash" as const),
    }
  } catch (err: any) {
    console.error("recordDoorCashSale error:", err)
    return { success: false, error: err?.message || "Failed to record door sale" }
  }
}

/**
 * Create an In-Person Credit Card Checkout / Walk-Up QR session at the door.
 * - Strictly tagged as `card-door:<cs_id>` (`sale_channel: "in_person_card"`) so it NEVER counts toward Online Ticket Sales.
 * - $0 StarCast platform fee; 100% of net card proceeds transfer directly to the seller's Stripe Connect account immediately upon payment (no 24h online escrow hold).
 */
export async function createDoorCardCheckout({
  eventId,
  quantity,
  customTotalCents,
  guestName,
}: {
  eventId: string
  quantity: number
  customTotalCents?: number
  guestName?: string
}) {
  try {
    const viewer = await requireViewer()
    const qty = Math.max(1, Math.min(50, Math.floor(quantity || 1)))

    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null

    const isCreator = isEventOwner(event, band, viewer.userId)
    const isAssigned = await isAssignedEventScanner(eventId, viewer.userId)
    if (!isCreator && !viewer.isAdmin && !isAssigned) {
      return { success: false, error: "Unauthorized to charge door cards for this event" }
    }
    const isScannerOnly = isAssigned && !isCreator && !viewer.isAdmin

    if (event.status !== "active" && event.status !== "sold_out") {
      return {
        success: false,
        error:
          event.status === "pending_approval"
            ? "This event must be approved by StarCast Admin before door card payments can be accepted."
            : `Cannot accept door card payments while event status is ${event.status}.`,
      }
    }

    if (event.remainingInventory < qty) {
      return {
        success: false,
        error:
          event.remainingInventory <= 0
            ? "No remaining tickets left in inventory."
            : `Only ${event.remainingInventory} ticket(s) remaining.`,
      }
    }

    const unitPriceCents = event.priceCents || 0
    const totalCents =
      !isScannerOnly && customTotalCents !== undefined && Number.isFinite(customTotalCents) && customTotalCents >= 0
        ? Math.round(customTotalCents)
        : unitPriceCents * qty

    if (totalCents < 50) {
      return {
        success: false,
        error:
          totalCents === 0
            ? "Free $0 door entries do not require a card charge — use Log External Card / Cash Sale instead."
            : "Stripe requires a minimum card charge of $0.50 USD.",
      }
    }

    const destinationStripeAccountId = await resolveActiveDestinationStripeAccount(
      band,
      event.ownerUserId || band?.ownerUserId || null
    )
    if (!destinationStripeAccountId) {
      return {
        success: false,
        error:
          "The event organizer must finish connecting Stripe Payouts in Seller Central to charge cards directly in StarCast (or use 'Log Card Reader Sale' for an external Square/Clover terminal).",
      }
    }

    const holderLabel = guestName?.trim() || "Door Card Guest"
    const organizerLabel = band?.name || event.organizerName || "StarCast Event"
    const baseUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_BASE_URL ||
      "https://starcast.online"
    ).replace(/\/$/, "")

    const [pendingOrder] = await db
      .insert(bandTicketOrders)
      .values({
        eventId: event.id,
        bandId: band?.id || null,
        buyerUserId: viewer.userId,
        buyerEmail: "card@door.starcast.online",
        buyerName: holderLabel,
        quantity: qty,
        unitPriceCents: qty > 0 ? Math.round(totalCents / qty) : unitPriceCents,
        totalCents,
        platformFeeCents: 0,
        status: "pending",
      })
      .returning()

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: totalCents,
            product_data: {
              name: `In-Person Door Entry (${qty}x): ${event.title}`,
              description: `${organizerLabel} • ${event.venueName} • Walk-Up Door Card Payment`,
            },
          },
        },
      ],
      metadata: {
        order_id: pendingOrder.id,
        event_id: event.id,
        band_id: band?.id || "",
        quantity: String(qty),
        buyer_name: holderLabel,
        sale_channel: "in_person_card",
      },
      payment_intent_data: {
        metadata: {
          order_id: pendingOrder.id,
          event_id: event.id,
          band_id: band?.id || "",
          quantity: String(qty),
          buyer_name: holderLabel,
          sale_channel: "in_person_card",
        },
      },
      success_url: `${baseUrl}/tickets/door-confirmed?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/tickets/door-confirmed?cancelled=1&event=${event.id}`,
    })

    await db
      .update(bandTicketOrders)
      .set({ stripeSessionId: `card-door:${session.id}` })
      .where(eq(bandTicketOrders.id, pendingOrder.id))

    if (!session.url) {
      return { success: false, error: "Failed to generate Stripe Checkout link." }
    }

    const qrDataUrl = await QRCode.toDataURL(session.url, {
      width: 320,
      margin: 2,
      color: {
        dark: "#090b10",
        light: "#ffffff",
      },
    })

    return {
      success: true,
      orderId: pendingOrder.id,
      sessionId: session.id,
      checkoutUrl: session.url,
      qrDataUrl,
      quantity: qty,
      totalCents,
      guestName: holderLabel,
    }
  } catch (err: any) {
    console.error("createDoorCardCheckout error:", err)
    return { success: false, error: err?.message || "Failed to start in-person card checkout" }
  }
}

/**
 * Verify a paid In-Person Door Card Checkout session, atomically mint checked-in door tickets,
 * and transfer 100% of net card proceeds directly to the seller's Stripe Connect account immediately.
 */
export async function verifyAndFulfillDoorCardSale(
  rawSessionId: string,
  options?: { skipRevalidate?: boolean }
) {
  try {
    const viewer = await getViewerPermissions().catch(() => null)
    const cleanSessionId = (rawSessionId || "").trim().replace(/^card-door:/, "")
    if (!cleanSessionId.startsWith("cs_")) {
      return { success: false, error: "Invalid door card session ID" }
    }

    const session = await stripe.checkout.sessions.retrieve(cleanSessionId)
    if (session.metadata?.sale_channel !== "in_person_card") {
      return { success: false, error: "Not an in-person door card checkout session" }
    }

    const orderId = session.metadata?.order_id
    if (!orderId) return { success: false, error: "Order ID missing from session" }

    const [existingOrder] = await db
      .select()
      .from(bandTicketOrders)
      .where(eq(bandTicketOrders.id, orderId))
      .limit(1)

    if (!existingOrder) return { success: false, error: "Door card order not found" }

    const [event] = await db
      .select()
      .from(bandEvents)
      .where(eq(bandEvents.id, existingOrder.eventId))
      .limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null

    const isDoorStaff = Boolean(
      viewer &&
        (isEventOwner(event, band, viewer.userId) ||
          viewer.isAdmin ||
          (await isAssignedEventScanner(event.id, viewer.userId)))
    )

    if (session.payment_status !== "paid") {
      return {
        success: false,
        pending: true,
        paymentStatus: session.payment_status,
      }
    }

    if (existingOrder.status !== "pending" && existingOrder.status !== "paid") {
      return {
        success: false,
        error: `Door card order status is ${existingOrder.status}.`,
      }
    }

    const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : null

    const txOutcome = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${existingOrder.eventId}))`)

      if (existingOrder.status === "paid") {
        const instances = await tx
          .select()
          .from(bandTicketInstances)
          .where(eq(bandTicketInstances.orderId, existingOrder.id))
        return { alreadyFulfilled: true as const, instances, soldOutOverflow: false }
      }

      const [claimedOrder] = await tx
        .update(bandTicketOrders)
        .set({
          status: "paid",
          stripeSessionId: `card-door:${cleanSessionId}`,
          stripePaymentIntentId: paymentIntentId,
          updatedAt: new Date(),
        })
        .where(and(eq(bandTicketOrders.id, existingOrder.id), eq(bandTicketOrders.status, "pending")))
        .returning()

      if (!claimedOrder) {
        const instances = await tx
          .select()
          .from(bandTicketInstances)
          .where(eq(bandTicketInstances.orderId, existingOrder.id))
        return { alreadyFulfilled: true as const, instances, soldOutOverflow: false }
      }

      const [currentEvent] = await tx
        .select()
        .from(bandEvents)
        .where(eq(bandEvents.id, claimedOrder.eventId))
        .limit(1)

      if (!currentEvent || currentEvent.status === "cancelled" || currentEvent.remainingInventory < claimedOrder.quantity) {
        await tx
          .update(bandTicketOrders)
          .set({ status: "refunded", updatedAt: new Date() })
          .where(eq(bandTicketOrders.id, claimedOrder.id))
        return { alreadyFulfilled: false as const, instances: [], soldOutOverflow: true }
      }

      await tx
        .update(bandEvents)
        .set({
          remainingInventory: sql`${bandEvents.remainingInventory} - ${claimedOrder.quantity}`,
          status: sql`CASE WHEN (${bandEvents.remainingInventory} - ${claimedOrder.quantity}) <= 0 AND (NOT ${bandEvents.vipEnabled} OR ${bandEvents.vipRemainingInventory} <= 0) THEN 'sold_out' ELSE ${bandEvents.status} END`,
          updatedAt: new Date(),
        })
        .where(eq(bandEvents.id, claimedOrder.eventId))

      const [{ maxNum }] = await tx
        .select({ maxNum: sql<number>`COALESCE(MAX(${bandTicketInstances.ticketNumber}), 0)::int` })
        .from(bandTicketInstances)
        .where(eq(bandTicketInstances.eventId, claimedOrder.eventId))

      const instancesToInsert = []
      for (let i = 0; i < claimedOrder.quantity; i++) {
        instancesToInsert.push({
          orderId: claimedOrder.id,
          eventId: claimedOrder.eventId,
          bandId: claimedOrder.bandId,
          ticketNumber: (maxNum || 0) + i + 1,
          qrToken: crypto.randomUUID(),
          holderName: claimedOrder.buyerName || "Door Card Guest",
          holderEmail: "card@door.starcast.online",
          status: "checked_in" as const,
          checkedInAt: new Date(),
          checkedInByUserId: viewer?.userId || existingOrder.buyerUserId || null,
        })
      }

      const inserted = await tx.insert(bandTicketInstances).values(instancesToInsert).returning()
      return { alreadyFulfilled: false as const, instances: inserted, soldOutOverflow: false }
    })

    if (txOutcome.soldOutOverflow) {
      if (paymentIntentId) {
        await stripe.refunds
          .create({
            payment_intent: paymentIntentId,
            reason: "requested_by_customer",
            metadata: { order_id: existingOrder.id, reason: "door_sold_out_race" },
          })
          .catch((e) => console.error("Auto-refund door card race error:", e))
      }
      return {
        success: false,
        error: "Event capacity was just reached — this card payment has been automatically refunded.",
      }
    }

    // Immediate direct payout to seller's Stripe Connect account ($0 StarCast fee, bypasses 24h online escrow)
    if (paymentIntentId && existingOrder.totalCents > 0) {
      try {
        const destinationStripeAccountId = await resolveActiveDestinationStripeAccount(
          band,
          event.ownerUserId || band?.ownerUserId || null
        )
        if (destinationStripeAccountId) {
          const pi = await stripe.paymentIntents.retrieve(paymentIntentId, {
            expand: ["latest_charge.balance_transaction"],
          })
          const latestCharge = pi.latest_charge as any
          let chargeId: string | null = null
          let chargeNetAfterStripeFee: number | null = null

          if (latestCharge && typeof latestCharge === "object") {
            chargeId = latestCharge.id || null
            const bt = latestCharge.balance_transaction
            if (bt && typeof bt === "object" && typeof bt.net === "number") {
              chargeNetAfterStripeFee = bt.net
            }
          } else if (typeof latestCharge === "string") {
            chargeId = latestCharge
          }

          const transferAmount =
            chargeNetAfterStripeFee !== null && chargeNetAfterStripeFee > 0
              ? chargeNetAfterStripeFee
              : Math.max(0, existingOrder.totalCents - (Math.round(existingOrder.totalCents * 0.029) + 30))

          if (transferAmount > 0) {
            await stripe.transfers.create(
              {
                amount: transferAmount,
                currency: "usd",
                destination: destinationStripeAccountId,
                ...(chargeId ? { source_transaction: chargeId } : {}),
                transfer_group: `door_card_${event.id}`,
                description: `In-Person Door Card Sale: ${event.title} (${existingOrder.quantity}x)`,
                metadata: {
                  event_id: event.id,
                  order_id: existingOrder.id,
                  sale_channel: "in_person_card",
                  platform_fee_cents: "0",
                },
              },
              {
                idempotencyKey: `door_card_transfer_${existingOrder.id}`,
              }
            )
          }
        }
      } catch (transferErr) {
        console.warn("Door card immediate transfer note:", transferErr)
      }
    }

    if (!options?.skipRevalidate) {
      revalidatePath(`/portal/events/${event.id}`)
      revalidatePath("/portal")
      revalidatePath(`/events/${event.id}`)
      revalidatePath("/tickets")
      revalidatePath("/tickets/seller-central")
    }

    return {
      success: true,
      paid: true,
      alreadyFulfilled: txOutcome.alreadyFulfilled,
      orderId: existingOrder.id,
      eventId: event.id,
      eventTitle: event.title,
      venueName: event.venueName,
      organizerName: band?.name || event.organizerName || "StarCast Event",
      quantity: existingOrder.quantity,
      totalCents: existingOrder.totalCents,
      guestName: existingOrder.buyerName || "Door Card Guest",
      firstToken: txOutcome.instances[0]?.qrToken || null,
      isDoorStaff,
      tickets: txOutcome.instances,
    }
  } catch (err: any) {
    console.error("verifyAndFulfillDoorCardSale error:", err)
    return { success: false, error: err?.message || "Failed to verify door card payment" }
  }
}

/** Issue a batch of physical pre-sale tickets with unique scannable QR codes ready to print */
export async function issuePhysicalPrintTickets({
  eventId,
  quantity,
  label,
}: {
  eventId: string
  quantity: number
  label?: string
}) {
  try {
    const viewer = await requireViewer()
    const qty = Math.max(1, Math.min(200, Math.floor(quantity || 1)))

    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null

    const isCreator = isEventOwner(event, band, viewer.userId)
    if (!isCreator && !viewer.isAdmin) {
      return { success: false, error: "Only the event creator or an admin can print physical pre-sale tickets." }
    }

    if (event.status !== "active" && event.status !== "sold_out") {
      return {
        success: false,
        error:
          event.status === "pending_approval"
            ? "This event must be approved by StarCast Admin before physical tickets can be generated or printed."
            : `Cannot generate physical tickets while event status is ${event.status}.`,
      }
    }

    if (event.remainingInventory < qty) {
      return {
        success: false,
        error:
          event.remainingInventory <= 0
            ? "No remaining tickets left in inventory."
            : `Only ${event.remainingInventory} ticket(s) remaining in inventory.`,
      }
    }

    const [updatedEvent] = await db
      .update(bandEvents)
      .set({
        remainingInventory: sql`${bandEvents.remainingInventory} - ${qty}`,
        status: sql`CASE WHEN (${bandEvents.remainingInventory} - ${qty}) <= 0 AND (NOT ${bandEvents.vipEnabled} OR ${bandEvents.vipRemainingInventory} <= 0) THEN 'sold_out' ELSE ${bandEvents.status} END`,
        updatedAt: new Date(),
      })
      .where(
        and(eq(bandEvents.id, event.id), sql`${bandEvents.remainingInventory} >= ${qty}`)
      )
      .returning()

    if (!updatedEvent) {
      return { success: false, error: "Not enough tickets remaining." }
    }

    const unitPriceCents = event.priceCents || 0
    const totalCents = unitPriceCents * qty
    const holderLabel = label?.trim() || "Physical Pre-Sale Ticket"

    const [order] = await db
      .insert(bandTicketOrders)
      .values({
        eventId: event.id,
        bandId: band?.id || null,
        buyerUserId: viewer.userId,
        buyerEmail: "physical@print.starcast.online",
        buyerName: holderLabel,
        quantity: qty,
        unitPriceCents,
        totalCents,
        platformFeeCents: 0,
        stripeSessionId: "physical-print",
        status: "paid",
      })
      .returning()

    const [{ maxNum: baseMaxNum }] = await db
      .select({ maxNum: sql<number>`COALESCE(MAX(${bandTicketInstances.ticketNumber}), 0)::int` })
      .from(bandTicketInstances)
      .where(eq(bandTicketInstances.eventId, event.id))

    const instancesToInsert = []
    for (let i = 0; i < qty; i++) {
      instancesToInsert.push({
        orderId: order.id,
        eventId: event.id,
        bandId: band?.id || null,
        ticketNumber: (baseMaxNum || 0) + i + 1,
        qrToken: crypto.randomUUID(),
        holderName: holderLabel,
        holderEmail: "physical@print.starcast.online",
        status: "valid" as const,
      })
    }

    const createdInstances = await db
      .insert(bandTicketInstances)
      .values(instancesToInsert)
      .returning()

    revalidatePath(`/portal/events/${eventId}`)
    revalidatePath(`/portal/events/${eventId}/print`)
    revalidatePath("/tickets/seller-central")
    revalidatePath(`/events/${eventId}`)
    revalidatePath("/tickets")

    return {
      success: true,
      tickets: createdInstances,
      remainingInventory: updatedEvent.remainingInventory,
    }
  } catch (err: any) {
    console.error("issuePhysicalPrintTickets error:", err)
    return { success: false, error: err?.message || "Failed to generate physical print tickets" }
  }
}

/** Load event and its physical pre-sale + in-person door tickets (Cash & Card) for the printable sheet page */
export async function getEventPrintTicketsData(eventId: string) {
  try {
    const viewer = await requireViewer()
    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null

    const isCreator = isEventOwner(event, band, viewer.userId)
    const isAssigned = await isAssignedEventScanner(eventId, viewer.userId)
    if (!isCreator && !viewer.isAdmin && !isAssigned) {
      return { success: false, error: "Unauthorized to access printable tickets for this event." }
    }
    if (event.status !== "active" && event.status !== "sold_out" && !viewer.isAdmin) {
      return {
        success: false,
        error: "Tickets can only be printed after StarCast Admin approves this event.",
      }
    }

    const canGeneratePhysical = Boolean(isCreator || viewer.isAdmin)
    // Security: Door-only helpers can print already-checked-in door cash/card receipts,
    // but cannot access unused physical pre-sale QR codes.
    const allowedHolderEmails = canGeneratePhysical
      ? [
          "physical@print.starcast.online",
          "cash@door.starcast.online",
          "card@door.starcast.online",
        ]
      : ["cash@door.starcast.online", "card@door.starcast.online"]

    const rows = await db
      .select({
        instance: bandTicketInstances,
        orderUnitPriceCents: bandTicketOrders.unitPriceCents,
        orderStripeSessionId: bandTicketOrders.stripeSessionId,
      })
      .from(bandTicketInstances)
      .leftJoin(bandTicketOrders, eq(bandTicketOrders.id, bandTicketInstances.orderId))
      .where(
        and(
          eq(bandTicketInstances.eventId, eventId),
          inArray(bandTicketInstances.holderEmail, allowedHolderEmails)
        )
      )
      .orderBy(asc(bandTicketInstances.ticketNumber))

    const tickets = rows.map(({ instance, orderUnitPriceCents, orderStripeSessionId }) => {
      const source: "physical_presale" | "door_cash" | "door_card" =
        instance.holderEmail === "card@door.starcast.online" ||
        isDoorCardSession(orderStripeSessionId)
          ? "door_card"
          : instance.holderEmail === "cash@door.starcast.online" ||
              orderStripeSessionId === "cash-door"
            ? "door_cash"
            : "physical_presale"

      return {
        ...instance,
        unitPriceCents:
          typeof orderUnitPriceCents === "number" ? orderUnitPriceCents : event.priceCents,
        source,
      }
    })

    return {
      success: true,
      event,
      organizerName: band?.name || event.organizerName || "StarCast Event",
      canGeneratePhysical,
      tickets,
    }
  } catch (err: any) {
    console.error("getEventPrintTicketsData error:", err)
    return { success: false, error: err?.message || "Failed to load printable tickets" }
  }
}

/** Fetch the signed-in member's full ticket pass list (upcoming + past) and order purchase history */
export async function getMyTicketHistory() {
  try {
    const viewer = await requireViewer()

    const [viewerProfile] = await db
      .select({ email: profiles.email })
      .from(profiles)
      .where(eq(profiles.userId, viewer.userId))
      .limit(1)

    const userEmail = viewerProfile?.email?.trim().toLowerCase() || null

    // Auto-reconcile any recent paid Stripe sessions for this buyer in case they closed their browser before /tickets/success
    try {
      const pendingMatch = [eq(bandTicketOrders.buyerUserId, viewer.userId)]
      if (userEmail) {
        pendingMatch.push(sql`lower(${bandTicketOrders.buyerEmail}) = ${userEmail}`)
      }
      const recentPending = await db
        .select({ stripeSessionId: bandTicketOrders.stripeSessionId })
        .from(bandTicketOrders)
        .where(
          and(
            eq(bandTicketOrders.status, "pending"),
            sql`${bandTicketOrders.stripeSessionId} LIKE 'cs_%'`,
            or(...pendingMatch)
          )
        )
        .limit(5)
      for (const p of recentPending) {
        if (p.stripeSessionId) {
          await verifyAndFulfillTicketOrder(p.stripeSessionId, { skipRevalidate: true }).catch(() => {})
        }
      }
    } catch {
      // Non-fatal background reconciliation
    }

    const instanceMatch = [eq(bandTicketOrders.buyerUserId, viewer.userId)]
    const orderMatch = [eq(bandTicketOrders.buyerUserId, viewer.userId)]
    if (userEmail) {
      instanceMatch.push(sql`lower(${bandTicketInstances.holderEmail}) = ${userEmail}`)
      instanceMatch.push(sql`lower(${bandTicketOrders.buyerEmail}) = ${userEmail}`)
      orderMatch.push(sql`lower(${bandTicketOrders.buyerEmail}) = ${userEmail}`)
    }

    const [ticketRows, orderRows] = await Promise.all([
      db
        .select({
          instance: bandTicketInstances,
          event: bandEvents,
          band: {
            id: bands.id,
            name: bands.name,
            slug: bands.slug,
          },
          order: {
            id: bandTicketOrders.id,
            totalCents: bandTicketOrders.totalCents,
            unitPriceCents: bandTicketOrders.unitPriceCents,
            status: bandTicketOrders.status,
            stripeSessionId: bandTicketOrders.stripeSessionId,
            createdAt: bandTicketOrders.createdAt,
          },
        })
        .from(bandTicketInstances)
        .innerJoin(bandTicketOrders, eq(bandTicketOrders.id, bandTicketInstances.orderId))
        .innerJoin(bandEvents, eq(bandEvents.id, bandTicketInstances.eventId))
        .leftJoin(bands, eq(bands.id, bandTicketInstances.bandId))
        .where(
          and(
            inArray(bandTicketOrders.status, ["paid", "refunded", "cancelled"]),
            sql`${bandTicketOrders.stripeSessionId} IS DISTINCT FROM 'physical-print'`,
            sql`${bandTicketOrders.buyerEmail} NOT LIKE '%@door.starcast.online'`,
            or(...instanceMatch)
          )
        )
        .orderBy(desc(bandTicketInstances.createdAt)),
      db
        .select({
          order: bandTicketOrders,
          event: bandEvents,
          bandName: bands.name,
        })
        .from(bandTicketOrders)
        .innerJoin(bandEvents, eq(bandEvents.id, bandTicketOrders.eventId))
        .leftJoin(bands, eq(bands.id, bandTicketOrders.bandId))
        .where(
          and(
            inArray(bandTicketOrders.status, ["paid", "refunded", "cancelled"]),
            sql`${bandTicketOrders.stripeSessionId} IS DISTINCT FROM 'physical-print'`,
            sql`${bandTicketOrders.buyerEmail} NOT LIKE '%@door.starcast.online'`,
            or(...orderMatch)
          )
        )
        .orderBy(desc(bandTicketOrders.createdAt)),
    ])

    const nowMs = Date.now()

    const tickets = ticketRows.map(({ instance, event, band, order }) => {
      const endDate = resolveEventEndDate(event.eventDate, event.eventEndDate)
      const isEventPast = endDate.getTime() < nowMs || event.status === "past" || event.status === "cancelled"
      const isInactivePass =
        isEventPast ||
        instance.status === "checked_in" ||
        instance.status === "cancelled" ||
        instance.status === "refunded" ||
        order.status === "refunded"

      return {
        id: instance.id,
        orderId: order.id,
        qrToken: instance.qrToken,
        ticketNumber: instance.ticketNumber,
        ticketTier: (instance.ticketTier === "vip" ? "vip" : "general") as "general" | "vip",
        status: instance.status,
        checkedInAt: instance.checkedInAt ? instance.checkedInAt.toISOString() : null,
        purchasedAt: order.createdAt.toISOString(),
        unitPriceCents: order.unitPriceCents ?? event.priceCents ?? 0,
        orderStatus: order.status,
        eventId: event.id,
        eventTitle: event.title,
        organizerName: band?.name || event.organizerName || "StarCast Event",
        venueName: event.venueName,
        eventDate: event.eventDate.toISOString(),
        eventEndDate: endDate.toISOString(),
        startTime: event.startTime || "8:00 PM",
        isPastOrUsed: isInactivePass,
        isEventPast,
      }
    })

    const tokensByOrderId = new Map<string, Array<{ qrToken: string; ticketNumber: number }>>()
    for (const t of tickets) {
      const arr = tokensByOrderId.get(t.orderId) || []
      arr.push({ qrToken: t.qrToken, ticketNumber: t.ticketNumber })
      tokensByOrderId.set(t.orderId, arr)
    }

    const orders = orderRows.map(({ order, event, bandName }) => {
      const endDate = resolveEventEndDate(event.eventDate, event.eventEndDate)
      const paymentType =
        order.stripeSessionId === "cash-door"
          ? "Door Cash"
          : order.totalCents === 0
            ? "Free Reservation"
            : "Stripe Card"
      return {
        id: order.id,
        eventId: event.id,
        eventTitle: event.title,
        organizerName: bandName || event.organizerName || "StarCast Event",
        venueName: event.venueName,
        eventDate: event.eventDate.toISOString(),
        eventEndDate: endDate.toISOString(),
        isEventPast: endDate.getTime() < nowMs,
        ticketTier: (order.ticketTier === "vip" ? "vip" : "general") as "general" | "vip",
        quantity: order.quantity,
        unitPriceCents: order.unitPriceCents,
        totalCents: order.totalCents,
        status: order.status,
        paymentType,
        purchasedAt: order.createdAt.toISOString(),
        passes: (tokensByOrderId.get(order.id) || []).sort((a, b) => a.ticketNumber - b.ticketNumber),
      }
    })

    return {
      success: true,
      tickets,
      orders,
    }
  } catch (err: any) {
    console.error("getMyTicketHistory error:", err)
    return {
      success: false,
      tickets: [],
      orders: [],
    }
  }
}

/** Ticket Seller Central: accessible to all admin-approved ticket sellers (user-level or band-level) AND admins */
export async function getTicketSellerCentralData() {
  try {
    const viewer = await requireViewer()

    const [[viewerProfile], myBands] = await Promise.all([
      db
        .select()
        .from(profiles)
        .where(eq(profiles.userId, viewer.userId))
        .limit(1),
      db
        .select({
          id: bands.id,
          name: bands.name,
          slug: bands.slug,
          ticketingStatus: bands.ticketingStatus,
          stripeAccountId: bands.stripeAccountId,
          stripeAccountStatus: bands.stripeAccountStatus,
        })
        .from(bands)
        .where(eq(bands.ownerUserId, viewer.userId))
        .orderBy(asc(bands.name)),
    ])

    const approvedBands = myBands.filter((b) => b.ticketingStatus === "approved")
    const isUserApproved = viewerProfile?.ticketingStatus === "approved"
    const hasAccess = isUserApproved || approvedBands.length > 0 || viewer.isAdmin

    const defaultOrganizerName =
      viewerProfile?.sellerOrganizerName?.trim() ||
      approvedBands[0]?.name ||
      `${viewerProfile?.firstName || ""} ${viewerProfile?.lastName || ""}`.trim() ||
      ""

    const emptyStripe: SellerStripeStatus = {
      connected: false,
      payoutsEnabled: false,
      detailsSubmitted: false,
      status: "not_connected",
      stripeAccountId: null,
    }

    if (!hasAccess) {
      const hasPendingBand = myBands.some((b) => b.ticketingStatus === "applied")
      const hasRejectedBand = myBands.some((b) => b.ticketingStatus === "rejected")
      const sellerApplicationStatus: "none" | "applied" | "rejected" | "approved" =
        viewerProfile?.ticketingStatus === "applied" || hasPendingBand
          ? "applied"
          : viewerProfile?.ticketingStatus === "rejected" || hasRejectedBand
            ? "rejected"
            : "none"

      return {
        success: true,
        isApprovedSeller: false,
        isAdmin: viewer.isAdmin,
        sellerApplicationStatus,
        sellerApplicationNotes: viewerProfile?.ticketingApplicationNotes || "",
        defaultOrganizerName,
        stripeStatus: emptyStripe,
        myBands,
        approvedBands: [],
        events: [],
        orders: [],
      }
    }

    const stripeStatus = await resolveSellerStripeStatusInternal(viewer.userId)

    const approvedBandIds = approvedBands.map((b) => b.id)

    // Fetch strictly events owned by this user (standalone OR via their own approved bands)
    const eventFilter =
      approvedBandIds.length > 0
        ? or(
            eq(bandEvents.ownerUserId, viewer.userId),
            inArray(bandEvents.bandId, approvedBandIds)
          )
        : eq(bandEvents.ownerUserId, viewer.userId)

    const myEvents = await (async () => {
      await rollForwardRecurringEvents().catch(() => 0)
      return db
        .select()
        .from(bandEvents)
        .where(eventFilter)
        .orderBy(desc(bandEvents.eventDate))
    })()

    const myEventIds = myEvents.map((e) => e.id)

    // Reconcile any recent pending Stripe checkouts (online + in-person door card) on the seller's events before computing financials
    if (myEventIds.length > 0) {
      try {
        const pendingOrders = await db
          .select({ stripeSessionId: bandTicketOrders.stripeSessionId })
          .from(bandTicketOrders)
          .where(
            and(
              inArray(bandTicketOrders.eventId, myEventIds),
              eq(bandTicketOrders.status, "pending"),
              sql`(${bandTicketOrders.stripeSessionId} LIKE 'cs_%' OR ${bandTicketOrders.stripeSessionId} LIKE 'card-door:cs_%')`
            )
          )
          .limit(10)
        for (const p of pendingOrders) {
          if (!p.stripeSessionId) continue
          if (p.stripeSessionId.startsWith("card-door:")) {
            await verifyAndFulfillDoorCardSale(p.stripeSessionId, { skipRevalidate: true }).catch(() => {})
          } else {
            await verifyAndFulfillTicketOrder(p.stripeSessionId, { skipRevalidate: true }).catch(() => {})
          }
        }
      } catch {
        // Non-fatal
      }
    }

    // Exclude unsold 'physical-print' consignment batches so printing paper tickets never inflates cash revenue / Tax CSVs!
    const myOrders =
      myEventIds.length > 0
        ? await db
            .select()
            .from(bandTicketOrders)
            .where(
              and(
                inArray(bandTicketOrders.eventId, myEventIds),
                eq(bandTicketOrders.status, "paid"),
                sql`${bandTicketOrders.stripeSessionId} IS DISTINCT FROM 'physical-print'`
              )
            )
            .orderBy(desc(bandTicketOrders.createdAt))
        : []

    const bandNameMap = new Map(myBands.map((b) => [b.id, b.name]))
    const eventMap = new Map(myEvents.map((e) => [e.id, e]))

    const enrichedOrders = myOrders.map((o) => {
      const ev = eventMap.get(o.eventId)
      const isDoorCard = isDoorCardSession(o.stripeSessionId)
      const isCash = o.stripeSessionId === "cash-door" || o.stripeSessionId === "physical-print"
      return {
        id: o.id,
        eventId: o.eventId,
        eventTitle: ev?.title || "Event",
        venueName: ev?.venueName || "",
        eventDate: ev?.eventDate ? ev.eventDate.toISOString() : null,
        bandId: o.bandId || "standalone",
        bandName: (o.bandId && bandNameMap.get(o.bandId)) || ev?.organizerName || "Standalone Event",
        buyerName: o.buyerName,
        buyerEmail: o.buyerEmail,
        ticketTier: ((o.ticketTier === "vip" ? "vip" : "general") as "general" | "vip"),
        quantity: o.quantity,
        unitPriceCents: o.unitPriceCents,
        totalCents: o.totalCents,
        platformFeeCents: o.platformFeeCents,
        netCents: isDoorCard || isCash ? o.totalCents : Math.max(0, o.totalCents - o.platformFeeCents),
        paymentMethod: isDoorCard
          ? ("in_person_card" as const)
          : isCash
            ? ("cash" as const)
            : ("stripe" as const),
        stripeRef:
          o.stripeSessionId === "physical-print"
            ? "PHYSICAL-PRINT"
            : o.stripeSessionId === "cash-door"
              ? "DOOR-CASH"
              : isDoorCard
                ? "DOOR-CARD"
                : o.stripePaymentIntentId || o.stripeSessionId || "",
        createdAt: o.createdAt.toISOString(),
      }
    })

    // Per-event online Stripe sales & net payout aggregation (strictly excludes cash & in-person door card sales!)
    const onlineStatsByEvent = new Map<string, { grossCents: number; netCents: number }>()
    for (const o of myOrders) {
      if (isNonOnlineOrder(o.stripeSessionId)) continue
      const cur = onlineStatsByEvent.get(o.eventId) || { grossCents: 0, netCents: 0 }
      const fee = o.platformFeeCents > 0 ? o.platformFeeCents : Math.round(o.totalCents * 0.1)
      cur.grossCents += o.totalCents
      cur.netCents += Math.max(0, o.totalCents - fee)
      onlineStatsByEvent.set(o.eventId, cur)
    }

    // Automatically settle any held event escrows whose exact 24h post-event-end release timestamp has arrived
    const now = new Date()
    for (const ev of myEvents) {
      const endRef = resolveEventEndDate(ev.eventDate, ev.eventEndDate)
      const relDate = ev.escrowReleaseDate || new Date(endRef.getTime() + 24 * 60 * 60 * 1000)
      const evOnline = onlineStatsByEvent.get(ev.id)
      if (
        ev.escrowStatus === "held" &&
        ev.status !== "cancelled" &&
        now >= relDate &&
        (evOnline?.netCents || 0) > 0
      ) {
        const res = await executeEscrowReleaseInternal(ev.id, { skipRevalidate: true })
        if (res.success) {
          ev.escrowStatus = "released"
        }
      }
    }

    const enrichedEvents = myEvents.map((ev) => {
      const endRef = resolveEventEndDate(ev.eventDate, ev.eventEndDate)
      const relDate = ev.escrowReleaseDate || new Date(endRef.getTime() + 24 * 60 * 60 * 1000)
      const evOnline = onlineStatsByEvent.get(ev.id) || { grossCents: 0, netCents: 0 }
      return {
        id: ev.id,
        bandId: ev.bandId || "standalone",
        bandName: (ev.bandId && bandNameMap.get(ev.bandId)) || ev.organizerName || "Standalone Event",
        isStandalone: !ev.bandId,
        title: ev.title,
        venueName: ev.venueName,
        eventDate: ev.eventDate.toISOString(),
        eventEndDate: endRef.toISOString(),
        escrowReleaseDate: relDate.toISOString(),
        onlineGrossCents: evOnline.grossCents,
        onlineNetCents: evOnline.netCents,
        priceCents: ev.priceCents,
        totalInventory: ev.totalInventory,
        remainingInventory: ev.remainingInventory,
        vipEnabled: ev.vipEnabled,
        vipPriceCents: ev.vipPriceCents,
        vipTotalInventory: ev.vipTotalInventory,
        vipRemainingInventory: ev.vipRemainingInventory,
        vipTableBarService: ev.vipTableBarService,
        vipFoodService: ev.vipFoodService,
        status: ev.status,
        escrowStatus: ev.escrowStatus,
      }
    })

    return {
      success: true,
      isApprovedSeller: true,
      isAdmin: viewer.isAdmin,
      sellerApplicationStatus: "approved" as const,
      sellerApplicationNotes: viewerProfile?.ticketingApplicationNotes || "",
      defaultOrganizerName,
      stripeStatus,
      myBands,
      approvedBands,
      events: enrichedEvents,
      orders: enrichedOrders,
    }
  } catch (err: any) {
    console.error("getTicketSellerCentralData error:", err)
    return {
      success: false,
      error: err?.message || "Failed to load Ticket Seller Central",
      isApprovedSeller: false,
      isAdmin: false,
      sellerApplicationStatus: "none" as const,
      sellerApplicationNotes: "",
      defaultOrganizerName: "",
      stripeStatus: {
        connected: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
        status: "not_connected" as const,
        stripeAccountId: null,
      },
      myBands: [],
      approvedBands: [],
      events: [],
      orders: [],
    }
  }
}

// ---------------------------------------------------------------------------
// 4. Escrow Payouts & 24h Post-Event Release
// ---------------------------------------------------------------------------

/** Release held ticket escrow payout to the seller's connected Stripe account (Admin only; supports force override) */
export async function releaseEscrowPayout(eventId: string, options?: { force?: boolean }) {
  try {
    await requireAdmin()
    return await executeEscrowReleaseInternal(eventId, { forceEarly: Boolean(options?.force) })
  } catch (err: any) {
    console.error("releaseEscrowPayout error:", err)
    return { success: false, error: err?.message || "Failed to release escrow payout" }
  }
}

/** Admin: release the held StarCast platform fee escrow to the StarCast owner's Stripe account */
export async function releasePlatformFeeEscrow(eventId: string) {
  try {
    await requireAdmin()

    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    if (event.status === "cancelled" || event.escrowStatus !== "released") {
      return {
        success: false,
        error: "Seller escrow must be settled first (and event not cancelled) before disbursing platform fee.",
      }
    }

    if (event.platformEscrowStatus === "released") {
      return { success: false, error: "Platform fee escrow has already been released for this event." }
    }

    const [claimed] = await db
      .update(bandEvents)
      .set({ platformEscrowStatus: "releasing", updatedAt: new Date() })
      .where(and(eq(bandEvents.id, eventId), eq(bandEvents.platformEscrowStatus, "held")))
      .returning({ id: bandEvents.id })

    if (!claimed) {
      return { success: false, error: "Platform fee escrow is already released or processing." }
    }

    const feeCents = event.platformFeeCents || 0
    if (feeCents <= 0) {
      await db
        .update(bandEvents)
        .set({ platformEscrowStatus: "released", updatedAt: new Date() })
        .where(eq(bandEvents.id, eventId))
      return { success: true, message: "No platform fee balance to disburse." }
    }

    const ownerStripeAccountId = process.env.STARCAST_OWNER_STRIPE_ACCOUNT_ID?.trim()
    let transferId: string | null = null

    try {
      if (ownerStripeAccountId) {
        const transfer = await stripe.transfers.create(
          {
            amount: feeCents,
            currency: "usd",
            destination: ownerStripeAccountId,
            description: `StarCast Ticket Platform Fee: ${event.title}`,
            metadata: {
              event_id: event.id,
              kind: "platform_fee_10pct",
            },
          },
          {
            idempotencyKey: `platform_fee_${event.id}`,
          }
        )
        transferId = transfer.id
      }
    } catch (transferErr: any) {
      await db
        .update(bandEvents)
        .set({ platformEscrowStatus: "held", updatedAt: new Date() })
        .where(eq(bandEvents.id, eventId))
      throw transferErr
    }

    await db
      .update(bandEvents)
      .set({
        platformEscrowStatus: "released",
        platformTransferId: transferId,
        updatedAt: new Date(),
      })
      .where(eq(bandEvents.id, eventId))

    revalidatePath("/admin")
    return {
      success: true,
      transferId,
      amountReleasedCents: feeCents,
      message: ownerStripeAccountId
        ? `Disbursed $${(feeCents / 100).toFixed(2)} platform fee to StarCast owner Stripe account.`
        : `Settled $${(feeCents / 100).toFixed(2)} platform fee in StarCast Stripe balance.`,
    }
  } catch (err: any) {
    console.error("releasePlatformFeeEscrow error:", err)
    return { success: false, error: err?.message || "Failed to release platform fee escrow" }
  }
}

/** Admin-guarded sweep action (cron uses sweepMatureTicketEscrowsInternal in lib/escrow-sweep.ts) */
export async function sweepMatureTicketEscrows() {
  await requireAdmin()
  return sweepMatureTicketEscrowsInternal()
}

/** Admin: approve or reject/unpublish an individual ticketed event before tickets can be purchased */
export async function adminReviewTicketEvent(eventId: string, approve: boolean) {
  try {
    await requireAdmin()
    const [event] = await db.select().from(bandEvents).where(eq(bandEvents.id, eventId)).limit(1)
    if (!event) return { success: false, error: "Event not found" }

    const band = event.bandId
      ? (await db.select({ slug: bands.slug }).from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null

    const allExhausted =
      event.remainingInventory <= 0 && (!event.vipEnabled || event.vipRemainingInventory <= 0)
    const nextStatus = approve ? (allExhausted ? "sold_out" : "active") : "rejected"

    const isRecurring =
      event.recurrenceFrequency === "weekly" ||
      event.recurrenceFrequency === "monthly" ||
      event.recurrenceFrequency === "yearly"

    const [updated] = await db
      .update(bandEvents)
      .set({
        status: nextStatus,
        recurrenceSeriesId: isRecurring ? event.recurrenceSeriesId || event.id : event.recurrenceSeriesId,
        updatedAt: new Date(),
      })
      .where(eq(bandEvents.id, eventId))
      .returning()

    // Mass-notify all StarCast users when a new ticketed event is approved and goes live
    if (approve && (nextStatus === "active" || nextStatus === "sold_out")) {
      await broadcastNewTicketNotification(eventId)
    }

    revalidatePath("/admin")
    revalidatePath("/dashboard")
    revalidatePath("/tickets")
    revalidatePath("/tickets/seller-central")
    revalidatePath("/portal")
    revalidatePath(`/events/${eventId}`)
    if (band?.slug) revalidatePath(`/bands/${band.slug}`)

    return { success: true, event: updated, status: nextStatus }
  } catch (err: any) {
    console.error("adminReviewTicketEvent error:", err)
    return { success: false, error: err?.message || "Failed to review ticketed event" }
  }
}

/** Admin: retrieve all events currently holding funds in escrow with exact Stripe fee vs StarCast net cut breakdown */
export async function adminListHeldEscrows() {
  try {
    await requireAdmin()
    await sweepMatureTicketEscrowsInternal().catch(() => {})
    const [rows, paidOnlineOrders] = await Promise.all([
      db
        .select({
          event: bandEvents,
          band: bands,
          ownerProfile: {
            stripeAccountId: profiles.stripeAccountId,
            stripeAccountStatus: profiles.stripeAccountStatus,
            sellerOrganizerName: profiles.sellerOrganizerName,
          },
        })
        .from(bandEvents)
        .leftJoin(bands, eq(bands.id, bandEvents.bandId))
        .leftJoin(profiles, eq(profiles.userId, bandEvents.ownerUserId))
        .orderBy(asc(bandEvents.eventDate)),
      db
        .select({
          id: bandTicketOrders.id,
          eventId: bandTicketOrders.eventId,
          totalCents: bandTicketOrders.totalCents,
          platformFeeCents: bandTicketOrders.platformFeeCents,
          quantity: bandTicketOrders.quantity,
          stripeSessionId: bandTicketOrders.stripeSessionId,
          stripePaymentIntentId: bandTicketOrders.stripePaymentIntentId,
        })
        .from(bandTicketOrders)
        .where(eq(bandTicketOrders.status, "paid")),
    ])

    const onlineOnlyOrders = paidOnlineOrders.filter((o) => !isNonOnlineOrder(o.stripeSessionId))

    // Fetch exact Stripe processing fees from balance_transactions (capped at 40 recent paid online orders to keep admin load fast)
    const exactStripeFeeByOrderId = new Map<string, number>()
    const ordersWithPi = onlineOnlyOrders.filter((o) => o.totalCents > 0 && o.stripePaymentIntentId).slice(0, 40)
    await Promise.all(
      ordersWithPi.map(async (o) => {
        try {
          const pi = await stripe.paymentIntents.retrieve(o.stripePaymentIntentId!, {
            expand: ["latest_charge.balance_transaction"],
          })
          const latestCharge = pi.latest_charge as any
          const bt = latestCharge && typeof latestCharge === "object" ? latestCharge.balance_transaction : null
          if (bt && typeof bt === "object" && typeof bt.fee === "number") {
            exactStripeFeeByOrderId.set(o.id, bt.fee)
          }
        } catch {
          // Fallback to standard 2.9% + $0.30 estimate below
        }
      })
    )

    const onlineStats = new Map<
      string,
      {
        grossCents: number
        netCents: number
        nominalFeePoolCents: number
        stripeFeeCents: number
        starcastNetCutCents: number
        exactStripeCount: number
        orderCount: number
        tickets: number
      }
    >()

    for (const o of onlineOnlyOrders) {
      const cur = onlineStats.get(o.eventId) || {
        grossCents: 0,
        netCents: 0,
        nominalFeePoolCents: 0,
        stripeFeeCents: 0,
        starcastNetCutCents: 0,
        exactStripeCount: 0,
        orderCount: 0,
        tickets: 0,
      }
      const nominalFeePool = o.platformFeeCents > 0 ? o.platformFeeCents : Math.round(o.totalCents * 0.1)
      const sellerNet = Math.max(0, o.totalCents - nominalFeePool)
      const exactFee = exactStripeFeeByOrderId.get(o.id)
      const stripeFee =
        o.totalCents <= 0
          ? 0
          : exactFee !== undefined
            ? exactFee
            : Math.min(o.totalCents, Math.round(o.totalCents * 0.029) + 30)
      const starcastCut = Math.max(0, nominalFeePool - stripeFee)

      cur.grossCents += o.totalCents
      cur.netCents += sellerNet
      cur.nominalFeePoolCents += nominalFeePool
      cur.stripeFeeCents += stripeFee
      cur.starcastNetCutCents += starcastCut
      if (exactFee !== undefined) cur.exactStripeCount += 1
      if (o.totalCents > 0) cur.orderCount += 1
      cur.tickets += o.quantity
      onlineStats.set(o.eventId, cur)
    }

    return rows.map((r) => {
      const stats = onlineStats.get(r.event.id) || {
        grossCents: 0,
        netCents: 0,
        nominalFeePoolCents: 0,
        stripeFeeCents: 0,
        starcastNetCutCents: 0,
        exactStripeCount: 0,
        orderCount: 0,
        tickets: 0,
      }
      // If escrow already settled, prefer the exact retained platformFeeCents recorded at release time when available
      const resolvedStarcastCutCents =
        r.event.escrowStatus === "released" && typeof r.event.platformFeeCents === "number" && r.event.platformFeeCents > 0
          ? r.event.platformFeeCents
          : stats.starcastNetCutCents

      return {
        ...r.event,
        onlineGrossCents: stats.grossCents,
        onlineNetCents: stats.netCents,
        nominalFeePoolCents: stats.nominalFeePoolCents,
        stripeFeeCents: stats.stripeFeeCents,
        starcastNetCutCents: resolvedStarcastCutCents,
        stripeFeeIsExact: stats.orderCount > 0 && stats.exactStripeCount === stats.orderCount,
        onlineTicketsSold: stats.tickets,
        bandName:
          r.band?.name ||
          r.event.organizerName ||
          r.ownerProfile?.sellerOrganizerName ||
          "Standalone Event",
        bandSlug: r.band?.slug || null,
        stripeAccountId: r.ownerProfile?.stripeAccountId || r.band?.stripeAccountId || null,
        stripeAccountStatus:
          r.ownerProfile?.stripeAccountStatus === "active" || r.band?.stripeAccountStatus === "active"
            ? "active"
            : r.ownerProfile?.stripeAccountStatus || r.band?.stripeAccountStatus || null,
      }
    })
  } catch (err: any) {
    console.error("adminListHeldEscrows error:", err)
    return []
  }
}
