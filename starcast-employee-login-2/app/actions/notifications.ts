"use server"

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { notifications, profiles, bandEvents, bands, articles } from "@/lib/db/schema"
import { eq, and, desc, sql, count } from "drizzle-orm"
import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { after } from "next/server"
import { sendMassNewTicketEmails, sendMassNewArticleEmails } from "@/lib/email"

async function getSessionUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
}

async function getViewerProfile() {
  const user = await getSessionUser()
  if (!user) return null
  const rows = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1)
  return rows[0] ?? null
}

export type NotificationType =
  | "friend_request"
  | "friend_accepted"
  | "post_star"
  | "post_comment"
  | "comment_reply"
  | "comment_on_your_post"
  | "comment_star"
  | "mention"
  | "band_post"
  | "new_ticket"
  | "new_article"

export type NotificationItem = {
  id: string
  type: NotificationType
  postId: string | null
  commentId: string | null
  friendshipId: string | null
  postTitle: string | null
  snippet: string | null
  isRead: boolean
  createdAt: string
  actor: {
    id: string
    firstName: string
    lastName: string
    profilePic: string | null
    username: string | null
  }
}

/** Internal helper to record a notification if actor != recipient (enforces caller owns actorProfileId or is admin) */
export async function createNotification(data: {
  recipientProfileId: string
  actorProfileId: string
  type: NotificationType
  postId?: string | null
  commentId?: string | null
  friendshipId?: string | null
  postTitle?: string | null
  snippet?: string | null
}) {
  try {
    const viewer = await getViewerProfile()
    if (!viewer) return null
    const isAdmin = Boolean(viewer.isAdmin || viewer.role === "admin")
    if (viewer.id !== data.actorProfileId && !isAdmin) return null

    // Never notify someone about their own actions
    if (data.recipientProfileId === data.actorProfileId) return null

    const [inserted] = await db
      .insert(notifications)
      .values({
        recipientProfileId: data.recipientProfileId,
        actorProfileId: data.actorProfileId,
        type: data.type,
        postId: data.postId || null,
        commentId: data.commentId || null,
        friendshipId: data.friendshipId || null,
        postTitle: data.postTitle || null,
        snippet: data.snippet ? data.snippet.slice(0, 200) : null,
        isRead: false,
      })
      .returning()

    return inserted
  } catch (err) {
    console.error("createNotification error:", err)
    return null
  }
}

/** Get the current user's notifications */
export async function getMyNotifications(limit: number = 30): Promise<NotificationItem[]> {
  try {
    const viewer = await getViewerProfile()
    if (!viewer) return []

    // Auto-clean any stale friend requests where friendship is already accepted or gone
    try {
      await db.execute(sql`
        DELETE FROM notifications
        WHERE type = 'friend_request'
          AND recipient_profile_id = ${viewer.id}
          AND (
            friendship_id IN (SELECT id FROM friendships WHERE status = 'accepted')
            OR friendship_id NOT IN (SELECT id FROM friendships)
          )
      `)
    } catch {
      // Non-fatal
    }

    const rows = await db
      .select({
        notification: notifications,
        actor: {
          id: profiles.id,
          firstName: profiles.firstName,
          lastName: profiles.lastName,
          profilePic: profiles.profilePic,
          username: profiles.username,
        },
      })
      .from(notifications)
      .innerJoin(profiles, eq(profiles.id, notifications.actorProfileId))
      .where(eq(notifications.recipientProfileId, viewer.id))
      .orderBy(desc(notifications.createdAt))
      .limit(limit)

    return rows.map((r) => ({
      id: r.notification.id,
      type: r.notification.type as NotificationType,
      postId: r.notification.postId,
      commentId: r.notification.commentId,
      friendshipId: r.notification.friendshipId,
      postTitle: r.notification.postTitle,
      snippet: r.notification.snippet,
      isRead: r.notification.isRead,
      createdAt: r.notification.createdAt.toISOString(),
      actor: r.actor,
    }))
  } catch (err) {
    console.error("getMyNotifications error:", err)
    return []
  }
}

