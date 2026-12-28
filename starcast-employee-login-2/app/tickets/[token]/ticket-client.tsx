"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { authClient } from "@/lib/auth-client"
import { ResponsiveHeader } from "@/components/responsive-header"
import { Footer } from "@/components/footer"
import { EventLocationMap } from "@/components/tickets/event-location-map"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Printer,
  Calendar,
  Clock,
  MapPin,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Share2,
  Check,
  Music,
  ArrowLeft,
  Download,
  Scissors,
} from "lucide-react"

interface TicketClientProps {
  ticket: {
    id: string
    ticketNumber: number
    ticketTier?: string
    intendedEventDate?: Date | string | null
    qrToken: string
    holderName: string
    holderEmail: string
    status: string
    checkedInAt: Date | null
    createdAt: Date
  }
  siblingTickets?: Array<{
    id: string
    ticketNumber: number
    qrToken: string
    ticketTier?: string
    status: string
  }>
  event: {
    id: string
    title: string
    description: string | null
    venueName: string
    venueAddress: string | null
    eventDate: Date
    doorsOpenTime: string | null
    startTime: string | null
    priceCents: number
    totalInventory: number
    vipEnabled?: boolean
    vipTableBarService?: boolean
    vipFoodService?: boolean
    vipPerksNote?: string | null
    ageRestriction: string | null
    flyerUrl: string | null
    recurrenceFrequency?: string | null
    status: string
  }
  band: {
    id: string
    name: string
    slug: string | null
    logoUrl: string | null
    type: string | null
  }
  order: {
    id: string
    buyerName?: string
    buyerEmail?: string
    ticketTier?: string
    quantity: number
    unitPriceCents?: number
    totalCents: number
    status?: string
    createdAt: Date
  }
  qrDataUrl: string
  isNewPurchase?: boolean
}

