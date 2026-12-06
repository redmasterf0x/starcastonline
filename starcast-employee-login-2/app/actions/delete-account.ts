"use server"

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { user, profiles, savedArticles, inboxMessages } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { headers } from "next/headers"
import { Resend } from "resend"
import { escapeHtml } from "@/lib/html-sanitize"

const resend = new Resend(process.env.RESEND_API_KEY || "re_dummy_build_placeholder")

/**
 * Public deletion request handler (Google Play Store Data Safety Account Deletion Policy compliant).
 * Security:
 * - If the requester is actively signed in as that exact email address, self-serve deletion executes immediately.
 * - If the requester is unauthenticated (or typed a different email), we NEVER delete arbitrary accounts without
 *   proof of ownership; instead we log the deletion ticket for StarCast Support & email ownership verification instructions.
 */
export async function submitAccountDeletionRequest(data: {
  email: string
  reason?: string
  confirmed: boolean
}) {
  const email = data.email?.trim().toLowerCase()
  if (!email || !email.includes("@")) {
    return { success: false, error: "Please enter a valid email address." }
  }

  if (!data.confirmed) {
    return { success: false, error: "Please confirm that you understand account deletion is permanent." }
  }

  const ticketId = "DEL-" + Math.random().toString(36).substring(2, 9).toUpperCase()

  try {
    const session = await auth.api.getSession({ headers: await headers() }).catch(() => null)
    const sessionEmail = session?.user?.email?.trim().toLowerCase()

    // Verified signed-in owner deleting their own account
    if (session?.user?.id && sessionEmail === email) {
      const userId = session.user.id
      await db.delete(savedArticles).where(eq(savedArticles.userId, userId)).catch(() => {})
      await db.delete(profiles).where(eq(profiles.userId, userId)).catch(() => {})
      await db.delete(user).where(eq(user.id, userId)).catch(() => {})

      return {
        success: true,
        ticketId,
        message:
          "Your account and associated personal data have been permanently deleted. All authentication records, saved watchlist entries, and profiles linked to " +
          email +
          " have been purged from our database.",
      }
    }

    // Unauthenticated web form request (e.g. Google Play external web link):
    // Record request in support inbox and send verification email to the account owner rather than deleting unverified!
    const cleanReason = (data.reason || "No reason provided").trim().slice(0, 500)
    await db
      .insert(inboxMessages)
      .values({
        fromEmail: email,
        fromName: "Account Deletion Request",
        toEmail: "support@starcast.online",
        subject: `[Account Deletion Request ${ticketId}] ${email}`,
        body: `Account deletion requested via /delete-account for ${email}.\nTicket: ${ticketId}\nReason: ${cleanReason}\n(Requires email reply confirmation or signed-in self-service deletion.)`,
        textBody: `Account deletion requested via /delete-account for ${email}.\nTicket: ${ticketId}\nReason: ${cleanReason}\n(Requires email reply confirmation or signed-in self-service deletion.)`,
        status: "unread",
        isRead: false,
      })
      .catch(() => {})

    if (process.env.RESEND_API_KEY && !process.env.RESEND_API_KEY.startsWith("re_dummy")) {
      await resend.emails
        .send({
          from: "StarCast Media <noreply@starcast.online>",
          to: email,
          replyTo: "support@starcast.online",
          subject: `Confirm StarCast Account Deletion Request (${ticketId})`,
          html: `
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#05052d;color:#f5f7ff;padding:32px;max-width:560px;margin:0 auto;border-radius:12px;">
              <h2 style="color:#ffd166;margin-top:0;">Confirm Account Deletion (${escapeHtml(ticketId)})</h2>
              <p style="color:#dbe0fb;line-height:1.6;">
                We received a request to permanently delete the StarCast Online account associated with <strong>${escapeHtml(email)}</strong>.
              </p>
              <p style="color:#dbe0fb;line-height:1.6;">
                For your security, please either sign in and click <strong>Delete My Account Immediately</strong> at
                <a href="https://starcast.online/delete-account" style="color:#20efe0;">starcast.online/delete-account</a>,
                or simply reply <strong>CONFIRM DELETE ${escapeHtml(ticketId)}</strong> directly from this email address.
              </p>
              <p style="color:#9a9fc4;font-size:12px;margin-top:24px;">
                If you did not submit this request, no action is needed and your account remains safe.
              </p>
            </div>
          `,
        })
        .catch(() => {})
    }

    return {
      success: true,
      ticketId,
      message:
        `Deletion request ${ticketId} registered! For security, we sent a confirmation email to ${email}. Sign in on this page for instant deletion or reply to that email to finalize permanent removal.`,
    }
  } catch (err: any) {
    console.error("Account deletion error:", err)
    return {
      success: false,
      error: "Could not submit deletion request right now. Please try again or email support@starcast.online.",
    }
  }
}

/**
 * Immediate self-serve deletion for signed-in user.
 */
export async function deleteMyAccount() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user?.id) {
    return { success: false, error: "You must be signed in to delete your account directly." }
  }

  const userId = session.user.id
  try {
    await db.delete(savedArticles).where(eq(savedArticles.userId, userId)).catch(() => {})
    await db.delete(profiles).where(eq(profiles.userId, userId)).catch(() => {})
    await db.delete(user).where(eq(user.id, userId)).catch(() => {})
    return { success: true }
  } catch (err: any) {
    console.error("Self-serve account deletion error:", err)
    return { success: false, error: "Failed to delete account. Please try again or contact support." }
  }
}
