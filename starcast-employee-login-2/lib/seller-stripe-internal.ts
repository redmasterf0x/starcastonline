import "server-only"
import { stripe } from "@/lib/stripe"
import { db } from "@/lib/db"
import { profiles, bands } from "@/lib/db/schema"
import { eq } from "drizzle-orm"

export type SellerStripeStatus = {
  connected: boolean
  payoutsEnabled: boolean
  detailsSubmitted: boolean
  status: "not_connected" | "onboarding" | "active"
  stripeAccountId: string | null
}

/**
 * Server-only helper safe to call during Server Component render (does NOT call revalidatePath).
 * Resolves the active Stripe Connect Express account across profiles and owned bands, keeping both synchronized.
 */
export async function resolveSellerStripeStatusInternal(userId: string): Promise<SellerStripeStatus> {
  try {
    const [[profile], ownedBands] = await Promise.all([
      db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1),
      db
        .select({
          id: bands.id,
          stripeAccountId: bands.stripeAccountId,
          stripeAccountStatus: bands.stripeAccountStatus,
        })
        .from(bands)
        .where(eq(bands.ownerUserId, userId)),
    ])

    if (!profile) {
      return {
        connected: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
        status: "not_connected",
        stripeAccountId: null,
      }
    }

    const candidateIds = Array.from(
      new Set(
        [
          profile.stripeAccountId,
          ...ownedBands.filter((b) => b.stripeAccountStatus === "active").map((b) => b.stripeAccountId),
          ...ownedBands.map((b) => b.stripeAccountId),
        ].filter((id): id is string => Boolean(id && id.trim()))
      )
    )

    if (candidateIds.length === 0) {
      return {
        connected: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
        status: "not_connected",
        stripeAccountId: null,
      }
    }

    let chosenId = candidateIds[0]
    let payoutsEnabled = false
    let detailsSubmitted = false
    let liveChecked = false

    for (const acctId of candidateIds) {
      try {
        const account = await stripe.accounts.retrieve(acctId)
        liveChecked = true
        chosenId = acctId
        payoutsEnabled = Boolean(account.payouts_enabled)
        detailsSubmitted = Boolean(account.details_submitted)
        if (payoutsEnabled) break
      } catch (stripeErr: any) {
        console.warn("Could not retrieve Seller Stripe account via API:", stripeErr?.message)
      }
    }

    if (!liveChecked) {
      const cachedActive =
        profile.stripeAccountStatus === "active" ||
        ownedBands.some((b) => b.stripeAccountId === chosenId && b.stripeAccountStatus === "active")
      return {
        connected: true,
        payoutsEnabled: cachedActive,
        detailsSubmitted: cachedActive,
        status: cachedActive ? "active" : "onboarding",
        stripeAccountId: chosenId,
      }
    }

    const status: SellerStripeStatus["status"] = payoutsEnabled ? "active" : "onboarding"

    if (profile.stripeAccountId !== chosenId || profile.stripeAccountStatus !== status) {
      await db
        .update(profiles)
        .set({ stripeAccountId: chosenId, stripeAccountStatus: status })
        .where(eq(profiles.id, profile.id))
    }

    // Keep owned bands without an active Stripe account synchronized so Admin & Portal views always match
    for (const b of ownedBands) {
      if (!b.stripeAccountId || (status === "active" && b.stripeAccountStatus !== "active")) {
        await db
          .update(bands)
          .set({ stripeAccountId: chosenId, stripeAccountStatus: status, updatedAt: new Date() })
          .where(eq(bands.id, b.id))
      }
    }

    return {
      connected: true,
      payoutsEnabled,
      detailsSubmitted,
      status,
      stripeAccountId: chosenId,
    }
  } catch (err: any) {
    console.error("resolveSellerStripeStatusInternal error:", err)
    return {
      connected: false,
      payoutsEnabled: false,
      detailsSubmitted: false,
      status: "not_connected",
      stripeAccountId: null,
    }
  }
}