/** Get unread notification count */
export async function getUnreadNotificationCount(): Promise<number> {
  try {
    const viewer = await getViewerProfile()
    if (!viewer) return 0

    const [{ value }] = await db
      .select({ value: count() })
      .from(notifications)
      .where(and(eq(notifications.recipientProfileId, viewer.id), eq(notifications.isRead, false)))

    return Number(value || 0)
  } catch (err) {
    console.error("getUnreadNotificationCount error:", err)
    return 0
  }
}

/** Mark a specific notification as read */
export async function markNotificationRead(notificationId: string) {
  try {
    const viewer = await getViewerProfile()
    if (!viewer) return { success: false }

    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, notificationId), eq(notifications.recipientProfileId, viewer.id)))

    revalidatePath("/dashboard")
    return { success: true }
  } catch (err) {
    console.error("markNotificationRead error:", err)
    return { success: false }
  }
}

/** Mark all notifications as read */
export async function markAllNotificationsRead() {
  try {
    const viewer = await getViewerProfile()
    if (!viewer) return { success: false }

    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.recipientProfileId, viewer.id))

    revalidatePath("/dashboard")
    return { success: true }
  } catch (err) {
    console.error("markAllNotificationsRead error:", err)
    return { success: false }
  }
}

/** Delete a notification */
export async function deleteNotification(notificationId: string) {
  try {
    const viewer = await getViewerProfile()
    if (!viewer) return { success: false }

    await db
      .delete(notifications)
      .where(and(eq(notifications.id, notificationId), eq(notifications.recipientProfileId, viewer.id)))

    revalidatePath("/dashboard")
    return { success: true }
  } catch (err) {
    console.error("deleteNotification error:", err)
    return { success: false }
  }
}

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://starcast.online"

/**
 * Mass-notify all registered StarCast users (in-app notifications + Resend email broadcast)
 * when a new ticketed event is approved and goes live. Idempotent per eventId.
 */
export async function broadcastNewTicketNotification(eventId: string) {
  try {
    const viewer = await getViewerProfile()
    if (!viewer || (!viewer.isAdmin && viewer.role !== "admin")) {
      return { success: false, skipped: true }
    }

    const existing = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.type, "new_ticket"), eq(notifications.postId, eventId)))
      .limit(1)

    if (existing.length > 0) {
      return { success: true, skipped: true }
    }

    const [row] = await db
      .select({
        event: bandEvents,
        bandName: bands.name,
      })
      .from(bandEvents)
      .leftJoin(bands, eq(bands.id, bandEvents.bandId))
      .where(eq(bandEvents.id, eventId))
      .limit(1)

    if (!row || (row.event.status !== "active" && row.event.status !== "sold_out")) {
      return { success: false, skipped: true }
    }

    const allProfiles = await db
      .select({
        id: profiles.id,
        userId: profiles.userId,
        email: profiles.email,
        isAdmin: profiles.isAdmin,
      })
      .from(profiles)

    if (allProfiles.length === 0) {
      return { success: true, notifiedCount: 0 }
    }

    const actorProfile =
      allProfiles.find((p) => row.event.ownerUserId && p.userId === row.event.ownerUserId) ||
      allProfiles.find((p) => p.isAdmin) ||
      allProfiles[0]

    const organizerName = row.bandName || row.event.organizerName || "Top City Tickets"
    const formattedDate = new Date(row.event.eventDate).toLocaleDateString("en-US", {
      timeZone: "America/Chicago",
      month: "short",
      day: "numeric",
      year: "numeric",
    })
    const priceLabel =
      row.event.priceCents > 0 ? `$${(row.event.priceCents / 100).toFixed(2)}` : "FREE"
    const encodedTitle = `${row.event.title}||/events/${row.event.id}||${organizerName}`
    const snippet = `${formattedDate} at ${row.event.venueName} • ${priceLabel}${row.event.vipEnabled ? " • ★ VIP Available" : ""}`.slice(
      0,
      200
    )

    const values = allProfiles.map((p) => ({
      recipientProfileId: p.id,
      actorProfileId: actorProfile.id,
      type: "new_ticket" as const,
      postId: row.event.id,
      postTitle: encodedTitle,
      snippet,
      isRead: false,
    }))

    for (let i = 0; i < values.length; i += 250) {
      await db.insert(notifications).values(values.slice(i, i + 250))
    }

    // Run branded email broadcast via Next.js after() so Cloud Run keeps CPU alive until sends finish
    const ticketEmailArgs = {
      recipients: allProfiles.map((p) => p.email),
      organizerName,
      eventTitle: row.event.title,
      venueName: row.event.venueName,
      venueAddress: row.event.venueAddress,
      eventDate: row.event.eventDate,
      startTime: row.event.startTime,
      priceCents: row.event.priceCents,
      vipEnabled: row.event.vipEnabled,
      eventUrl: `${baseUrl}/events/${row.event.id}`,
    }
    after(async () => {
      try {
        await sendMassNewTicketEmails(ticketEmailArgs)
      } catch (err) {
        console.error("sendMassNewTicketEmails background error:", err)
      }
    })

    return { success: true, notifiedCount: values.length }
  } catch (err) {
    console.error("broadcastNewTicketNotification error:", err)
    return { success: false }
  }
}

