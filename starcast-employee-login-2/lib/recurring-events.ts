import "server-only"
import { db } from "@/lib/db"
import { bandEvents, bandEventScanners, bandTicketOrders } from "@/lib/db/schema"
import { and, eq, sql } from "drizzle-orm"

function advanceDateByFrequency(
  date: Date,
  frequency: "weekly" | "monthly" | "yearly"
): Date {
  const next = new Date(date.getTime())
  if (frequency === "weekly") {
    next.setUTCDate(next.getUTCDate() + 7)
  } else if (frequency === "monthly") {
    next.setUTCMonth(next.getUTCMonth() + 1)
  } else if (frequency === "yearly") {
    next.setUTCFullYear(next.getUTCFullYear() + 1)
  }
  return next
}

function computeNextOccurrence(
  start: Date,
  end: Date | null,
  frequency: "weekly" | "monthly" | "yearly",
  now: Date
): { nextStart: Date; nextEnd: Date; nextEscrowRelease: Date } {
  const durationMs =
    end && end.getTime() > start.getTime()
      ? end.getTime() - start.getTime()
      : 60 * 60 * 1000

  let nextStart = new Date(start.getTime())
  let nextEnd = new Date(nextStart.getTime() + durationMs)

  // Safety cap at 60 iterations (~1 year of weeks or 5 years of months)
  for (let i = 0; i < 60 && nextEnd.getTime() <= now.getTime(); i++) {
    nextStart = advanceDateByFrequency(nextStart, frequency)
    nextEnd = new Date(nextStart.getTime() + durationMs)
  }

  const nextEscrowRelease = new Date(nextEnd.getTime() + 24 * 60 * 60 * 1000)
  return { nextStart, nextEnd, nextEscrowRelease }
}

/**
 * Automatically rolls forward any active/sold_out recurring ticketed events
 * (`weekly` | `monthly` | `yearly`) whose current occurrence has ended:
 * - If the ended occurrence has NO paid orders: advances its dates in place so the
 *   existing event link stays active seamlessly.
 * - If the ended occurrence HAS paid orders: marks that occurrence `past` (preserving
 *   historical tickets and its 24h post-event Stripe escrow payout) and spawns the next
 *   approved occurrence with fresh inventory and copied door scanners.
 */
