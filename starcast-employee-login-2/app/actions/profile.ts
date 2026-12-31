"use server"

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { profiles, savedArticles, articles } from "@/lib/db/schema"
import { and, desc, eq } from "drizzle-orm"
import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { PROFILE_FRAMES, PROFILE_BANNERS } from "@/lib/profile-progression"
import { computeUserLevelProgress } from "@/lib/profile-progression-server"

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error("Unauthorized")
  return session.user.id
}

/**
 * Ensure a profiles row exists for the signed-in user.
 * Called right after sign-up (and safe to call any time).
 */
export async function ensureProfile(firstName: string, lastName: string) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error("Unauthorized")

  const existing = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.userId, session.user.id))
    .limit(1)

  if (existing.length === 0) {
    await db.insert(profiles).values({
      userId: session.user.id,
      email: session.user.email,
      firstName,
      lastName,
    })
  }
}

/** Get the signed-in user's profile. */
export async function getMyProfile() {
  const userId = await getUserId()
  const rows = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1)
  return rows[0] ?? null
}

/** Update the signed-in user's editable profile fields. */
export async function updateMyProfile(fields: {
  firstName?: string
  lastName?: string
  phone?: string
  bio?: string
  location?: string
  website?: string
  profilePic?: string
}) {
  const userId = await getUserId()
  const [current] = await db
    .select({ phone: profiles.phone, username: profiles.username })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1)

  let safeWebsite: string | null | undefined = undefined
  if (fields.website !== undefined) {
    const trimmed = fields.website.trim()
    if (!trimmed) {
      safeWebsite = ""
    } else if (/^https?:\/\//i.test(trimmed)) {
      safeWebsite = trimmed
    } else if (!trimmed.includes(":") && trimmed.includes(".")) {
      safeWebsite = `https://${trimmed}`
    } else {
      throw new Error("Website URL must start with https:// or http://")
    }
  }

  const phoneChanged =
    fields.phone !== undefined && fields.phone.trim() !== (current?.phone || "").trim()

  await db
    .update(profiles)
    .set({
      ...(fields.firstName !== undefined && { firstName: fields.firstName.trim() }),
      ...(fields.lastName !== undefined && { lastName: fields.lastName.trim() }),
      ...(fields.phone !== undefined && { phone: fields.phone.trim() }),
      ...(phoneChanged && { phoneVerified: false }),
      ...(fields.bio !== undefined && { bio: fields.bio }),
      ...(fields.location !== undefined && { location: fields.location.trim() }),
      ...(safeWebsite !== undefined && { website: safeWebsite }),
      ...(fields.profilePic !== undefined && { profilePic: fields.profilePic }),
    })
    .where(eq(profiles.userId, userId))

  if (current?.username) {
    revalidatePath(`/u/${current.username}`)
  }
  revalidatePath(`/profile/${userId}`)
  revalidatePath("/dashboard")
}

/** Get the signed-in user's saved articles with title/slug. */
export async function getMySavedArticles() {
  const userId = await getUserId()
  const rows = await db
    .select({
      id: savedArticles.id,
      articleId: savedArticles.articleId,
      createdAt: savedArticles.createdAt,
      title: articles.title,
      slug: articles.slug,
    })
    .from(savedArticles)
    .innerJoin(articles, eq(savedArticles.articleId, articles.id))
    .where(eq(savedArticles.userId, userId))
    .orderBy(desc(savedArticles.createdAt))
  return rows
}

/** Remove one of the signed-in user's saved articles. */
export async function removeSavedArticle(savedId: string) {
  const userId = await getUserId()
  await db
    .delete(savedArticles)
    .where(and(eq(savedArticles.id, savedId), eq(savedArticles.userId, userId)))
}

/** Send 6-digit SMS verification code to link/verify phone on dashboard profile. */
export async function sendProfilePhoneCode(phone: string) {
  const { sendPhoneCode } = await import("@/app/actions/onboarding")
  return sendPhoneCode(phone)
}

/** Verify SMS code and mark phone as verified on profile and user record. */
export async function verifyProfilePhoneCode(code: string) {
  const { verifyPhoneCode } = await import("@/app/actions/onboarding")
  return verifyPhoneCode(code)
}

/** Equip an unlocked avatar frame and/or hero banner on the signed-in user's profile. */
export async function equipProfileCosmetics(input: {
  frameId?: string
  bannerId?: string
}) {
  try {
    const userId = await getUserId()
    const [profileRow] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1)

    if (!profileRow) {
      return { success: false, error: "Profile not found." }
    }

    const isAdmin = Boolean(profileRow.isAdmin || profileRow.role === "admin")
    const progression = await computeUserLevelProgress(profileRow)

    let nextFrame = profileRow.equippedFrame || "none"
    let nextBanner = profileRow.equippedBanner || "cosmic-grid"

    if (input.frameId !== undefined) {
      const frame = PROFILE_FRAMES.find((f) => f.id === input.frameId)
      if (!frame) return { success: false, error: "Unknown avatar frame." }
      if (!isAdmin && progression.level < frame.unlockLevel) {
        return {
          success: false,
          error: `"${frame.name}" unlocks at Level ${frame.unlockLevel} (you are Level ${progression.level}).`,
        }
      }
      nextFrame = frame.id
    }

    if (input.bannerId !== undefined) {
      const banner = PROFILE_BANNERS.find((b) => b.id === input.bannerId)
      if (!banner) return { success: false, error: "Unknown profile banner." }
      if (!isAdmin && progression.level < banner.unlockLevel) {
        return {
          success: false,
          error: `"${banner.name}" unlocks at Level ${banner.unlockLevel} (you are Level ${progression.level}).`,
        }
      }
      nextBanner = banner.id
    }

    await db
      .update(profiles)
      .set({
        equippedFrame: nextFrame,
        equippedBanner: nextBanner,
      })
      .where(eq(profiles.id, profileRow.id))

    if (profileRow.username) {
      revalidatePath(`/u/${profileRow.username}`)
    }
    revalidatePath(`/profile/${profileRow.userId}`)
    revalidatePath("/dashboard")

    return {
      success: true,
      equippedFrame: nextFrame,
      equippedBanner: nextBanner,
    }
  } catch (err: any) {
    console.error("equipProfileCosmetics error:", err)
    return { success: false, error: err?.message || "Failed to equip profile cosmetics." }
  }
}


