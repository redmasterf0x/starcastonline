import { NextResponse } from "next/server"
import { saveInboundEmail } from "@/lib/firebase/firestore-service"
import { db } from "@/lib/db"
import { profiles, inboxMessages } from "@/lib/db/schema"
import { eq, ilike, or } from "drizzle-orm"
import { Webhook } from "svix"
import { sanitizeInboundEmailHtml } from "@/lib/html-sanitize"

export const dynamic = "force-dynamic"

const FALLBACK_SECRET = "whsec_v1wFaHhwWpBh5huIQY7j/nY9RebAQxX4"

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h1|h2|h3|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

export async function GET() {
  return NextResponse.json({ ok: true, endpoint: "inbound-email-webhook" })
}

export async function POST(req: Request) {
  try {
    const payloadString = (await req.text()).trim()
    if (!payloadString || payloadString === "{}") {
      return NextResponse.json({ ok: true, skipped: true, reason: "Empty payload ignored" })
    }

    const headers = req.headers
    const svix_id = headers.get("svix-id") || headers.get("webhook-id")
    const svix_timestamp = headers.get("svix-timestamp") || headers.get("webhook-timestamp")
    const svix_signature = headers.get("svix-signature") || headers.get("webhook-signature")
    const secret = process.env.RESEND_WEBHOOK_SECRET || FALLBACK_SECRET

    let payload: any = null

    if (secret) {
      if (!svix_id || !svix_timestamp || !svix_signature) {
        return NextResponse.json({ error: "Missing webhook signature headers" }, { status: 401 })
      }
      try {
        const wh = new Webhook(secret)
        const verified = wh.verify(payloadString, {
          "svix-id": svix_id,
          "svix-timestamp": svix_timestamp,
          "svix-signature": svix_signature,
        })
        payload = typeof verified === "string" ? JSON.parse(verified) : verified
      } catch (err: any) {
        console.warn("[Webhook Svix Verify Rejected]:", err?.message)
        return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 })
      }
    } else {
      try {
        payload = JSON.parse(payloadString)
      } catch {
        return NextResponse.json({ ok: true, skipped: true, reason: "Invalid JSON payload" })
      }
    }

    if (!payload || typeof payload !== "object") {
      return NextResponse.json({ ok: true, skipped: true, reason: "Empty object payload" })
    }

    // Ignore outbound Resend delivery/sent/open events — ONLY record inbound received emails
    if (typeof payload.type === "string" && payload.type !== "email.received") {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: `Ignored non-inbound event type: ${payload.type}`,
      })
    }

    const data = payload.data && typeof payload.data === "object" ? payload.data : payload

    // 1. Sender extraction
    let sender =
      data?.from ||
      data?.sender ||
      data?.from_email ||
      data?.headers?.from ||
      data?.headers?.From ||
      payload?.from ||
      payload?.sender ||
      ""
    if (Array.isArray(sender)) {
      sender = sender.join(", ")
    } else if (typeof sender === "object" && sender !== null) {
      sender = sender.email || sender.address || sender.name || ""
    }
    sender = String(sender || "").trim()

    // 2. Recipient extraction
    let recipient =
      data?.to ||
      data?.recipient ||
      data?.headers?.to ||
      data?.headers?.To ||
      payload?.to ||
      ""
    if (Array.isArray(recipient)) {
      recipient = recipient.join(", ")
    } else if (typeof recipient === "object" && recipient !== null) {
      recipient = recipient.email || recipient.address || ""
    }
    recipient = String(recipient || "").trim()

    // 3. Subject & body extraction from payload
    let subject = String(
      data?.subject || data?.headers?.subject || data?.headers?.Subject || payload?.subject || ""
    ).trim()

    let textBody =
      typeof data?.text === "string"
        ? data.text
        : typeof data?.text_body === "string"
          ? data.text_body
          : typeof data?.plain === "string"
            ? data.plain
            : typeof data?.body === "string"
              ? data.body
              : typeof payload?.text === "string"
                ? payload.text
                : ""

    let htmlBody =
      typeof data?.html === "string"
        ? data.html
        : typeof data?.html_body === "string"
          ? data.html_body
          : typeof payload?.html === "string"
            ? payload.html
            : ""

    // 4. Fetch full inbound message content from Resend Receiving API (Resend webhooks only carry metadata!)
    const rawEmailId = data?.email_id || data?.id || payload?.email_id || null
    const emailId =
      typeof rawEmailId === "string" && /^[a-zA-Z0-9_-]{6,120}$/.test(rawEmailId.trim())
        ? rawEmailId.trim()
        : null
    const resendApiKey = process.env.RESEND_API_KEY

    if (emailId && resendApiKey && !resendApiKey.startsWith("re_dummy")) {
      // Retry once briefly if Resend's receiving store is still indexing the body milliseconds after webhook fire
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(`https://api.resend.com/emails/receiving/${emailId}`, {
            headers: { Authorization: `Bearer ${resendApiKey}` },
            cache: "no-store",
          })
          if (res.ok) {
            const resendDoc = await res.json()
            if (resendDoc && typeof resendDoc === "object") {
              if (resendDoc.headers?.from) {
                sender = String(resendDoc.headers.from).trim()
              } else if (resendDoc.from) {
                sender = (
                  Array.isArray(resendDoc.from) ? resendDoc.from.join(", ") : String(resendDoc.from)
                ).trim()
              }
              if (resendDoc.headers?.to) {
                recipient = String(resendDoc.headers.to).trim()
              } else if (resendDoc.to) {
                recipient = (
                  Array.isArray(resendDoc.to) ? resendDoc.to.join(", ") : String(resendDoc.to)
                ).trim()
              }
              if (resendDoc.subject) {
                subject = String(resendDoc.subject).trim()
              }
              if (typeof resendDoc.text === "string" && resendDoc.text.trim()) {
                textBody = resendDoc.text
              }
              if (typeof resendDoc.html === "string" && resendDoc.html.trim()) {
                htmlBody = resendDoc.html
              }
              if (textBody || htmlBody) break
            }
          } else if (res.status === 404 && !payload.type) {
            // Not a received email in Resend Receiving API
            break
          }
        } catch (fetchErr) {
          console.warn("[Resend Receiving API fetch warning]:", fetchErr)
        }
        if (attempt === 0 && !textBody && !htmlBody) {
          await new Promise((r) => setTimeout(r, 600))
        }
      }
    }

    // Reject empty/probe requests that have no real sender email and no message content
    if (!sender.includes("@") && !emailId && !textBody.trim() && !htmlBody.trim()) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: "No valid sender or inbound email content",
      })
    }

    if (!sender) sender = "Unknown Sender"
    if (!recipient) recipient = "support@starcast.online"
    if (!subject) subject = "(No Subject)"

    if (!textBody.trim() && htmlBody.trim()) {
      textBody = stripHtml(htmlBody)
    }
    if (!textBody.trim() && !htmlBody.trim()) {
      textBody = "(No message body)"
    }
    htmlBody = sanitizeInboundEmailHtml(htmlBody)

    // Match recipient to staff member profile in Postgres
    let staffProfileId: string | null = null
    try {
      const cleanRecipient = recipient.toLowerCase().trim()
      const matchedProfiles = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(
          or(
            eq(profiles.staffEmail, cleanRecipient),
            ilike(profiles.staffEmail, `%${cleanRecipient}%`)
          )
        )
        .limit(1)

      if (matchedProfiles.length > 0) {
        staffProfileId = matchedProfiles[0].id
      }
    } catch (matchErr) {
      console.warn("[Staff Match Lookup Warning]:", matchErr)
    }

    // 1. Upsert/deduplicate in Postgres inbox_messages
    try {
      const cleanResendId = emailId ? String(emailId) : null
      if (cleanResendId) {
        const existing = await db
          .select({ id: inboxMessages.id, textBody: inboxMessages.textBody })
          .from(inboxMessages)
          .where(eq(inboxMessages.resendId, cleanResendId))
          .limit(1)

        if (existing.length > 0) {
          if (!existing[0].textBody || existing[0].textBody === "{}" || existing[0].textBody === "(No message body)") {
            await db
              .update(inboxMessages)
              .set({
                fromEmail: sender,
                fromName: sender.split("<")[0].trim().replace(/"/g, "") || null,
                toEmail: recipient,
                subject,
                body: textBody,
                textBody,
                htmlBody: htmlBody || null,
              })
              .where(eq(inboxMessages.id, existing[0].id))
          }
        } else {
          await db.insert(inboxMessages).values({
            resendId: cleanResendId,
            fromEmail: sender,
            fromName: sender.split("<")[0].trim().replace(/"/g, "") || null,
            toEmail: recipient,
            subject,
            body: textBody,
            textBody,
            htmlBody: htmlBody || null,
            staffProfileId: staffProfileId || undefined,
            status: "unread",
            isRead: false,
          })
        }
      } else {
        await db.insert(inboxMessages).values({
          resendId: null,
          fromEmail: sender,
          fromName: sender.split("<")[0].trim().replace(/"/g, "") || null,
          toEmail: recipient,
          subject,
          body: textBody,
          textBody,
          htmlBody: htmlBody || null,
          staffProfileId: staffProfileId || undefined,
          status: "unread",
          isRead: false,
        })
      }
    } catch (dbErr) {
      console.warn("[Postgres inbox_messages Insert Warning]:", dbErr)
    }

    // 2. Save to Cloud Firestore (deduplicated by emailId when present)
    const docId = await saveInboundEmail({
      id: emailId ? String(emailId) : undefined,
      resendEmailId: emailId ? String(emailId) : undefined,
      from: sender,
      to: recipient,
      subject,
      text: textBody,
      html: htmlBody,
      status: "open",
    })

    return NextResponse.json(
      { success: true, message: "Email recorded successfully", id: docId },
      { status: 200 }
    )
  } catch (error: any) {
    console.error("[Webhook Critical Error]:", error)
    return NextResponse.json(
      {
        success: false,
        error: error?.message || String(error),
      },
      { status: 200 }
    )
  }
}
