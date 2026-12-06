import { NextRequest, NextResponse } from "next/server"
import crypto from "crypto"
import { sweepMatureTicketEscrowsInternal } from "@/lib/escrow-sweep"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || ""
  const cronSecret = process.env.CRON_SECRET?.trim()
  const expected = cronSecret ? `Bearer ${cronSecret}` : ""

  if (
    !cronSecret ||
    authHeader.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected))
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const summary = await sweepMatureTicketEscrowsInternal()
    return NextResponse.json({ ok: true, ...summary })
  } catch (err: any) {
    console.error("escrow-payouts cron error:", err)
    return NextResponse.json(
      { ok: false, error: "Escrow sweep failed" },
      { status: 500 }
    )
  }
}
