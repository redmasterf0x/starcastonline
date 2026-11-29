import { NextRequest, NextResponse } from "next/server"
import { POST as handleInboundWebhook } from "@/app/api/webhooks/inbound-email/route"

// Allow Resend to verify the webhook endpoint
export async function GET() {
  return NextResponse.json({ status: "ok", endpoint: "email-inbound" })
}

// Delegate to the unified verified Resend Receiving inbound handler
export async function POST(req: NextRequest) {
  return handleInboundWebhook(req)
}
