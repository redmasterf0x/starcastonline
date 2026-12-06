import "server-only"
import { stripe } from "@/lib/stripe"
import { db } from "@/lib/db"
import { bandEvents, bands, bandTicketOrders, profiles } from "@/lib/db/schema"
import { and, eq, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"

function resolveEndDate(eventDate: Date, eventEndDate?: Date | null): Date {
  if (eventEndDate) {
    const parsed = new Date(eventEndDate)
    if (!isNaN(parsed.getTime()) && parsed.getTime() >= eventDate.getTime()) {
      return parsed
    }
  }
  return new Date(eventDate.getTime() + 60 * 60 * 1000)
}

export async function resolveActiveDestinationStripeAccount(
  band: typeof bands.$inferSelect | null,
  ownerUserId: string | null
): Promise<string | null> {
  const candidates: string[] = []
  if (ownerUserId) {
    const [ownerProfile] = await db
      .select({ stripeAccountId: profiles.stripeAccountId, stripeAccountStatus: profiles.stripeAccountStatus })
      .from(profiles)
      .where(eq(profiles.userId, ownerUserId))
      .limit(1)
    if (ownerProfile?.stripeAccountId && ownerProfile.stripeAccountStatus === "active") {
      candidates.push(ownerProfile.stripeAccountId)
    }
    if (band?.stripeAccountId) candidates.push(band.stripeAccountId)
    if (ownerProfile?.stripeAccountId) candidates.push(ownerProfile.stripeAccountId)

    const ownerBands = await db
      .select({ stripeAccountId: bands.stripeAccountId })
      .from(bands)
      .where(and(eq(bands.ownerUserId, ownerUserId), sql`${bands.stripeAccountId} IS NOT NULL`))
    for (const ob of ownerBands) {
      if (ob.stripeAccountId) candidates.push(ob.stripeAccountId)
    }
  } else if (band?.stripeAccountId) {
    candidates.push(band.stripeAccountId)
  }

  const uniqueCandidates = Array.from(new Set(candidates.filter(Boolean)))
  if (uniqueCandidates.length === 0) return null

  for (const acctId of uniqueCandidates) {
    try {
      const acct = await stripe.accounts.retrieve(acctId)
      if (acct.payouts_enabled || acct.capabilities?.transfers === "active") {
        return acctId
      }
    } catch {
      // Try next candidate
    }
  }

  return uniqueCandidates[0] || null
}

export async function executeEscrowReleaseInternal(
  eventId: string,
  options?: { skipRevalidate?: boolean; forceEarly?: boolean }
) {
  let claimedLock = false
  try {
    const [row] = await db
      .select({
        event: bandEvents,
        band: bands,
      })
      .from(bandEvents)
      .leftJoin(bands, eq(bands.id, bandEvents.bandId))
      .where(eq(bandEvents.id, eventId))
      .limit(1)

    if (!row) return { success: false, error: "Event not found" }
    const { event, band } = row

    if (event.escrowStatus === "released") {
      return { success: false, error: "Escrow funds have already been released for this event." }
    }
    if (event.escrowStatus === "releasing") {
      return { success: false, error: "Escrow transfer is currently in progress. Please refresh in a moment." }
    }
    if (event.status === "cancelled" || event.escrowStatus === "refunded") {
      return { success: false, error: "Cannot release escrow for a cancelled or refunded event." }
    }

    const now = new Date()
    const endRef = resolveEndDate(event.eventDate, event.eventEndDate)
    const releaseDate = event.escrowReleaseDate || new Date(endRef.getTime() + 24 * 60 * 60 * 1000)

    if (!options?.forceEarly && now < releaseDate) {
      const hoursRemaining = Math.ceil((releaseDate.getTime() - now.getTime()) / (1000 * 60 * 60))
      return {
        success: false,
        error: `Escrow hold is still active. Releases 24 hours after event end (${hoursRemaining} hours remaining).`,
      }
    }

    // Atomic state transition held -> releasing so concurrent cron/page/admin calls never double-pay
    const [claimed] = await db
      .update(bandEvents)
      .set({ escrowStatus: "releasing", updatedAt: new Date() })
      .where(and(eq(bandEvents.id, eventId), eq(bandEvents.escrowStatus, "held")))
      .returning({ id: bandEvents.id })

    if (!claimed) {
      return { success: false, error: "Escrow is already released or being processed." }
    }
    claimedLock = true

    const destinationStripeAccountId = await resolveActiveDestinationStripeAccount(
      band,
      event.ownerUserId || band?.ownerUserId || null
    )

    if (!destinationStripeAccountId) {
      await db
        .update(bandEvents)
        .set({ escrowStatus: "held", updatedAt: new Date() })
        .where(eq(bandEvents.id, eventId))
      claimedLock = false
      return {
        success: false,
        error: `"${band?.name || event.organizerName || "This organizer"}" has not connected an active Stripe payout account yet.`,
      }
    }

    const orders = await db
      .select()
      .from(bandTicketOrders)
      .where(and(eq(bandTicketOrders.eventId, eventId), eq(bandTicketOrders.status, "paid")))

    const onlineOrders = orders.filter(
      (o) =>
        o.stripeSessionId !== "cash-door" &&
        o.stripeSessionId !== "physical-print" &&
        o.stripeSessionId !== "card-door" &&
        !o.stripeSessionId?.startsWith("card-door:")
    )
    const onlineGrossCents = onlineOrders.reduce((acc, o) => acc + o.totalCents, 0)
    const nominalPlatformFeeCents = onlineOrders.reduce(
      (acc, o) => acc + (o.platformFeeCents > 0 ? o.platformFeeCents : Math.round(o.totalCents * 0.1)),
      0
    )
    const sellerNetCents = Math.max(0, onlineGrossCents - nominalPlatformFeeCents)

    if (sellerNetCents <= 0) {
      await db
        .update(bandEvents)
        .set({
          escrowStatus: "released",
          platformFeeCents: 0,
          platformEscrowStatus: "released",
          updatedAt: new Date(),
        })
        .where(eq(bandEvents.id, eventId))
      claimedLock = false
      return {
        success: true,
        message: "No online funds to transfer (free or cash-only sales). Escrow marked released.",
      }
    }

    const transferGroup = `event_${event.id}`
    const existingTransfers = await stripe.transfers
      .list({ transfer_group: transferGroup, limit: 100 })
      .then((r) => r.data)
      .catch(() => [])
    const transferredSourceCharges = new Set(
      existingTransfers.map((t) => (typeof t.source_transaction === "string" ? t.source_transaction : "")).filter(Boolean)
    )
    const transferredOrderIds = new Set(
      existingTransfers.map((t) => t.metadata?.order_id || "").filter(Boolean)
    )

    const transferIds: string[] = existingTransfers.map((t) => t.id)
    let totalTransferredCents = existingTransfers.reduce((sum, t) => sum + (t.amount || 0), 0)
    let netRetainedPlatformFeeCents = 0

    for (const ord of onlineOrders) {
      if (transferredOrderIds.has(ord.id)) continue

      const ordFee = ord.platformFeeCents > 0 ? ord.platformFeeCents : Math.round(ord.totalCents * 0.1)
      const desiredSellerNet = Math.max(0, ord.totalCents - ordFee)
      if (desiredSellerNet <= 0) continue

      let paymentIntentId = ord.stripePaymentIntentId || null
      if (!paymentIntentId && ord.stripeSessionId && ord.stripeSessionId.startsWith("cs_")) {
        try {
          const sess = await stripe.checkout.sessions.retrieve(ord.stripeSessionId)
          if (typeof sess.payment_intent === "string") {
            paymentIntentId = sess.payment_intent
          }
        } catch {
          // ignore session lookup failure
        }
      }

      let chargeId: string | null = null
      let chargeNetAfterStripeFee: number | null = null
      let skipOrder = false

      if (paymentIntentId) {
        try {
          const pi = await stripe.paymentIntents.retrieve(paymentIntentId, {
            expand: ["latest_charge.balance_transaction"],
          })
          const latestCharge = pi.latest_charge as any
          if (latestCharge && typeof latestCharge === "object") {
            if (
              latestCharge.refunded ||
              latestCharge.disputed ||
              (typeof latestCharge.amount_refunded === "number" && latestCharge.amount_refunded >= ord.totalCents)
            ) {
              skipOrder = true
            }
            chargeId = latestCharge.id || null
            const bt = latestCharge.balance_transaction
            if (bt && typeof bt === "object" && typeof bt.net === "number") {
              chargeNetAfterStripeFee = bt.net
            }
          } else if (typeof latestCharge === "string") {
            chargeId = latestCharge
          }
        } catch {
          // ignore PI lookup failure
        }
      }

      if (skipOrder) continue
      if (chargeId && transferredSourceCharges.has(chargeId)) continue

      const transferAmount =
        chargeNetAfterStripeFee !== null && chargeNetAfterStripeFee > 0
          ? Math.min(desiredSellerNet, chargeNetAfterStripeFee)
          : desiredSellerNet

      if (transferAmount <= 0) continue

      const tr = await stripe.transfers.create(
        {
          amount: transferAmount,
          currency: "usd",
          destination: destinationStripeAccountId,
          ...(chargeId ? { source_transaction: chargeId } : {}),
          transfer_group: transferGroup,
          description: `Ticket proceeds: ${event.title} (Order ${ord.id.slice(0, 8)})`,
          metadata: {
            event_id: event.id,
            order_id: ord.id,
            band_id: band?.id || "",
            event_title: event.title,
            order_gross_cents: String(ord.totalCents),
            platform_fee_cents: String(ordFee),
          },
        },
        {
          idempotencyKey: `escrow_transfer_${event.id}_${ord.id}`,
        }
      )

      transferIds.push(tr.id)
      totalTransferredCents += tr.amount
      if (chargeNetAfterStripeFee !== null) {
        netRetainedPlatformFeeCents += Math.max(0, chargeNetAfterStripeFee - tr.amount)
      } else {
        netRetainedPlatformFeeCents += ordFee
      }
      if (chargeId) transferredSourceCharges.add(chargeId)
      transferredOrderIds.add(ord.id)
    }

    const joinedTransferIds = transferIds.join(",")

    await db
      .update(bandEvents)
      .set({
        escrowStatus: "released",
        stripeTransferId: joinedTransferIds || null,
        platformFeeCents: netRetainedPlatformFeeCents,
        platformEscrowStatus: netRetainedPlatformFeeCents > 0 ? "held" : "released",
        updatedAt: new Date(),
      })
      .where(eq(bandEvents.id, eventId))
    claimedLock = false

    if (!options?.skipRevalidate) {
      revalidatePath("/admin")
      revalidatePath("/portal")
      revalidatePath("/tickets/seller-central")
    }

    return {
      success: true,
      transferId: joinedTransferIds,
      amountTransferredCents: totalTransferredCents,
      platformFeeCents: netRetainedPlatformFeeCents,
      message: `Transferred $${(totalTransferredCents / 100).toFixed(2)} to ${band?.name || event.organizerName || "the organizer"}'s Stripe Connect balance.`,
    }
  } catch (err: any) {
    if (claimedLock) {
      await db
        .update(bandEvents)
        .set({ escrowStatus: "held", updatedAt: new Date() })
        .where(and(eq(bandEvents.id, eventId), eq(bandEvents.escrowStatus, "releasing")))
        .catch(() => {})
    }
    console.error("executeEscrowReleaseInternal error:", err)
    return { success: false, error: err?.message || "Failed to release escrow payout" }
  }
}

export async function sweepMatureTicketEscrowsInternal() {
  const now = new Date()
  const heldEvents = await db
    .select({
      id: bandEvents.id,
      eventDate: bandEvents.eventDate,
      eventEndDate: bandEvents.eventEndDate,
      escrowReleaseDate: bandEvents.escrowReleaseDate,
      status: bandEvents.status,
    })
    .from(bandEvents)
    .where(eq(bandEvents.escrowStatus, "held"))

  let releasedCount = 0
  const results: Array<{ eventId: string; success: boolean; message?: string; error?: string }> = []

  for (const ev of heldEvents) {
    if (ev.status === "cancelled") continue
    const endRef = resolveEndDate(ev.eventDate, ev.eventEndDate)
    const relDate = ev.escrowReleaseDate || new Date(endRef.getTime() + 24 * 60 * 60 * 1000)
    if (now >= relDate) {
      const res = await executeEscrowReleaseInternal(ev.id, { skipRevalidate: true })
      if (res.success) releasedCount += 1
      results.push({
        eventId: ev.id,
        success: res.success,
        message: res.message,
        error: res.error,
      })
    }
  }

  return { releasedCount, results }
}
