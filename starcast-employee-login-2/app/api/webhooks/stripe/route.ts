import { NextResponse } from "next/server"
import { stripe } from "@/lib/stripe"
import { verifyAndFulfillTicketOrder } from "@/app/actions/ticket-purchase"
import { verifyAndFulfillDoorCardSale } from "@/app/actions/band-tickets"
import { verifySponsorPayment } from "@/app/actions/stripe"

export const dynamic = "force-dynamic"

export async function GET() {
  return NextResponse.json({ ok: true, endpoint: "stripe-webhook" })
}

export async function POST(req: Request) {
  try {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
    if (!webhookSecret) {
      console.error("[Stripe Webhook] STRIPE_WEBHOOK_SECRET is not configured")
      return NextResponse.json({ error: "Webhook secret not configured" }, { status: 500 })
    }

    const signature = req.headers.get("stripe-signature")
    if (!signature) {
      return NextResponse.json({ error: "Missing stripe-signature header" }, { status: 400 })
    }

    const rawBody = await req.text()
    let event: ReturnType<typeof stripe.webhooks.constructEvent>
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)
    } catch (err: any) {
      console.warn("[Stripe Webhook] Signature verification failed:", err?.message)
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 })
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as {
        id?: string
        payment_status?: string
        metadata?: Record<string, string | undefined> | null
      }

      if (session?.id && session.payment_status === "paid") {
        const meta = session.metadata || {}
        if (meta.sale_channel === "in_person_card") {
          const res = await verifyAndFulfillDoorCardSale(`card-door:${session.id}`, {
            skipRevalidate: true,
          })
          if (!res.success) {
            console.error("[Stripe Webhook] Door card fulfillment error:", res.error)
          }
        } else if (meta.order_id) {
          const res = await verifyAndFulfillTicketOrder(session.id, { skipRevalidate: true })
          if (!res.success) {
            console.error("[Stripe Webhook] Ticket fulfillment error:", res.error)
          }
        } else if (meta.sponsor_id) {
          const res = await verifySponsorPayment(session.id)
          if (!res.success) {
            console.error("[Stripe Webhook] Sponsor fulfillment error:", res.error)
          }
        }
      }
    }

    return NextResponse.json({ received: true })
  } catch (err: any) {
    console.error("[Stripe Webhook] Handler error:", err)
    return NextResponse.json({ error: "Webhook handler error" }, { status: 500 })
  }
}
