"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { issuePhysicalPrintTickets } from "@/app/actions/band-tickets"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ArrowLeft, Printer, Plus, Loader2, QrCode, Scissors } from "lucide-react"

interface PrintableTicket {
  id: string
  orderId: string
  ticketNumber: number
  ticketTier?: string
  qrToken: string
  holderName: string
  status: string
  unitPriceCents: number
  source: "physical_presale" | "door_cash" | "door_card"
  qrDataUrl: string
}

interface PrintTicketsClientProps {
  event: {
    id: string
    title: string
    venueName: string
    venueAddress: string | null
    eventDate: string
    doorsOpenTime: string | null
    startTime: string | null
    priceCents: number
    vipEnabled?: boolean
    vipPriceCents?: number
    totalInventory: number
    remainingInventory: number
    ageRestriction: string | null
    status?: string
  }
  organizerName: string
  canGeneratePhysical?: boolean
  initialOrderId?: string | null
  initialSource?: string | null
  tickets: PrintableTicket[]
}

export function PrintTicketsClient({
  event,
  organizerName,
  canGeneratePhysical = true,
  initialOrderId = null,
  initialSource = null,
  tickets,
}: PrintTicketsClientProps) {
  const router = useRouter()
  const [qty, setQty] = useState(10)
  const [label, setLabel] = useState("Physical Pre-Sale Ticket")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [onlyValidPresale, setOnlyValidPresale] = useState(true)
  const [printStyle, setPrintStyle] = useState<"topcity" | "inksaver">("topcity")
  const [orderFilter, setOrderFilter] = useState<string | null>(initialOrderId)
  const [sourceTab, setSourceTab] = useState<"all" | "physical_presale" | "door_cash" | "door_card">(() => {
    if (
      initialSource === "physical_presale" ||
      initialSource === "door_cash" ||
      initialSource === "door_card"
    ) {
      return initialSource
    }
    return "all"
  })

  const formattedDate = new Date(event.eventDate).toLocaleDateString("en-US", {
    timeZone: "America/Chicago",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  })

  const isApprovedEvent = event.status === "active" || event.status === "sold_out"

  const presaleCount = tickets.filter((t) => t.source === "physical_presale").length
  const doorCashCount = tickets.filter((t) => t.source === "door_cash").length
  const doorCardCount = tickets.filter((t) => t.source === "door_card").length

  const visibleTickets = isApprovedEvent
    ? tickets.filter((t) => {
      if (orderFilter && t.orderId !== orderFilter) return false
      if (sourceTab !== "all" && t.source !== sourceTab) return false
      if (onlyValidPresale && t.source === "physical_presale" && t.status !== "valid") {
        return false
      }
      return true
    })
    : []

  async function handleMintBatch(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await issuePhysicalPrintTickets({
        eventId: event.id,
        quantity: qty,
        label,
      })
      if (!res.success) {
        setError(res.error || "Failed to generate physical tickets.")
      } else {
        router.refresh()
      }
    } catch (err: any) {
      setError(err?.message || "Failed to generate physical tickets.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#05051f] text-[#f5f7ff] print:min-h-0 print:bg-white print:text-black">
      {/* Screen-only Controls */}
      <div className="print:hidden max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Link
              href="/tickets/seller-central"
              className="inline-flex items-center gap-1.5 text-sm text-[#9a9fc4] hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Seller Central
            </Link>
            <Link
              href={`/portal/events/${event.id}`}
              className="inline-flex items-center gap-1.5 text-sm text-[#20efe0] hover:underline"
            >
              <QrCode className="w-4 h-4" />
              Door Scanner
            </Link>
          </div>

          <Button
            type="button"
            onClick={() => window.print()}
            disabled={visibleTickets.length === 0}
            className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-extrabold rounded-xl h-10 px-5 text-sm shadow-lg"
          >
            <Printer className="w-4 h-4 mr-2" />
            Print {visibleTickets.length} Ticket{visibleTickets.length === 1 ? "" : "s"}
          </Button>
        </div>

        <div className="rounded-3xl border border-[#20205a] bg-[#0c0c3f]/90 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white">
                Print Physical &amp; In-Person Tickets
              </h1>
              <p className="text-xs sm:text-sm text-[#9a9fc4]">
                {organizerName} &mdash; <strong className="text-white">{event.title}</strong> ({formattedDate}) &bull;{" "}
                <span className="font-mono text-[#20efe0]">
                  {event.remainingInventory} / {event.totalInventory} inventory remaining
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-xl bg-[#05052d] border border-[#20205a] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPrintStyle("topcity")}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors ${printStyle === "topcity"
                      ? "bg-[#2de2e6] text-[#080912]"
                      : "text-[#9a9fc4] hover:text-white"
                    }`}
                >
                  Top City Color Theme
                </button>
                <button
                  type="button"
                  onClick={() => setPrintStyle("inksaver")}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors ${printStyle === "inksaver"
                      ? "bg-white text-black"
                      : "text-[#9a9fc4] hover:text-white"
                    }`}
                >
                  Ink-Saver B&amp;W
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#cbd0f2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyValidPresale}
                  onChange={(e) => setOnlyValidPresale(e.target.checked)}
                  className="rounded border-[#20205a]"
                />
                Hide already-scanned pre-sale tickets
              </label>
            </div>
          </div>

          {/* Filter Tabs: Physical Pre-Sale vs In-Person Door Cash vs In-Person Card */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="inline-flex flex-wrap rounded-xl bg-[#05052d] border border-[#20205a] p-1 gap-1 text-xs">
              {(
                [
                  { id: "all", label: `All (${tickets.length})` },
                  { id: "physical_presale", label: `Physical Pre-Sale (${presaleCount})` },
                  { id: "door_cash", label: `Door Cash (${doorCashCount})` },
                  { id: "door_card", label: `In-Person Card (${doorCardCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSourceTab(tab.id)
                    setOrderFilter(null)
                  }}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${sourceTab === tab.id && !orderFilter
                      ? "bg-[#ea6f2a] text-white"
                      : "text-[#9a9fc4] hover:text-white"
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {orderFilter && (
              <div className="flex items-center gap-2 rounded-xl border border-[#20efe0]/40 bg-[#20efe0]/10 px-3 py-1.5 text-xs text-[#20efe0]">
                <span className="font-bold">Showing selected in-person order</span>
                <button
                  type="button"
                  onClick={() => setOrderFilter(null)}
                  className="underline font-extrabold hover:text-white"
                >
                  Show All
                </button>
              </div>
            )}
          </div>

          {!isApprovedEvent ? (
            <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/45 text-amber-200 text-xs sm:text-sm">
              <strong>Waiting for StarCast Admin Approval:</strong> Physical &amp; in-person QR tickets unlock for generation and printing as soon as StarCast Admin approves this event.
            </div>
          ) : canGeneratePhysical ? (
            <form
              onSubmit={handleMintBatch}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-3 border-t border-[#20205a]/70"
            >
              <div className="sm:col-span-3">
                <Label htmlFor="phys-qty" className="text-xs text-[#9a9fc4]">
                  Quantity to Generate
                </Label>
                <Input
                  id="phys-qty"
                  type="number"
                  min="1"
                  max={Math.max(1, Math.min(200, event.remainingInventory))}
                  value={String(qty)}
                  onChange={(e) => setQty(Math.max(1, parseInt(e.target.value || "1", 10)))}
                  className="mt-1 h-10 bg-[#05052d] border-[#20205a] text-[#f5f7ff] rounded-xl font-mono"
                />
              </div>

              <div className="sm:col-span-5">
                <Label htmlFor="phys-label" className="text-xs text-[#9a9fc4]">
                  Ticket Label / Batch Note (printed on stub)
                </Label>
                <Input
                  id="phys-label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Physical Pre-Sale Ticket"
                  className="mt-1 h-10 bg-[#05052d] border-[#20205a] text-[#f5f7ff] rounded-xl"
                />
              </div>

              <div className="sm:col-span-4">
                <Button
                  type="submit"
                  disabled={busy || event.remainingInventory <= 0}
                  className="w-full h-10 rounded-xl bg-[#20efe0] hover:bg-[#19cbbd] text-[#05051f] font-extrabold text-xs"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
                  ) : (
                    <Plus className="w-4 h-4 mr-1.5" />
                  )}
                  {event.remainingInventory <= 0 ? "Sold Out" : "Generate Printable Batch"}
                </Button>
              </div>
            </form>
          ) : null}

          {error && (
            <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs">
              {error}
            </div>
          )}

          <p className="text-[11px] text-[#9a9fc4] flex items-center gap-1.5">
            <Scissors className="w-3.5 h-3.5 text-[#ffd166] shrink-0" />
            Every physical ticket has its own unique QR code, reserves 1 spot from your event inventory, carries 0% online fee, and scans straight into your Door Scanner at the venue.
          </p>
        </div>
      </div>

      {/* Printable Sheet — Single Column, True Concert-Ticket Proportions (6.25" x 2.2", 4 per US Letter sheet) */}
      <div className="max-w-4xl mx-auto px-4 pb-12 print:max-w-none print:p-0 print:m-0">
        {visibleTickets.length === 0 ? (
          <div className="print:hidden rounded-3xl border border-dashed border-[#20205a] bg-[#0c0c3f]/40 p-12 text-center text-sm text-[#9a9fc4]">
            No printable tickets match your current filter. Generate a physical pre-sale batch above or record an in-person door sale.
          </div>
        ) : (
          <div className="print-ticket-sheet flex flex-col items-center gap-5 print:block">
            {visibleTickets.map((t, idx) => {
              const isTopCity = printStyle === "topcity"
              const shouldPageBreakAfter = (idx + 1) % 4 === 0 && idx < visibleTickets.length - 1
              return (
                <div
                  key={t.id}
                  style={
                    isTopCity
                      ? {
                        backgroundColor: "#080912",
                        backgroundImage:
                          "radial-gradient(circle at 12% 18%, rgba(232,67,213,0.22) 0, rgba(232,67,213,0.22) 2px, transparent 3px), radial-gradient(circle at 26% 78%, rgba(45,226,230,0.26) 0, rgba(45,226,230,0.26) 2.5px, transparent 3.5px), radial-gradient(circle at 64% 16%, rgba(235,208,103,0.24) 0, rgba(235,208,103,0.24) 2px, transparent 3px), radial-gradient(circle at 78% 82%, rgba(232,67,213,0.20) 0, rgba(232,67,213,0.20) 2px, transparent 3px), radial-gradient(circle at 46% 52%, rgba(45,226,230,0.14) 0, rgba(45,226,230,0.14) 1.5px, transparent 2.5px), linear-gradient(135deg, #070811 0%, #101128 55%, #090814 100%)",
                        WebkitPrintColorAdjust: "exact",
                        printColorAdjust: "exact",
                      }
                      : undefined
                  }
                  className={`${
                    isTopCity
                      ? "topcity-ticket relative break-inside-avoid w-full max-w-[6.25in] min-h-[2.15in] print:w-[6.25in] print:h-[2.15in] print:mx-auto print:mb-[0.2in] rounded-2xl border-2 border-[#2de2e6] text-white px-6 py-4 pt-5 flex items-stretch justify-between gap-5 shadow-[0_0_24px_rgba(45,226,230,0.18)] overflow-hidden print:shadow-none"
                      : "topcity-ticket break-inside-avoid w-full max-w-[6.25in] min-h-[2.15in] print:w-[6.25in] print:h-[2.15in] print:mx-auto print:mb-[0.2in] rounded-xl border-2 border-dashed border-[#20efe0]/50 bg-white text-black px-6 py-4 flex items-stretch justify-between gap-5 shadow-md print:border-black print:shadow-none print:rounded-none"
                  }${shouldPageBreakAfter ? " print-break-after" : ""}`}
                >
                  {/* Top Neon Gradient Accent Strip (Top City Theme) */}
                  {isTopCity && (
                    <div
                      style={{
                        background: "linear-gradient(90deg, #2de2e6 0%, #e843d5 50%, #ebd067 100%)",
                        WebkitPrintColorAdjust: "exact",
                        printColorAdjust: "exact",
                      }}
                      className="absolute top-0 left-0 right-0 h-1.5"
                    />
                  )}

                  {/* Decorative Ticket-Stub Notches (matching the Top City Tickets logo cutout) */}
                  {isTopCity && (
                    <>
                      <div className="pointer-events-none absolute -left-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#05051f] print:bg-white border-r-2 border-[#2de2e6]" />
                      <div className="pointer-events-none absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#05051f] print:bg-white border-l-2 border-[#2de2e6]" />
                    </>
                  )}

                  <div className="flex-1 min-w-0 flex flex-col justify-between space-y-1.5 pl-1">
                    <div
                      className={`flex items-center justify-between gap-2 pb-1.5 border-b ${isTopCity ? "border-[#2de2e6]/30" : "border-gray-300"
                        }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <span className="inline-flex items-center print:bg-[#0c0e28] print:px-2 print:py-1 print:rounded-md">
                        <img
                          src="/images/top-city-tickets-horizontal.webp"
                          alt="Top City Tickets"
                          className="h-8 print:h-6 w-auto object-contain"
                        />
                      </span>
                      <span
                        className={
                          isTopCity
                            ? "tc-num text-xs font-mono font-black uppercase px-2.5 py-0.5 rounded-md border border-[#e843d5] bg-[#e843d5]/20 text-[#ff7af0]"
                            : "text-xs font-mono font-bold uppercase px-2 py-0.5 border border-black rounded"
                        }
                      >
                        TICKET #{t.ticketNumber}
                      </span>
                    </div>

                    <div className="space-y-0.5">
                      <p
                        className={`tc-org text-[11px] font-extrabold uppercase tracking-wider truncate ${isTopCity ? "text-[#e843d5]" : "text-gray-600"
                          }`}
                      >
                        {organizerName}
                      </p>
                      <h2
                        className={`tc-title text-xl font-black leading-tight line-clamp-1 ${isTopCity ? "text-[#ebd067]" : "text-black"
                          }`}
                      >
                        {event.title}
                      </h2>
                    </div>

                    <div
                      className={`tc-meta text-xs space-y-0.5 ${isTopCity ? "text-[#e2e8ff]" : "text-gray-800"
                        }`}
                    >
                      <p className="font-bold">
                        {formattedDate} &bull; Doors {event.doorsOpenTime || "7:00 PM"} &bull; Show {event.startTime || "8:00 PM"}
                      </p>
                      <p className={`tc-venue truncate ${isTopCity ? "text-[#cbd3f0]" : ""}`}>
                        {event.venueName}
                        {event.venueAddress ? ` — ${event.venueAddress}` : ""}
                      </p>
                    </div>

                    <div
                      className={`tc-footer flex items-center justify-between gap-2 pt-1.5 border-t text-xs ${isTopCity ? "border-[#2de2e6]/25" : "border-gray-200"
                        }`}
                    >
                      <span
                        className={`tc-price font-black font-mono text-sm ${isTopCity ? "text-[#ebd067]" : "text-black"
                          }`}
                      >
                        {t.ticketTier === "vip"
                          ? `★ VIP TABLE ($${((event.vipPriceCents || 0) / 100).toFixed(2)})`
                          : t.unitPriceCents > 0
                            ? `$${(t.unitPriceCents / 100).toFixed(2)}`
                            : "FREE PASS"}
                      </span>
                      <span
                        className={`tc-sub text-[11px] truncate ${isTopCity ? "text-[#2de2e6] font-semibold" : "text-gray-600"
                          }`}
                      >
                        {t.ticketTier === "vip"
                          ? "Bar & Food Service"
                          : `${event.ageRestriction || "All Ages"} • ${t.holderName}`}
                      </span>
                    </div>
                  </div>

                  {/* Right Tear-Off QR Stub */}
                  <div
                    className={`tc-stub shrink-0 w-[1.6in] pl-5 pr-1 border-l-2 border-dashed flex flex-col items-center justify-center text-center ${isTopCity ? "border-[#2de2e6]/65" : "border-gray-400"
                      }`}
                  >
                    <div
                      className={
                        isTopCity
                          ? "tc-qr-box p-1.5 rounded-xl bg-white border-2 border-[#2de2e6] shadow-[0_0_12px_rgba(45,226,230,0.3)]"
                          : ""
                      }
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={t.qrDataUrl}
                        alt={`Ticket #${t.ticketNumber} QR`}
                        className="w-[1.15in] h-[1.15in] object-contain"
                      />
                    </div>
                    <span
                      className={`tc-token text-[10px] font-mono mt-1.5 font-bold ${isTopCity ? "text-[#ebd067]" : "text-gray-600"
                        }`}
                    >
                      {t.qrToken.slice(0, 8).toUpperCase()}
                    </span>
                    <span
                      className={`tc-scan text-[9px] font-extrabold uppercase tracking-wider ${isTopCity ? "text-[#2de2e6]" : "text-gray-700"
                        }`}
                    >
                      {t.source === "door_card"
                        ? "In-Person Card • Paid"
                        : t.source === "door_cash"
                          ? "Door Cash • Paid"
                          : "Scan at Door"}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Preserve Top City Tickets colors & clean single-column 4-per-page sheet when printing */}
      <style jsx global>{`
        @media print {
          @page {
            size: letter portrait;
            margin: 0.4in;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          html,
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
          }
          .public-shell,
          .public-shell > div,
          .public-shell > div > div,
          .public-shell main {
            display: block !important;
            background: #ffffff !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            box-shadow: none !important;
          }
          header,
          footer,
          aside,
          canvas {
            display: none !important;
          }
          .print-ticket-sheet {
            display: block !important;
            width: 100% !important;
          }
          .topcity-ticket {
            display: flex !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            /* Bright real box-office ticket stock on paper (keeps dark neon on screen) */
            background-color: #fffdf8 !important;
            background-image:
              radial-gradient(circle at 10% 20%, rgba(217, 70, 239, 0.14) 0, rgba(217, 70, 239, 0.14) 2px, transparent 3px),
              radial-gradient(circle at 28% 82%, rgba(8, 145, 178, 0.16) 0, rgba(8, 145, 178, 0.16) 2.5px, transparent 3.5px),
              radial-gradient(circle at 62% 18%, rgba(234, 179, 8, 0.18) 0, rgba(234, 179, 8, 0.18) 2px, transparent 3px),
              linear-gradient(135deg, #ffffff 0%, #fffdf5 60%, #f0fdfa 100%) !important;
            border-color: #0891b2 !important;
            color: #0f172a !important;
            box-shadow: none !important;
          }
          .topcity-ticket .tc-num {
            background: #fdf4ff !important;
            border-color: #c026d3 !important;
            color: #a21caf !important;
          }
          .topcity-ticket .tc-org {
            color: #c026d3 !important;
          }
          .topcity-ticket .tc-title {
            color: #0f172a !important;
          }
          .topcity-ticket .tc-meta {
            color: #1e293b !important;
          }
          .topcity-ticket .tc-venue {
            color: #475569 !important;
          }
          .topcity-ticket .tc-footer {
            border-color: #cbd5e1 !important;
          }
          .topcity-ticket .tc-price {
            color: #92400e !important;
            background: #fef3c7 !important;
            border: 1px solid #f59e0b !important;
            padding: 1px 8px !important;
            border-radius: 6px !important;
          }
          .topcity-ticket .tc-sub {
            color: #0e7490 !important;
          }
          .topcity-ticket .tc-stub {
            border-color: #0891b2 !important;
            background: #f0fdfa !important;
            margin: -16px -24px -16px 0 !important;
            padding: 16px 20px 16px 18px !important;
          }
          .topcity-ticket .tc-qr-box {
            border-color: #0891b2 !important;
            box-shadow: none !important;
          }
          .topcity-ticket .tc-token {
            color: #0f172a !important;
          }
          .topcity-ticket .tc-scan {
            color: #0e7490 !important;
          }
          .print-break-after {
            break-after: page !important;
            page-break-after: always !important;
            margin-bottom: 0 !important;
          }
        }
      `}</style>
    </div>
  )
}
