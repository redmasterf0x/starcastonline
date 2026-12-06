"use server"

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { profiles, user as userTable } from "@/lib/db/schema"
import { getFirebaseAuth } from "@/lib/firebase/admin"
import { and, eq, ne } from "drizzle-orm"
import { headers } from "next/headers"
import crypto from "crypto"
import { createAndSetBetterAuthSession } from "@/lib/auth-session-cookie"

async function getViewer() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
}

/**
 * Verify a Firebase ID token and link the phone number to the current logged-in user.
 * Used during onboarding or profile editing.
 */
export async function verifyFirebasePhoneForProfile(idToken: string) {
  try {
    const viewer = await getViewer()
    if (!viewer) {
      return { success: false, message: "You must be signed in to verify your phone." }
    }

    const firebaseAuth = getFirebaseAuth()
    const decoded = await firebaseAuth.verifyIdToken(idToken)

    if (!decoded.phone_number) {
      return { success: false, message: "No phone number associated with this verification." }
    }

    const phone = decoded.phone_number

    // Ensure no other user already owns this verified phone number
    const conflictingUser = await db
      .select({ id: userTable.id })
      .from(userTable)
      .where(and(eq(userTable.phoneNumber, phone), ne(userTable.id, viewer.id)))
      .limit(1)

    if (conflictingUser.length > 0) {
      return {
        success: false,
        message: "This phone number is already linked to another StarCast account.",
      }
    }

    await db
      .update(profiles)
      .set({ phone, phoneVerified: true })
      .where(eq(profiles.userId, viewer.id))

    await db
      .update(userTable)
      .set({ phoneNumber: phone, phoneNumberVerified: true })
      .where(eq(userTable.id, viewer.id))

    return { success: true, phone, message: "Phone number verified and linked successfully!" }
  } catch (err: any) {
    console.error("[Firebase Phone Auth] Error verifying token for profile:", err)
    return { success: false, message: err?.message || "Verification failed." }
  }
}

/**
 * Sign in or sign up a user using a verified Firebase Phone ID token.
 * Used on the /login and /signup pages.
 */
export async function loginWithFirebasePhone(idToken: string) {
  try {
    const firebaseAuth = getFirebaseAuth()
    const decoded = await firebaseAuth.verifyIdToken(idToken)

    if (!decoded.phone_number) {
      return { success: false, message: "No phone number found in token." }
    }

    const phone = decoded.phone_number

    // Find existing user by verified phone on user table
    const existingUsers = await db
      .select()
      .from(userTable)
      .where(eq(userTable.phoneNumber, phone))
      .limit(1)

    let userId: string

    if (existingUsers.length > 0) {
      userId = existingUsers[0].id
      await db.update(userTable).set({ phoneNumberVerified: true }).where(eq(userTable.id, userId))
      await db.update(profiles).set({ phoneVerified: true }).where(eq(profiles.userId, userId))
    } else {
      // Only match existing profile if that phone number was previously verified!
      const existingProfiles = await db
        .select()
        .from(profiles)
        .where(and(eq(profiles.phone, phone), eq(profiles.phoneVerified, true)))
        .limit(1)

      if (existingProfiles.length > 0) {
        userId = existingProfiles[0].userId
        await db.update(userTable).set({ phoneNumber: phone, phoneNumberVerified: true }).where(eq(userTable.id, userId))
      } else {
        // Create new user and profile
        userId = crypto.randomUUID().replace(/-/g, "")
        const cleanDigits = phone.replace(/\D/g, "")
        const tempEmail = `${cleanDigits}@phone.starcast.online`
        const tempName = `Member ${cleanDigits.slice(-4)}`

        await db.insert(userTable).values({
          id: userId,
          name: tempName,
          email: tempEmail,
          emailVerified: true,
          phoneNumber: phone,
          phoneNumberVerified: true,
        })

        const baseHandle = `user${cleanDigits.slice(-4)}`
        await db.insert(profiles).values({
          userId,
          email: tempEmail,
          firstName: "StarCast",
          lastName: "Member",
          username: `${baseHandle}${Math.floor(100 + Math.random() * 900)}`,
          phone,
          phoneVerified: true,
          onboardingCompleted: false,
        })
      }
    }

    await createAndSetBetterAuthSession(userId)

    const [prof] = await db
      .select({ onboardingCompleted: profiles.onboardingCompleted })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1)

    return {
      success: true,
      message: "Phone verified successfully! Signing you in...",
      redirectUrl: prof?.onboardingCompleted ? "/dashboard" : "/onboarding",
    }
  } catch (err: any) {
    console.error("[Firebase Phone Auth] Error signing in with phone:", err)
    return { success: false, message: err?.message || "Failed to sign in with phone." }
  }
}
