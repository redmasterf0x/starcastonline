"use server"

import { stripe } from "@/lib/stripe"
import { db } from "@/lib/db"
import { profiles, bands } from "@/lib/db/schema"
import { eq, and } from "drizzle-orm"
import { requireViewer } from "@/lib/permissions"
import { revalidatePath } from "next/cache"
import {
  resolveSellerStripeStatusInternal,
  type SellerStripeStatus,
} from "@/lib/seller-stripe-internal"

export type { SellerStripeStatus }

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://starcast.online"
const sellerCentralUrl = `${baseUrl}/tickets/seller-central`

/**
 * Auth-guarded server action wrapper for Seller Stripe status.
 * Internal server code should call resolveSellerStripeStatusInternal from @/lib/seller-stripe-internal.
 */
export async function resolveSellerStripeStatusForUser(userId: string): Promise<SellerStripeStatus> {
  const viewer = await requireViewer()
  if (viewer.userId !== userId && !viewer.isAdmin) {
    throw new Error("Forbidden")
  }
  return resolveSellerStripeStatusInternal(userId)
}

/** Returns the current Stripe Connect payout status for the signed-in seller */
export async function getSellerStripeStatus(): Promise<SellerStripeStatus> {
  const viewer = await requireViewer()
  return resolveSellerStripeStatusInternal(viewer.userId)
}

/** Starts or resumes Stripe Connect Express onboarding directly from Ticket Seller Central */
export async function startSellerStripeOnboarding(): Promise<{
  success: boolean
  url?: string
  error?: string
}> {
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

    const approvedBands = await db
      .select({
        id: bands.id,
        name: bands.name,
        stripeAccountId: bands.stripeAccountId,
      })
      .from(bands)
      .where(and(eq(bands.ownerUserId, viewer.userId), eq(bands.ticketingStatus, "approved")))

    const isApproved =
      profile.ticketingStatus === "approved" || approvedBands.length > 0 || viewer.isAdmin

    if (!isApproved) {
      return {
        success: false,
        error: "Your Ticket Seller application must be approved before linking Stripe.",
      }
    }

    const existingStatus = await resolveSellerStripeStatusInternal(viewer.userId)
    let stripeAccountId =
      existingStatus.stripeAccountId ||
      profile.stripeAccountId ||
      approvedBands.find((b) => b.stripeAccountId)?.stripeAccountId ||
      null

    if (!stripeAccountId) {
      const displayName =
        profile.sellerOrganizerName?.trim() ||
        approvedBands[0]?.name ||
        `${profile.firstName || ""} ${profile.lastName || ""}`.trim() ||
        profile.username ||
        profile.email ||
        "StarCast Ticket Seller"

      const account = await stripe.accounts.create({
        type: "express",
        country: "US",
        email: profile.email || undefined,
        business_type: "individual",
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        business_profile: {
          name: displayName,
          url: `${baseUrl}/tickets`,
          mcc: "7922",
        },
        metadata: {
          user_id: viewer.userId,
          profile_id: profile.id,
          role: "ticket_seller",
        },
      })

      stripeAccountId = account.id
    }

    await db
      .update(profiles)
      .set({
        stripeAccountId,
        stripeAccountStatus: profile.stripeAccountStatus === "active" ? "active" : "onboarding",
      })
      .where(eq(profiles.id, profile.id))

    const accountLink = await stripe.accountLinks.create({
      account: stripeAccountId,
      refresh_url: `${sellerCentralUrl}?stripe=refresh`,
      return_url: `${sellerCentralUrl}?stripe=success`,
      type: "account_onboarding",
    })

    revalidatePath("/tickets/seller-central")
    return { success: true, url: accountLink.url }
  } catch (err: any) {
    console.error("startSellerStripeOnboarding error:", err)
    return { success: false, error: err?.message || "Failed to start Stripe onboarding" }
  }
}

/** Opens the seller's Stripe Express Payout Dashboard */
export async function openSellerStripeDashboard(): Promise<{
  success: boolean
  url?: string
  error?: string
}> {
  try {
    const viewer = await requireViewer()

    const status = await resolveSellerStripeStatusInternal(viewer.userId)
    if (!status.stripeAccountId) {
      return { success: false, error: "No Stripe payout account linked yet." }
    }

    const loginLink = await stripe.accounts.createLoginLink(status.stripeAccountId)
    return { success: true, url: loginLink.url }
  } catch (err: any) {
    console.error("openSellerStripeDashboard error:", err)
    return { success: false, error: err?.message || "Failed to open Stripe dashboard" }
  }
}
