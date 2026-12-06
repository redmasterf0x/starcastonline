"use server"

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { user as userTable, verification, profiles as profilesTable } from "@/lib/db/schema"
import { and, desc, eq, gt } from "drizzle-orm"
import { headers } from "next/headers"
import { sendVerificationEmail } from "@/lib/email"
import { createAndSetBetterAuthSession } from "@/lib/auth-session-cookie"
import crypto from "crypto"

export type ResendVerificationResult = {
  success: boolean
  message: string
}

export async function resendVerificationEmailAction(email: string): Promise<ResendVerificationResult> {
  const cleanEmail = email.trim().toLowerCase()
  if (!cleanEmail) {
    return { success: false, message: "Please provide a valid email address." }
  }

  try {
    const users = await db
      .select({ id: userTable.id, email: userTable.email, emailVerified: userTable.emailVerified })
      .from(userTable)
      .where(eq(userTable.email, cleanEmail))
      .limit(1)

    if (users.length === 0) {
      return {
        success: false,
        message: "No account found with that email. Please create an account on the signup page.",
      }
    }

    const foundUser = users[0]

    if (foundUser.emailVerified) {
      return {
        success: true,
        message: "Your email is already verified! You can sign in with Google or Phone.",
      }
    }

    try {
      await auth.api.sendVerificationEmail({
        body: {
          email: cleanEmail,
          callbackURL: "/onboarding",
        },
        headers: await headers(),
      })
      return {
        success: true,
        message: `Verification link sent to ${cleanEmail}! Please check your inbox and spam folder.`,
      }
    } catch (authApiError) {
      console.warn("[AUTH ACTION] Better Auth API error, generating direct token fallback:", authApiError)
    }

    const token = crypto.randomBytes(32).toString("hex")
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)

    await db.insert(verification).values({
      id: crypto.randomUUID(),
      identifier: foundUser.id,
      value: token,
      expiresAt,
    })

    const baseUrl =
      process.env.BETTER_AUTH_URL ||
      process.env.NEXT_PUBLIC_BASE_URL ||
      "https://starcast.online"

    const verifyUrl = `${baseUrl.replace(/\/$/, "")}/api/auth/verify-email?token=${token}&callbackURL=/onboarding`

    await sendVerificationEmail(cleanEmail, verifyUrl)

    return {
      success: true,
      message: `Verification email sent to ${cleanEmail}! Please check your inbox and spam folder.`,
    }
  } catch (err: any) {
    console.error("[AUTH ACTION] Unexpected error in resendVerificationEmailAction:", err)
    return {
      success: false,
      message: "Failed to send verification email. Please try again or use Google sign in.",
    }
  }
}

/**
 * Send SMS OTP code for phone login / signup (rate-limited to prevent SMS bombing).
 */
export async function sendSmsOtpAction(phoneNumber: string): Promise<{ success: boolean; message: string }> {
  const clean = phoneNumber.replace(/[^\d+]/g, "")
  if (clean.replace(/\D/g, "").length < 10 || clean.replace(/\D/g, "").length > 15) {
    return { success: false, message: "Please enter a valid phone number including country code (e.g. +1...)." }
  }

  try {
    // Rate limit: max 1 send per 60s and max 4 sends per 15m per phone number
    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000)
    const recentCodes = await db
      .select({ createdAt: verification.createdAt })
      .from(verification)
      .where(and(eq(verification.identifier, `phone:${clean}`), gt(verification.createdAt, fifteenMinAgo)))
      .orderBy(desc(verification.createdAt))
      .limit(5)

    if (recentCodes.length >= 4) {
      return {
        success: false,
        message: "Too many verification codes requested. Please wait 15 minutes or use Google sign-in.",
      }
    }
    if (recentCodes[0]?.createdAt && Date.now() - recentCodes[0].createdAt.getTime() < 60 * 1000) {
      return {
        success: false,
        message: "Please wait 60 seconds before requesting another SMS code.",
      }
    }

    const { sendSms, sendTwilioVerification, isVerifyConfigured, isSmsConfigured } = await import("@/lib/sms")
    if (!isSmsConfigured()) {
      return { success: false, message: "SMS service is currently unavailable. Please use Google to sign in." }
    }

    if (isVerifyConfigured()) {
      const vRes = await sendTwilioVerification(clean)
      if (vRes.ok) {
        await db.insert(verification).values({
          id: crypto.randomUUID(),
          identifier: `phone:${clean}`,
          value: "twilio-verify",
          expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        })
        return { success: true, message: `Verification code sent to ${clean}!` }
      }
      console.warn("[AUTH ACTION] Twilio Verify failed, falling back to direct SMS:", vRes.error)
    }

    const code = String(crypto.randomInt(100000, 1000000))
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000)

    await db.insert(verification).values({
      id: crypto.randomUUID(),
      identifier: `phone:${clean}`,
      value: `${code}:0`, // code:failedAttempts
      expiresAt,
    })

    const res = await sendSms(clean, `Your StarCast Media login code is ${code}. It expires in 5 minutes.`)
    if (!res.ok && !res.skipped) {
      return { success: false, message: "Could not send SMS code. Please check your phone number and try again." }
    }

    return { success: true, message: `Verification code sent to ${clean}!` }
  } catch (err: any) {
    console.error("[AUTH ACTION] Error in sendSmsOtpAction:", err)
    return { success: false, message: "Failed to send SMS code." }
  }
}