/**
 * Mass-notify all registered StarCast users (in-app notifications + Resend email broadcast)
 * when a new article is published/approved. Idempotent per articleId.
 */
export async function broadcastNewArticleNotification(articleId: string) {
  try {
    const viewer = await getViewerProfile()
    if (!viewer || (!viewer.isAdmin && viewer.role !== "admin")) {
      return { success: false, skipped: true }
    }

    const existing = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.type, "new_article"), eq(notifications.postId, articleId)))
      .limit(1)

    if (existing.length > 0) {
      return { success: true, skipped: true }
    }

    const [art] = await db.select().from(articles).where(eq(articles.id, articleId)).limit(1)
    if (!art || !art.approved) {
      return { success: false, skipped: true }
    }

    const allProfiles = await db
      .select({
        id: profiles.id,
        userId: profiles.userId,
        email: profiles.email,
        firstName: profiles.firstName,
        lastName: profiles.lastName,
        isAdmin: profiles.isAdmin,
      })
      .from(profiles)

    if (allProfiles.length === 0) {
      return { success: true, notifiedCount: 0 }
    }

    const authorProfile =
      allProfiles.find((p) => art.authorId && p.id === art.authorId) ||
      allProfiles.find((p) => p.userId === art.userId) ||
      allProfiles.find((p) => p.isAdmin) ||
      allProfiles[0]

    const authorDisplayName =
      `${authorProfile.firstName || ""} ${authorProfile.lastName || ""}`.trim() || "StarCast Editorial"

    const articlePath = `/articles/${art.slug || art.id}`
    const encodedTitle = `${art.title}||${articlePath}||${authorDisplayName}`
    const rawPreview = (art.subtitle || art.excerpt || art.content || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 180)

    const values = allProfiles.map((p) => ({
      recipientProfileId: p.id,
      actorProfileId: authorProfile.id,
      type: "new_article" as const,
      postId: art.id,
      postTitle: encodedTitle,
      snippet: rawPreview || null,
      isRead: false,
    }))

    for (let i = 0; i < values.length; i += 250) {
      await db.insert(notifications).values(values.slice(i, i + 250))
    }

    // Run branded email broadcast via Next.js after() so Cloud Run keeps CPU alive until sends finish
    const articleEmailArgs = {
      recipients: allProfiles.map((p) => p.email),
      articleTitle: art.title,
      subtitle: art.subtitle,
      excerpt: art.excerpt || rawPreview,
      authorName: authorDisplayName,
      articleUrl: `${baseUrl}${articlePath}`,
    }
    after(async () => {
      try {
        await sendMassNewArticleEmails(articleEmailArgs)
      } catch (err) {
        console.error("sendMassNewArticleEmails background error:", err)
      }
    })

    return { success: true, notifiedCount: values.length }
  } catch (err) {
    console.error("broadcastNewArticleNotification error:", err)
    return { success: false }
  }
}
