import { NextRequest, NextResponse } from "next/server"
import crypto from "crypto"

function verifyTwilioSignatureForUrl(url: string, authToken: string, twilioSig: string, body: string): boolean {
  const params = Object.fromEntries(new URLSearchParams(body))
  const sortedKeys = Object.keys(params).sort()
  const signingStr = url + sortedKeys.map((k) => k + params[k]).join("")

  const expected = crypto
    .createHmac("sha1", authToken)
    .update(signingStr)
    .digest("base64")

  const a = Buffer.from(expected)
  const b = Buffer.from(twilioSig)
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function twilioSignatureValid(req: NextRequest, body: string): boolean {
  const authToken = process.env.TWILIO_AUTH_TOKEN
  if (!authToken) return false

  const twilioSig = req.headers.get("x-twilio-signature")
  if (!twilioSig) return false

  const parsed = new URL(req.url)
  const fwdProto = (req.headers.get("x-forwarded-proto") || "https").split(",")[0].trim()
  const fwdHost = (req.headers.get("x-forwarded-host") || req.headers.get("host") || parsed.host).split(",")[0].trim()
  const publicUrl = `${fwdProto}://${fwdHost}${parsed.pathname}${parsed.search}`
  const canonicalUrl = `${process.env.NEXT_PUBLIC_BASE_URL || "https://starcast.online"}${parsed.pathname}${parsed.search}`

  return (
    verifyTwilioSignatureForUrl(publicUrl, authToken, twilioSig, body) ||
    verifyTwilioSignatureForUrl(canonicalUrl, authToken, twilioSig, body) ||
    verifyTwilioSignatureForUrl(req.url, authToken, twilioSig, body)
  )
}

export async function POST(req: NextRequest) {
  const body = await req.text()

  if (process.env.NODE_ENV === "production") {
    if (!twilioSignatureValid(req, body)) {
      console.log("[twilio-webhook] invalid signature — rejected")
      return new NextResponse("Forbidden", { status: 403 })
    }
  }

  const params = Object.fromEntries(new URLSearchParams(body))
  const { MessageSid, MessageStatus, To, ErrorCode, ErrorMessage } = params

  console.log("[twilio-webhook] status update:", {
    MessageSid,
    MessageStatus,
    To,
    ErrorCode: ErrorCode || null,
    ErrorMessage: ErrorMessage || null,
  })

  if (MessageStatus === "failed" || MessageStatus === "undelivered") {
    console.log(
      `[twilio-webhook] DELIVERY FAILURE — to: ${To}, sid: ${MessageSid}, code: ${ErrorCode}, msg: ${ErrorMessage}`
    )
  }

  return new NextResponse(null, { status: 200 })
}