/**
 * Verify SMS OTP code and create/log in the user with a signed Better Auth session cookie.
 */
export async function verifySmsOtpAction(
  phoneNumber: string,
  code: string
): Promise<{ success: boolean; message: string; redirectUrl?: string }> {
  const clean = phoneNumber.replace(/[^\d+]/g, "")
  const entered = code.trim().replace(/\D/g, "")

  if (!clean || entered.length !== 6) {
    return { success: false, message: "Please enter a valid 6-digit code." }
  }

  try {
    const { checkTwilioVerification, isVerifyConfigured } = await import("@/lib/sms")
    let codeApproved = false

    if (isVerifyConfigured()) {
      const vCheck = await checkTwilioVerification(clean, entered)
      if (vCheck.ok && vCheck.approved) {
        codeApproved = true
      }
    }

    if (!codeApproved) {
      const records = await db
        .select()
        .from(verification)
        .where(eq(verification.identifier, `phone:${clean}`))
        .orderBy(desc(verification.createdAt))
        .limit(1)

      const record = records[0]
      if (record && record.expiresAt.getTime() >= Date.now() && record.value !== "twilio-verify") {
        const [storedCode, attemptsStr] = record.value.split(":")
        const attempts = Number(attemptsStr || "0")
        if (attempts >= 5) {
          await db.delete(verification).where(eq(verification.id, record.id))
          return {
            success: false,
            message: "Too many incorrect attempts. Please request a new code.",
          }
        }
        const match =
          storedCode.length === entered.length &&
          crypto.timingSafeEqual(Buffer.from(storedCode), Buffer.from(entered))
        if (match) {
          codeApproved = true
          await db.delete(verification).where(eq(verification.id, record.id))
        } else {
          await db
            .update(verification)
            .set({ value: `${storedCode}:${attempts + 1}` })
            .where(eq(verification.id, record.id))
        }
      }
    }

    if (!codeApproved) {
      return { success: false, message: "Invalid or expired verification code. Please try again." }
    }

    const existingUsers = await db
      .select()
      .from(userTable)
      .where(eq(userTable.phoneNumber, clean))
      .limit(1)

    let userId: string

    if (existingUsers.length > 0) {
      userId = existingUsers[0].id
      await db.update(userTable).set({ phoneNumberVerified: true }).where(eq(userTable.id, userId))
      await db.update(profilesTable).set({ phoneVerified: true }).where(eq(profilesTable.userId, userId))
    } else {
      const existingProfiles = await db
        .select()
        .from(profilesTable)
        .where(and(eq(profilesTable.phone, clean), eq(profilesTable.phoneVerified, true)))
        .limit(1)

      if (existingProfiles.length > 0) {
        userId = existingProfiles[0].userId
        await db.update(userTable).set({ phoneNumber: clean, phoneNumberVerified: true }).where(eq(userTable.id, userId))
      } else {
        userId = crypto.randomUUID().replace(/-/g, "")
        const tempEmail = `${clean.replace(/\D/g, "")}@phone.starcast.online`
        const tempName = `Member ${clean.slice(-4)}`

        await db.insert(userTable).values({
          id: userId,
          name: tempName,
          email: tempEmail,
          emailVerified: true,
          phoneNumber: clean,
          phoneNumberVerified: true,
        })

        const baseHandle = `user${clean.slice(-4)}`
        await db.insert(profilesTable).values({
          userId,
          email: tempEmail,
          firstName: "StarCast",
          lastName: "Member",
          username: `${baseHandle}${Math.floor(100 + Math.random() * 900)}`,
          phone: clean,
          phoneVerified: true,
          onboardingCompleted: false,
        })
      }
    }

    await createAndSetBetterAuthSession(userId)

    const [prof] = await db
      .select({ onboardingCompleted: profilesTable.onboardingCompleted })
      .from(profilesTable)
      .where(eq(profilesTable.userId, userId))
      .limit(1)

    return {
      success: true,
      message: "Phone verified successfully! Signing in...",
      redirectUrl: prof?.onboardingCompleted ? "/dashboard" : "/onboarding",
    }
  } catch (err: any) {
    console.error("[AUTH ACTION] Error in verifySmsOtpAction:", err)
    return { success: false, message: "Failed to verify phone code." }
  }
}