export function TicketClient({
  ticket,
  siblingTickets = [],
  event,
  band,
  order,
  qrDataUrl,
  isNewPurchase = false,
}: TicketClientProps) {
  const { data: session } = authClient.useSession()
  const [copied, setCopied] = useState(false)

  const eventDate = new Date(ticket.intendedEventDate || event.eventDate)
  const isRecurringFlex =
    event.recurrenceFrequency === "weekly" ||
    event.recurrenceFrequency === "monthly" ||
    event.recurrenceFrequency === "yearly"
  const flexPeriodLabel =
    event.recurrenceFrequency === "monthly"
      ? "month"
      : event.recurrenceFrequency === "yearly"
        ? "year"
        : "week"
  const formattedDate = eventDate.toLocaleDateString("en-US", {
    timeZone: "America/Chicago",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  })

  function handlePrint() {
    window.print()
  }

  function handleShare() {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const isCancelledOrRefunded =
    ticket.status === "cancelled" ||
    ticket.status === "refunded" ||
    order.status === "refunded" ||
    order.status === "cancelled" ||
    event.status === "cancelled"
  const isPendingEvent = event.status === "pending_approval"
  const isValid = ticket.status === "valid" && !isCancelledOrRefunded && !isPendingEvent
  const isCheckedIn = ticket.status === "checked_in" && !isCancelledOrRefunded
  const resolvedUnitPriceCents =
    order.unitPriceCents !== undefined
      ? order.unitPriceCents
      : order.quantity > 0
        ? Math.round(order.totalCents / order.quantity)
        : event.priceCents

  return (
    <div className="min-h-screen text-[#f5f7ff] flex flex-col justify-between bg-[#05051f]">
      {/* Screen-only Header */}
      <div className="print:hidden">
        <ResponsiveHeader />
      </div>

      <main className="w-full max-w-4xl mx-auto px-4 py-8 sm:py-12 flex-1 flex flex-col items-center">
        {/* Celebration Banner for new purchase */}
        {isNewPurchase && (
          <div className="w-full max-w-2xl mb-6 p-4 sm:p-5 rounded-xl bg-[#22b573]/15 border border-[#22b573]/40 text-[#22b573] flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-4 print:hidden">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-sm sm:text-base">Ticket Confirmed &amp; Ready!</p>
                <p className="text-xs sm:text-sm text-[#f5f7ff]/90 leading-relaxed">
                  {session?.user ? (
                    <>
                      We emailed you a copy of your pass, and it&apos;s saved in your{" "}
                      <Link href="/tickets" className="underline font-semibold text-[#ffd166] hover:text-white">
                        My Tickets
                      </Link>{" "}
                      wallet. Show this QR code at the door for entry.
                    </>
                  ) : (
                    <>
                      Your QR pass is ready right here and a copy has been emailed to you —{" "}
                      <strong className="text-white">no account needed!</strong> Screenshot or print this pass to show at the door.
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {session?.user && (
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="border-[#22b573]/50 bg-[#05051f]/60 text-[#f5f7ff] hover:bg-[#22b573]/20 font-semibold"
                >
                  <Link href="/tickets">My Tickets</Link>
                </Button>
              )}
              <Button
                onClick={handlePrint}
                size="sm"
                className="bg-[#22b573] hover:bg-[#1a935c] text-black font-semibold shrink-0"
              >
                <Printer className="w-4 h-4 mr-1.5" /> Print
              </Button>
            </div>
          </div>
        )}

        {/* Multi-ticket Order Switcher (so guests who bought 2+ tickets can view/print every QR pass without an account) */}
        {siblingTickets.length > 1 && (
          <div className="w-full max-w-2xl mb-5 rounded-2xl border border-[#20efe0]/35 bg-[#0c0c3f]/80 p-3.5 flex flex-wrap items-center justify-between gap-2.5 print:hidden">
            <span className="text-xs font-bold text-[#20efe0]">
              Your Order ({siblingTickets.length} Passes):
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {siblingTickets.map((sib, idx) => {
                const isCurrent = sib.qrToken === ticket.qrToken
                return (
                  <Link
                    key={sib.id}
                    href={`/tickets/${sib.qrToken}${isNewPurchase ? "?purchased=1" : ""}`}
                    className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-colors ${isCurrent
                        ? "bg-[#ea6f2a] text-white shadow-sm"
                        : "bg-[#05052d] border border-[#20205a] text-[#dbe0fb] hover:border-[#20efe0]/60"
                      }`}
                  >
                    Pass {idx + 1} (#{sib.ticketNumber})
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        {/* Action Toolbar (Screen only) */}
        <div className="w-full max-w-2xl mb-6 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-4">
            <Link
              href="/tickets"
              className="text-xs sm:text-sm text-[#9a9fc4] hover:text-[#f5f7ff] flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Tickets
            </Link>
            <Link
              href={`/events/${event.id}`}
              className="text-xs sm:text-sm text-[#20efe0] hover:underline"
            >
              Event Page
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <Button
              onClick={handleShare}
              variant="outline"
              size="sm"
              className="border-[#20205a] bg-[#0c0c3f]/60 text-[#f5f7ff] hover:bg-[#20205a]"
            >
              {copied ? <Check className="w-4 h-4 mr-1.5 text-emerald-400" /> : <Share2 className="w-4 h-4 mr-1.5" />}
              {copied ? "Link Copied" : "Share"}
            </Button>

            <Button
              onClick={handlePrint}
              size="sm"
              className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-semibold shadow-lg shadow-[#ea6f2a]/20"
            >
              <Printer className="w-4 h-4 mr-1.5" /> Print Ticket
            </Button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* TICKET CONTAINER (Top City Tickets Neon Cyan / Magenta / Gold Theme)      */}
        {/* ========================================================================= */}
        <div
          id="printable-ticket"
          style={{
            backgroundColor: "#080912",
            backgroundImage:
              "radial-gradient(circle at 12% 18%, rgba(232,67,213,0.22) 0, rgba(232,67,213,0.22) 2.5px, transparent 4px), radial-gradient(circle at 86% 24%, rgba(45,226,230,0.24) 0, rgba(45,226,230,0.24) 2.5px, transparent 4px), radial-gradient(circle at 24% 84%, rgba(235,208,103,0.22) 0, rgba(235,208,103,0.22) 2px, transparent 3.5px), radial-gradient(circle at 74% 82%, rgba(232,67,213,0.20) 0, rgba(232,67,213,0.20) 2px, transparent 3.5px), linear-gradient(135deg, #070811 0%, #101128 55%, #090814 100%)",
            WebkitPrintColorAdjust: "exact",
            printColorAdjust: "exact",
          }}
          className="relative w-full max-w-2xl rounded-2xl overflow-hidden border-2 border-[#2de2e6] shadow-[0_0_32px_rgba(45,226,230,0.2)] transition-all print:max-w-none print:shadow-none"
        >
          {/* Top City Tickets Gradient Bar */}
          <div
            style={{
              background: "linear-gradient(90deg, #2de2e6 0%, #e843d5 50%, #ebd067 100%)",
              WebkitPrintColorAdjust: "exact",
              printColorAdjust: "exact",
            }}
            className="h-2 w-full"
          />

          {/* Top Cosmic Broadcast Header */}
          <div className="relative bg-gradient-to-r from-[#080912]/90 via-[#121330]/85 to-[#080912]/90 border-b border-[#2de2e6]/35 p-6 sm:p-8 text-center print:p-5">
            <div className="flex items-center justify-between gap-4 mb-3">
              <div className="flex items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/top-city-tickets-horizontal.webp"
                  alt="Top City Tickets"
                  className="h-10 sm:h-11 w-auto object-contain"
                />
              </div>

              {isValid && (
                <Badge className="bg-[#2de2e6]/15 text-[#2de2e6] border border-[#2de2e6]/60 font-mono font-bold">
                  ★ OFFICIAL TICKET
                </Badge>
              )}
              {isCheckedIn && (
                <Badge className="bg-[#e843d5]/20 text-[#ff7af0] border border-[#e843d5]/60 font-mono font-bold">
                  ✓ CHECKED IN
                </Badge>
              )}
              {isCancelledOrRefunded && (
                <Badge className="bg-red-500/20 text-red-400 border border-red-500/40 font-mono">
                  ✕ VOID / REFUNDED
                </Badge>
              )}
              {isPendingEvent && !isCancelledOrRefunded && (
                <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono">
                  ⏳ PENDING APPROVAL
                </Badge>
              )}
            </div>

            <p className="text-xs uppercase tracking-wider text-[#e843d5] font-extrabold mb-1">
              {band.name} Presents
            </p>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[#ebd067] mb-2">
              {event.title}
            </h1>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {event.ageRestriction && (
                <span className="inline-block text-[11px] px-3 py-0.5 rounded-full bg-[#2de2e6]/15 text-[#2de2e6] border border-[#2de2e6]/45 font-bold">
                  {event.ageRestriction}
                </span>
              )}
              {isRecurringFlex && (
                <span className="inline-block text-[11px] px-3 py-0.5 rounded-full bg-[#e843d5]/20 text-[#ff8bf2] border border-[#e843d5]/60 font-extrabold uppercase tracking-wider">
                  ↻ Flex Pass &bull; Valid Any {flexPeriodLabel}
                </span>
              )}
            </div>

            {ticket.ticketTier === "vip" && (
              <div className="mt-4 mx-auto max-w-md rounded-xl border border-[#ebd067] bg-[#ebd067]/15 px-4 py-2 text-center">
                <p className="text-xs sm:text-sm font-black uppercase tracking-wider text-[#ebd067]">
                  ★ VIP TABLE PASS &bull;{" "}
                  {[
                    event.vipTableBarService !== false ? "TABLE BAR SERVICE" : "",
                    event.vipFoodService !== false ? "FOOD SERVICE" : "",
                  ]
                    .filter(Boolean)
                    .join(" & ") || "VIP HOSPITALITY"}
                </p>
                {event.vipPerksNote && (
                  <p className="text-[11px] text-[#f5f7ff] mt-0.5">
                    {event.vipPerksNote}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Ticket Body & QR Section */}
          <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-6 items-center print:p-6 print:grid-cols-3">
            {/* Left 2 Cols: Event & Attendee Details */}
            <div className="md:col-span-2 space-y-4 print:col-span-2">
              <div className="grid grid-cols-2 gap-4 pb-4 border-b border-[#2de2e6]/25">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#2de2e6] font-bold">
                    {isRecurringFlex ? "Selected Date (Flex)" : "Date"}
                  </p>
                  <p className="text-sm sm:text-base font-bold text-[#f5f7ff]">
                    {formattedDate}
                  </p>
                  {isRecurringFlex && (
                    <p className="text-[11px] text-[#2de2e6] mt-0.5 leading-snug">
                      Miss it? Unused QR pass works any future {flexPeriodLabel}.
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#2de2e6] font-bold">
                    Showtime
                  </p>
                  <p className="text-sm sm:text-base font-bold text-[#f5f7ff]">
                    {event.startTime || "8:00 PM"}
                    {event.doorsOpenTime ? ` (Doors: ${event.doorsOpenTime})` : ""}
                  </p>
                </div>
              </div>

              <div className="pb-4 border-b border-[#2de2e6]/25">
                <p className="text-[11px] uppercase tracking-wider text-[#e843d5] font-bold">
                  Venue &amp; Location
                </p>
                <p className="text-base font-bold text-[#f5f7ff]">{event.venueName}</p>
                {event.venueAddress && (
                  <p className="text-xs text-[#a6b1d8]">{event.venueAddress}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#2de2e6] font-bold">
                    Ticket Holder
                  </p>
                  <p className="text-sm font-bold text-[#f5f7ff] truncate">
                    {ticket.holderName}
                  </p>
                  <p className="text-xs text-[#a6b1d8] truncate">{ticket.holderEmail}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#e843d5] font-bold">
                    Ticket Number
                  </p>
                  <p className="text-sm font-mono font-black text-[#ebd067]">
                    #{String(ticket.ticketNumber).padStart(3, "0")}
                    {ticket.ticketTier === "vip" ? " • VIP" : ` / ${event.totalInventory}`}
                  </p>
                  <p className="text-xs text-[#a6b1d8]">
                    {resolvedUnitPriceCents > 0
                      ? `$${(resolvedUnitPriceCents / 100).toFixed(2)} Paid`
                      : "Free Admission"}
                  </p>
                </div>
              </div>
            </div>

            {/* Right 1 Col: Scannable QR Code */}
            <div className={`flex flex-col items-center justify-center p-4 rounded-xl bg-white text-black border-2 border-[#2de2e6] shadow-[0_0_16px_rgba(45,226,230,0.25)] print:p-2.5 ${isCancelledOrRefunded ? "opacity-35 grayscale" : ""}`}>
              {isCancelledOrRefunded ? (
                <div className="w-40 h-40 flex flex-col items-center justify-center font-mono text-xs text-red-700 border-2 border-dashed border-red-500 p-3 text-center font-bold">
                  <AlertCircle className="w-7 h-7 mb-1.5 text-red-600" />
                  TICKET CANCELLED / REFUNDED
                </div>
              ) : qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Scannable Ticket QR Code"
                  className="w-40 h-40 object-contain rounded-md"
                />
              ) : (
                <div className="w-40 h-40 flex items-center justify-center font-mono text-xs text-black border border-black">
                  {ticket.qrToken.slice(0, 12)}
                </div>
              )}
              <p className="mt-2 text-[10px] font-mono tracking-wider uppercase text-black font-semibold text-center">
                {isCancelledOrRefunded ? "Not Valid For Entry" : isPendingEvent ? "Awaiting Event Approval" : "Scan at Door"}
              </p>
              <p className="text-[9px] font-mono text-gray-700 text-center truncate max-w-[150px]">
                {ticket.qrToken.slice(0, 8)}...
              </p>
            </div>
          </div>

          {/* Scissor / Cut Line Divider (Print Only) */}
          <div className="hidden print:flex items-center gap-2 px-6 py-2 text-[#2de2e6] text-[10px] border-t-2 border-dashed border-[#2de2e6]/60">
            <Scissors className="w-3 h-3" />
            <span>Cut along dashed line for physical door stub</span>
          </div>

          {/* Ticket Footer & Security Terms */}
          <div className="bg-[#060711]/95 border-t border-[#2de2e6]/30 p-4 sm:p-6 text-xs text-[#a6b1d8] flex flex-col sm:flex-row items-center justify-between gap-3 print:p-4">
            <div className="space-y-1 text-center sm:text-left">
              <p className="font-bold text-[#ebd067]">
                Top City Tickets &bull; Powered by StarCast Media
              </p>
              <p className="text-[11px] text-[#a6b1d8]">
                Present QR code or physical printout for admission. Non-transferable without organizer approval.
              </p>
            </div>
            <div className="text-center sm:text-right shrink-0">
              <span className="font-mono text-[10px] text-[#2de2e6] block">
                ID: {ticket.id.slice(0, 8)}
              </span>
              <span className="text-[10px] text-[#a6b1d8]">
                Issued: {new Date(ticket.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Venue Mini Map & Directions (Screen Only) */}
        {(event.venueAddress || event.venueName) && (
          <div className="w-full max-w-2xl mt-6 print:hidden">
            <EventLocationMap
              venueName={event.venueName}
              venueAddress={event.venueAddress}
              compact
            />
          </div>
        )}

        {/* Optional Free Account Prompt for Guest Ticket Buyers (Screen Only) */}
        {!session?.user && (
          <div className="w-full max-w-2xl mt-6 rounded-2xl border border-[#20205a] bg-[#0c0c3f]/75 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
            <div className="space-y-1">
              <p className="text-sm font-extrabold text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#ffd166] shrink-0" />
                Save all your tickets in one place (Optional)
              </p>
              <p className="text-xs text-[#9a9fc4] leading-relaxed">
                You don&apos;t need an account to use this pass. If you create a free StarCast account with the same email anytime, this ticket will automatically appear in your <strong className="text-[#dbe0fb]">My Tickets</strong> wallet.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                asChild
                size="sm"
                className="bg-[#ffd166] hover:bg-[#f5c242] text-[#05051f] font-extrabold rounded-xl h-9 px-3.5 text-xs"
              >
                <Link href="/signup?redirect=/tickets">Create Free Account</Link>
              </Button>
              <Button
                asChild
                size="sm"
                variant="outline"
                className="border-[#20205a] bg-[#05052d] text-[#dbe0fb] hover:bg-[#20205a]/60 rounded-xl h-9 px-3 text-xs"
              >
                <Link href="/login?redirect=/tickets">Sign In</Link>
              </Button>
            </div>
          </div>
        )}

        {/* Print Stylesheet Overrides — bright real ticket-stock look on paper (keeps dark neon on web) */}
        <style jsx global>{`
          @media print {
            * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            body {
              background: #ffffff !important;
            }
            .public-shell,
            main {
              padding: 0 !important;
              margin: 0 !important;
              background: #ffffff !important;
            }
            #printable-ticket {
              margin: 16px auto !important;
              background: linear-gradient(135deg, #ffffff 0%, #fffdf5 65%, #f0fdfa 100%) !important;
              border: 2px solid #0891b2 !important;
              color: #0f172a !important;
              box-shadow: none !important;
            }
            #printable-ticket > div:nth-child(2) {
              background: #f8fafc !important;
              border-color: #cbd5e1 !important;
            }
            #printable-ticket h1 {
              color: #0f172a !important;
            }
            #printable-ticket p,
            #printable-ticket span {
              color: #1e293b !important;
            }
            #printable-ticket img[alt="Top City Tickets"] {
              background: #0c0e28 !important;
              padding: 4px 8px !important;
              border-radius: 6px !important;
            }
          }
        `}</style>
      </main>

      {/* Screen-only Footer */}
      <div className="print:hidden">
        <Footer />
      </div>
    </div>
  )
}