export async function rollForwardRecurringEvents(): Promise<number> {
  try {
    const now = new Date()
    const expiredRecurring = await db
      .select()
      .from(bandEvents)
      .where(
        and(
          sql`${bandEvents.status} IN ('active', 'sold_out')`,
          sql`${bandEvents.recurrenceFrequency} IN ('weekly', 'monthly', 'yearly')`,
          sql`COALESCE(${bandEvents.eventEndDate}, ${bandEvents.eventDate} + interval '1 hour') < ${now}`
        )
      )

    if (expiredRecurring.length === 0) return 0

    let rolledCount = 0

    for (const ev of expiredRecurring) {
      const freq = ev.recurrenceFrequency as "weekly" | "monthly" | "yearly"
      if (freq !== "weekly" && freq !== "monthly" && freq !== "yearly") continue

      const didRoll = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"recur:" + ev.id}))`)

        // Re-check inside lock so concurrent requests never double-spawn
        const [fresh] = await tx
          .select()
          .from(bandEvents)
          .where(eq(bandEvents.id, ev.id))
          .limit(1)

        if (
          !fresh ||
          (fresh.status !== "active" && fresh.status !== "sold_out") ||
          (fresh.recurrenceFrequency !== "weekly" &&
            fresh.recurrenceFrequency !== "monthly" &&
            fresh.recurrenceFrequency !== "yearly")
        ) {
          return false
        }

        const effectiveEnd =
          fresh.eventEndDate || new Date(fresh.eventDate.getTime() + 60 * 60 * 1000)
        if (effectiveEnd.getTime() >= now.getTime()) {
          return false
        }

        const { nextStart, nextEnd, nextEscrowRelease } = computeNextOccurrence(
          fresh.eventDate,
          fresh.eventEndDate,
          fresh.recurrenceFrequency,
          now
        )

        const [{ orderCount }] = await tx
          .select({ orderCount: sql<number>`count(*)::int` })
          .from(bandTicketOrders)
          .where(
            and(
              eq(bandTicketOrders.eventId, fresh.id),
              eq(bandTicketOrders.status, "paid")
            )
          )

        const seriesId = fresh.recurrenceSeriesId || fresh.id

        if ((orderCount || 0) === 0) {
          // No sales on this occurrence — safely roll the same event forward in place (auto-approved)!
          await tx
            .update(bandEvents)
            .set({
              recurrenceSeriesId: seriesId,
              eventDate: nextStart,
              eventEndDate: nextEnd,
              escrowReleaseDate: nextEscrowRelease,
              remainingInventory: fresh.totalInventory,
              vipRemainingInventory: fresh.vipEnabled ? fresh.vipTotalInventory : 0,
              status: "active",
              updatedAt: new Date(),
            })
            .where(eq(bandEvents.id, fresh.id))
          return true
        }

        // Had real ticket orders — archive this finished occurrence as 'past' (preserving
        // buyers' tickets & 24h Stripe escrow payout) and spawn the next auto-approved occurrence
        // in the same recurrence series so unused flex tickets can be scanned any future week!
        await tx
          .update(bandEvents)
          .set({
            recurrenceSeriesId: seriesId,
            status: "past",
            updatedAt: new Date(),
          })
          .where(eq(bandEvents.id, fresh.id))

        const [spawned] = await tx
          .insert(bandEvents)
          .values({
            bandId: fresh.bandId,
            ownerUserId: fresh.ownerUserId,
            organizerName: fresh.organizerName,
            title: fresh.title,
            description: fresh.description,
            venueName: fresh.venueName,
            venueAddress: fresh.venueAddress,
            eventDate: nextStart,
            eventEndDate: nextEnd,
            doorsOpenTime: fresh.doorsOpenTime,
            startTime: fresh.startTime,
            priceCents: fresh.priceCents,
            totalInventory: fresh.totalInventory,
            remainingInventory: fresh.totalInventory,
            vipEnabled: fresh.vipEnabled,
            vipPriceCents: fresh.vipPriceCents,
            vipTotalInventory: fresh.vipTotalInventory,
            vipRemainingInventory: fresh.vipEnabled ? fresh.vipTotalInventory : 0,
            vipTableBarService: fresh.vipTableBarService,
            vipFoodService: fresh.vipFoodService,
            vipPerksNote: fresh.vipPerksNote,
            ageRestriction: fresh.ageRestriction,
            flyerUrl: fresh.flyerUrl,
            recurrenceFrequency: fresh.recurrenceFrequency,
            recurrenceSeriesId: seriesId,
            customLinks: fresh.customLinks,
            status: "active",
            escrowStatus: "held",
            escrowReleaseDate: nextEscrowRelease,
            stripeProductId: fresh.stripeProductId,
            stripePriceId: fresh.stripePriceId,
          })
          .returning({ id: bandEvents.id })

        if (spawned) {
          const prevScanners = await tx
            .select()
            .from(bandEventScanners)
            .where(eq(bandEventScanners.eventId, fresh.id))

          if (prevScanners.length > 0) {
            await tx.insert(bandEventScanners).values(
              prevScanners.map((sc) => ({
                eventId: spawned.id,
                userId: sc.userId,
                email: sc.email,
                addedByUserId: sc.addedByUserId,
              }))
            )
          }
        }

        return true
      })

      if (didRoll) rolledCount += 1
    }

    return rolledCount
  } catch (err) {
    console.error("rollForwardRecurringEvents error:", err)
    return 0
  }
}
