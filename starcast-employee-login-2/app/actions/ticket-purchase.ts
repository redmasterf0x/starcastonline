"use server"

import { stripe } from "@/lib/stripe"
import { db } from "@/lib/db"
import { bandEvents, bands, bandTicketOrders, bandTicketInstances } from "@/lib/db/schema"
import { eq, and, sql } from "drizzle-orm"
import crypto from "crypto"
import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { sendTicketConfirmationEmail } from "@/lib/email"
import { isRecurringFrequency, getRecurrencePeriodLabel } from "@/lib/recurring-dates"

const baseUrl = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.NEXT_PUBLIC_BASE_URL ||
  "https://starcast.online"
).replace(/\/$/, "")

export type BuyTicketInput = {
  eventId: string
  quantity: number
  buyerName: string
  buyerEmail: string
  buyerUserId?: string
  ticketTier?: "general" | "vip"
  selectedOccurrenceDate?: string
}

export async function createTicketCheckoutSession(input: BuyTicketInput) {
  try {
    const rawQty = Number(input.quantity)
    const quantity = Number.isFinite(rawQty) ? Math.max(1, Math.min(10, Math.floor(rawQty))) : 1
    const tier: "general" | "vip" = input.ticketTier === "vip" ? "vip" : "general"

    const cleanBuyerName = (input.buyerName || "").trim().slice(0, 120)
    const cleanBuyerEmail = (input.buyerEmail || "").trim().toLowerCase().slice(0, 180)

    if (!cleanBuyerName) {
      return { success: false, error: "Your name is required." }
    }
    if (!cleanBuyerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanBuyerEmail)) {
      return { success: false, error: "A valid email address is required." }
    }

    const [event] = await db
      .select()
      .from(bandEvents)
      .where(eq(bandEvents.id, input.eventId))
      .limit(1)

    if (!event) return { success: false, error: "Event not found" }
    if (event.status !== "active") {
      return {
        success: false,
        error:
          event.status === "pending_approval"
            ? "This event is still awaiting StarCast Admin approval."
            : "This event is no longer active for ticket sales.",
      }
    }

    const effectiveEnd = event.eventEndDate
      ? new Date(event.eventEndDate)
      : new Date(event.eventDate.getTime() + 60 * 60 * 1000)
    if (Date.now() > effectiveEnd.getTime()) {
      return { success: false, error: "This event has already ended." }
    }

    if (tier === "vip" && !event.vipEnabled) {
      return { success: false, error: "VIP passes are not available for this event." }
    }

    const availablePool = tier === "vip" ? event.vipRemainingInventory : event.remainingInventory
    if (availablePool < quantity) {
      return {
        success: false,
        error:
          availablePool <= 0
            ? tier === "vip"
              ? "Sorry, all VIP Table passes are sold out!"
              : "Sorry, General Admission tickets are sold out!"
            : `Only ${availablePool} ${tier === "vip" ? "VIP " : ""}ticket(s) left!`,
      }
    }

    const band = event.bandId
      ? (await db.select().from(bands).where(eq(bands.id, event.bandId)).limit(1))[0] || null
      : null
    const organizerLabel = band?.name || event.organizerName || "StarCast Event"

    // Security: NEVER trust client-supplied buyerUserId — derive solely from verified server session
    const authSession = await auth.api.getSession({ headers: await headers() }).catch(() => null)
    const resolvedBuyerUserId = authSession?.user?.id || null

    const unitPriceCents = tier === "vip" ? event.vipPriceCents || 0 : event.priceCents || 0
    const totalCents = unitPriceCents * quantity
    const platformFeeCents = totalCents > 0 ? Math.round(totalCents * 0.1) : 0

    // For repeating events, buyers can pick any upcoming week/date (defaulting to the current week).
    // Unused tickets remain valid for any future week of the same repeating event.
    const isRecurringEvent = isRecurringFrequency(event.recurrenceFrequency)
    let effectiveOccurrenceDate = new Date(event.eventDate)
    if (isRecurringEvent && input.selectedOccurrenceDate) {
      const parsed = new Date(input.selectedOccurrenceDate)
      if (!isNaN(parsed.getTime()) && parsed.getTime() >= event.eventDate.getTime() - 24 * 60 * 60 * 1000) {
        effectiveOccurrenceDate = parsed
      }
    }

    // FREE TICKET FLOW (atomic inventory decrement + advisory lock for sequential ticket numbers)
    if (totalCents === 0) {
      if (unitPriceCents !== 0) {
        return { success: false, error: "Invalid ticket pricing." }
      }

      const txResult = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${event.id}))`)

        const [updatedEvent] =
          tier === "vip"
            ? await tx
                .update(bandEvents)
                .set({
                  vipRemainingInventory: sql`${bandEvents.vipRemainingInventory} - ${quantity}`,
                  status: sql`CASE WHEN (${bandEvents.vipRemainingInventory} - ${quantity}) <= 0 AND ${bandEvents.remainingInventory} <= 0 THEN 'sold_out' ELSE ${bandEvents.status} END`,
                  updatedAt: new Date(),
                })
                .where(
                  and(
                    eq(bandEvents.id, event.id),
                    eq(bandEvents.status, "active"),
                    sql`${bandEvents.vipRemainingInventory} >= ${quantity}`
                  )
                )
                .returning()
            : await tx
                .update(bandEvents)
                .set({
                  remainingInventory: sql`${bandEvents.remainingInventory} - ${quantity}`,
                  status: sql`CASE WHEN (${bandEvents.remainingInventory} - ${quantity}) <= 0 AND (NOT ${bandEvents.vipEnabled} OR ${bandEvents.vipRemainingInventory} <= 0) THEN 'sold_out' ELSE ${bandEvents.status} END`,
                  updatedAt: new Date(),
                })
                .where(
                  and(
                    eq(bandEvents.id, event.id),
                    eq(bandEvents.status, "active"),
                    sql`${bandEvents.remainingInventory} >= ${quantity}`
                  )
                )
                .returning()

        if (!updatedEvent) {
          return null
        }

        const [{ maxNum: existingIssued }] = await tx
          .select({ maxNum: sql<number>`COALESCE(MAX(${bandTicketInstances.ticketNumber}), 0)::int` })
          .from(bandTicketInstances)
          .where(eq(bandTicketInstances.eventId, event.id))

        const [order] = await tx
          .insert(bandTicketOrders)
          .values({
            eventId: event.id,
            bandId: band?.id || null,
            buyerUserId: resolvedBuyerUserId,
            buyerEmail: cleanBuyerEmail,
            buyerName: cleanBuyerName,
            ticketTier: tier,
            selectedOccurrenceDate: effectiveOccurrenceDate,
            quantity,
            unitPriceCents: 0,
            totalCents: 0,
            platformFeeCents: 0,
            status: "paid",
          })
          .returning()

        const instancesToInsert = []
        const baseNum = existingIssued || 0
        for (let i = 0; i < quantity; i++) {
          instancesToInsert.push({
            orderId: order.id,
            eventId: event.id,
            bandId: band?.id || null,
            ticketNumber: baseNum + i + 1,
            ticketTier: tier,
            intendedEventDate: effectiveOccurrenceDate,
            qrToken: crypto.randomUUID(),
            holderName: cleanBuyerName,
            holderEmail: cleanBuyerEmail,
            status: "valid" as const,
          })
        }

        const createdInstances = await tx.insert(bandTicketInstances).values(instancesToInsert).returning()
        return { createdInstances }
      })

      if (!txResult) {
        return { success: false, error: "Tickets sold out while processing. Please try again." }
      }

      await sendTicketConfirmationEmail({
        to: cleanBuyerEmail,
        buyerName: cleanBuyerName,
        bandName: organizerLabel,
        eventTitle: event.title,
        venueName: event.venueName,
        venueAddress: event.venueAddress,
        eventDate: effectiveOccurrenceDate,
        doorsOpenTime: event.doorsOpenTime,
        startTime: event.startTime,
        totalCents: 0,
        ticketTier: tier,
        recurrenceFrequency: event.recurrenceFrequency,
        vipTableBarService: event.vipTableBarService,
        vipFoodService: event.vipFoodService,
        vipPerksNote: event.vipPerksNote,
        tickets: txResult.createdInstances.map((t) => ({
          ticketNumber: t.ticketNumber,
          qrToken: t.qrToken,
        })),
      }).catch((emailErr) =>
        console.error("Free ticket confirmation email warning (tickets already minted):", emailErr)
      )

      if (band?.slug) revalidatePath(`/bands/${band.slug}`)
      revalidatePath(`/events/${event.id}`)
      revalidatePath("/tickets")
      revalidatePath("/portal")

      return {
        success: true,
        free: true,
        redirectUrl: `/tickets/${txResult.createdInstances[0].qrToken}?purchased=1`,
        firstToken: txResult.createdInstances[0].qrToken,
      }
    }

    if (totalCents < 50) {
      return { success: false, error: "Paid ticket orders must total at least $0.50 USD." }
    }

    // PAID STRIPE CHECKOUT FLOW
    const [pendingOrder] = await db
      .insert(bandTicketOrders)
      .values({
        eventId: event.id,
        bandId: band?.id || null,
        buyerUserId: resolvedBuyerUserId,
        buyerEmail: cleanBuyerEmail,
        buyerName: cleanBuyerName,
        ticketTier: tier,
        selectedOccurrenceDate: effectiveOccurrenceDate,
        quantity,
        unitPriceCents,
        totalCents,
        platformFeeCents,
        status: "pending",
      })
      .returning()

    const vipPerksSummary =
      tier === "vip"
        ? ` • Includes ${[
            event.vipTableBarService ? "Table Bar Service" : "",
            event.vipFoodService ? "Food Service" : "",
          ]
            .filter(Boolean)
            .join(" & ")}`
        : ""

    const resolvedFlyerUrl = (() => {
      if (!event.flyerUrl?.trim()) return undefined
      const raw = event.flyerUrl.trim()
      const abs = /^https?:\/\//i.test(raw) ? raw : `${baseUrl}${raw.startsWith("/") ? "" : "/"}${raw}`
      if (/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(abs)) return undefined
      return /^https?:\/\//i.test(abs) ? [abs] : undefined
    })()

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60, // 30 minutes
      line_items: [
        {
          quantity,
          price_data: {
            currency: "usd",
            unit_amount: unitPriceCents,
            product_data: {
              name:
                tier === "vip"
                  ? `★ VIP Table Pass: ${organizerLabel} - ${event.title}`
                  : `Ticket: ${organizerLabel} - ${event.title}`,
              description: `${event.venueName} • ${effectiveOccurrenceDate.toLocaleDateString("en-US", {
                timeZone: "America/Chicago",
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
              })} at ${event.startTime || "8:00 PM"}${isRecurringEvent ? ` • Flex Pass (Valid Any ${getRecurrencePeriodLabel(event.recurrenceFrequency as any).replace(/^./, (c) => c.toUpperCase())})` : ""}${vipPerksSummary}`,
              images: resolvedFlyerUrl,
            },
          },
        },
      ],
      customer_email: cleanBuyerEmail,
      metadata: {
        order_id: pendingOrder.id,
        event_id: event.id,
        band_id: band?.id || "",
        ticket_tier: tier,
        selected_occurrence_date: effectiveOccurrenceDate.toISOString(),
        quantity: String(quantity),
        buyer_name: cleanBuyerName,
        buyer_email: cleanBuyerEmail,
      },
      payment_intent_data: {
        metadata: {
          order_id: pendingOrder.id,
          event_id: event.id,
          band_id: band?.id || "",
          ticket_tier: tier,
          buyer_name: cleanBuyerName,
        },
      },
      success_url: `${baseUrl}/tickets/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/events/${event.id}?ticket_cancelled=1`,
    })

    await db
      .update(bandTicketOrders)
      .set({ stripeSessionId: session.id })
      .where(eq(bandTicketOrders.id, pendingOrder.id))

    return {
      success: true,
      free: false,
      checkoutUrl: session.url,
      sessionId: session.id,
    }
  } catch (err: any) {
    console.error("createTicketCheckoutSession error:", err)
    return { success: false, error: err?.message || "Failed to start ticket checkout" }
  }
}

/**
 * Verify paid checkout session and fulfill the tickets atomically inside a DB transaction
 * so concurrent page loads NEVER mint duplicate QR passes or duplicate ticket numbers.
 */
export async function verifyAndFulfillTicketOrder(
  sessionId: string,
  options?: { skipRevalidate?: boolean }
) {
  try {
    if (!sessionId || !sessionId.startsWith("cs_")) {
      return { success: false, error: "Invalid Stripe checkout session" }
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId)

    if (session.metadata?.sale_channel === "in_person_card") {
      return { success: false, error: "In-person door card sessions must be verified in the Event Door Hub." }
    }

    if (session.payment_status !== "paid") {
      return { success: false, error: "Payment not completed or still processing" }
    }

    const orderId = session.metadata?.order_id
    if (!orderId) return { success: false, error: "Order ID missing from session" }

    const [existingOrder] = await db
      .select()
      .from(bandTicketOrders)
      .where(eq(bandTicketOrders.id, orderId))
      .limit(1)

    if (!existingOrder) return { success: false, error: "Order record not found" }

    if (existingOrder.status === "paid") {
      const instances = await db
        .select()
        .from(bandTicketInstances)
        .where(eq(bandTicketInstances.orderId, existingOrder.id))

      return {
        success: true,
        alreadyFulfilled: true,
        tickets: instances,
        firstToken: instances[0]?.qrToken,
      }
    }

    if (existingOrder.status !== "pending") {
      return { success: false, error: `Order status is ${existingOrder.status}` }
    }

    const tier: "general" | "vip" = existingOrder.ticketTier === "vip" ? "vip" : "general"
    const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : null

    const txOutcome = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${existingOrder.eventId}))`)

      // Atomically claim pending -> paid so only ONE caller ever mints tickets for this order!
      const [claimedOrder] = await tx
        .update(bandTicketOrders)
        .set({
          status: "paid",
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
        return { alreadyFulfilled: true as const, instances, event: null, soldOutOverflow: false }
      }

      // Check capacity inside the event lock; if an extreme concurrent race exhausted inventory while buyer paid on Stripe,
      // auto-refund immediately instead of overselling beyond venue fire-code capacity!
      const [currentEvent] = await tx
        .select()
        .from(bandEvents)
        .where(eq(bandEvents.id, claimedOrder.eventId))
        .limit(1)

      if (!currentEvent || currentEvent.status === "cancelled") {
        await tx
          .update(bandTicketOrders)
          .set({ status: "refunded", updatedAt: new Date() })
          .where(eq(bandTicketOrders.id, claimedOrder.id))
        return { alreadyFulfilled: false as const, instances: [], event: currentEvent || null, soldOutOverflow: true }
      }

      const poolRemaining = tier === "vip" ? currentEvent.vipRemainingInventory : currentEvent.remainingInventory
      if (poolRemaining < claimedOrder.quantity) {
        await tx
          .update(bandTicketOrders)
          .set({ status: "refunded", updatedAt: new Date() })
          .where(eq(bandTicketOrders.id, claimedOrder.id))
        return { alreadyFulfilled: false as const, instances: [], event: currentEvent, soldOutOverflow: true }
      }

      const [updatedEvent] =
        tier === "vip"
          ? await tx
              .update(bandEvents)
              .set({
                vipRemainingInventory: sql`${bandEvents.vipRemainingInventory} - ${claimedOrder.quantity}`,
                status: sql`CASE WHEN (${bandEvents.vipRemainingInventory} - ${claimedOrder.quantity}) <= 0 AND ${bandEvents.remainingInventory} <= 0 THEN 'sold_out' ELSE ${bandEvents.status} END`,
                updatedAt: new Date(),
              })
              .where(eq(bandEvents.id, claimedOrder.eventId))
              .returning()
          : await tx
              .update(bandEvents)
              .set({
                remainingInventory: sql`${bandEvents.remainingInventory} - ${claimedOrder.quantity}`,
                status: sql`CASE WHEN (${bandEvents.remainingInventory} - ${claimedOrder.quantity}) <= 0 AND (NOT ${bandEvents.vipEnabled} OR ${bandEvents.vipRemainingInventory} <= 0) THEN 'sold_out' ELSE ${bandEvents.status} END`,
                updatedAt: new Date(),
              })
              .where(eq(bandEvents.id, claimedOrder.eventId))
              .returning()

      const [{ maxNum: existingIssued }] = await tx
        .select({ maxNum: sql<number>`COALESCE(MAX(${bandTicketInstances.ticketNumber}), 0)::int` })
        .from(bandTicketInstances)
        .where(eq(bandTicketInstances.eventId, claimedOrder.eventId))

      const instancesToInsert = []
      const baseNum = existingIssued || 0
      const resolvedIntendedDate = claimedOrder.selectedOccurrenceDate || currentEvent.eventDate
      for (let i = 0; i < claimedOrder.quantity; i++) {
        instancesToInsert.push({
          orderId: claimedOrder.id,
          eventId: claimedOrder.eventId,
          bandId: claimedOrder.bandId,
          ticketNumber: baseNum + i + 1,
          ticketTier: tier,
          intendedEventDate: resolvedIntendedDate,
          qrToken: crypto.randomUUID(),
          holderName: claimedOrder.buyerName,
          holderEmail: claimedOrder.buyerEmail,
          status: "valid" as const,
        })
      }

      const createdInstances = await tx.insert(bandTicketInstances).values(instancesToInsert).returning()
      return {
        alreadyFulfilled: false as const,
        instances: createdInstances,
        event: updatedEvent || currentEvent,
        soldOutOverflow: false,
      }
    })

    if (txOutcome.soldOutOverflow) {
      if (paymentIntentId) {
        await stripe.refunds
          .create({
            payment_intent: paymentIntentId,
            reason: "requested_by_customer",
            metadata: { order_id: existingOrder.id, reason: "sold_out_race_auto_refund" },
          })
          .catch((e) => console.error("Auto-refund on sold-out overflow error:", e))
      }
      return {
        success: false,
        error:
          "Sorry — the last remaining tickets sold out moments ago! Your card payment has been automatically refunded in full.",
      }
    }

    if (txOutcome.alreadyFulfilled) {
      return {
        success: true,
        alreadyFulfilled: true,
        tickets: txOutcome.instances,
        firstToken: txOutcome.instances[0]?.qrToken,
      }
    }

    if (txOutcome.event) {
      const band = existingOrder.bandId
        ? (await db.select().from(bands).where(eq(bands.id, existingOrder.bandId)).limit(1))[0] || null
        : null
      await sendTicketConfirmationEmail({
        to: existingOrder.buyerEmail,
        buyerName: existingOrder.buyerName,
        bandName: band?.name || txOutcome.event.organizerName || "StarCast Event",
        eventTitle: txOutcome.event.title,
        venueName: txOutcome.event.venueName,
        venueAddress: txOutcome.event.venueAddress,
        eventDate: existingOrder.selectedOccurrenceDate || txOutcome.event.eventDate,
        doorsOpenTime: txOutcome.event.doorsOpenTime,
        startTime: txOutcome.event.startTime,
        totalCents: existingOrder.totalCents,
        ticketTier: tier,
        recurrenceFrequency: txOutcome.event.recurrenceFrequency,
        vipTableBarService: txOutcome.event.vipTableBarService,
        vipFoodService: txOutcome.event.vipFoodService,
        vipPerksNote: txOutcome.event.vipPerksNote,
        tickets: txOutcome.instances.map((t) => ({
          ticketNumber: t.ticketNumber,
          qrToken: t.qrToken,
        })),
      }).catch((emailErr) =>
        console.error("Paid ticket confirmation email warning (tickets already minted):", emailErr)
      )

      if (!options?.skipRevalidate) {
        revalidatePath(`/events/${existingOrder.eventId}`)
        revalidatePath("/tickets")
        revalidatePath("/tickets/seller-central")
        if (band?.slug) revalidatePath(`/bands/${band.slug}`)
      }
    }

    return {
      success: true,
      tickets: txOutcome.instances,
      firstToken: txOutcome.instances[0]?.qrToken,
    }
  } catch (err: any) {
    console.error("verifyAndFulfillTicketOrder error:", err)
    return { success: false, error: err?.message || "Failed to verify ticket purchase" }
  }
}
