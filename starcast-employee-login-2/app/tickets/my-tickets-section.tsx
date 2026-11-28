"use client"

import { useState } from "react"
import Link from "next/link"
import {
  QrCode,
  Calendar,
  MapPin,
  CheckCircle2,
  History,
  Receipt,
  Ticket,
  Clock,
  ExternalLink,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"

export interface UserTicketItem {
  id: string
  orderId: string
  qrToken: string
  ticketNumber: number
  ticketTier: "general" | "vip"
  status: string
  checkedInAt: string | null
  purchasedAt: string
  unitPriceCents: number
  orderStatus: string
  eventId: string
  eventTitle: string
  organizerName: string
  venueName: string
  eventDate: string
  eventEndDate: string
  startTime: string
  isPastOrUsed: boolean
  isEventPast: boolean
}

export interface UserOrderHistoryItem {
  id: string
  eventId: string
  eventTitle: string
  organizerName: string
  venueName: string
  eventDate: string
  eventEndDate: string
  isEventPast: boolean
  ticketTier: "general" | "vip"
  quantity: number
  unitPriceCents: number
  totalCents: number
  status: string
  paymentType: string
  purchasedAt: string
  passes: Array<{ qrToken: string; ticketNumber: number }>
}

export function MyTicketsSection({
  tickets,
  orders,
}: {
  tickets: UserTicketItem[]
  orders: UserOrderHistoryItem[]
}) {
  const activePasses = tickets.filter((t) => !t.isPastOrUsed)
  const previousTickets = tickets.filter((t) => t.isPastOrUsed)

  // Default to Active Passes if the user has upcoming passes; otherwise show Previous Tickets right away
  const [tab, setTab] = useState<"active" | "previous" | "orders">(
    activePasses.length > 0 ? "active" : previousTickets.length > 0 ? "previous" : "active"
  )

  if (tickets.length === 0 && orders.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-[#20205a] bg-[#0c0c3f]/40 p-6 text-center space-y-1.5">
        <p className="text-sm font-bold text-[#f5f7ff]">You have no saved or purchased tickets yet</p>
        <p className="text-xs text-[#9a9fc4]">
          When you claim a free ticket or buy a pass, your active QR passes and full purchase history will appear here.
        </p>
      </div>
    )
  }

  return (
    <div id="history" className="space-y-4">
      {/* Sub-navigation tabs: Active Passes | Previous Tickets | Purchase History */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("active")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all ${
            tab === "active"
              ? "bg-[#20efe0] text-[#05051f] border-[#20efe0] shadow-[0_0_18px_rgba(32,239,224,0.28)]"
              : "bg-[#0c0c3f]/70 text-[#cbd0f2] border-[#20205a] hover:border-[#20efe0]/40 hover:text-white"
          }`}
        >
          <QrCode className="w-3.5 h-3.5" />
          Active Passes
          <span
            className={`ml-0.5 px-1.5 py-0.2 rounded-md font-mono text-[10px] ${
              tab === "active" ? "bg-[#05051f]/20 text-[#05051f]" : "bg-[#05052d] text-[#20efe0]"
            }`}
          >
            {activePasses.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab("previous")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all ${
            tab === "previous"
              ? "bg-[#e845d6] text-white border-[#e845d6] shadow-[0_0_18px_rgba(232,69,214,0.3)]"
              : "bg-[#0c0c3f]/70 text-[#cbd0f2] border-[#20205a] hover:border-[#e845d6]/40 hover:text-white"
          }`}
        >
          <History className="w-3.5 h-3.5" />
          Previous Tickets
          <span
            className={`ml-0.5 px-1.5 py-0.2 rounded-md font-mono text-[10px] ${
              tab === "previous" ? "bg-black/25 text-white" : "bg-[#05052d] text-[#f0abfc]"
            }`}
          >
            {previousTickets.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab("orders")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all ${
            tab === "orders"
              ? "bg-[#ffd166] text-[#05051f] border-[#ffd166] shadow-[0_0_18px_rgba(255,209,102,0.28)]"
              : "bg-[#0c0c3f]/70 text-[#cbd0f2] border-[#20205a] hover:border-[#ffd166]/40 hover:text-white"
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          Purchase History
          <span
            className={`ml-0.5 px-1.5 py-0.2 rounded-md font-mono text-[10px] ${
              tab === "orders" ? "bg-[#05051f]/20 text-[#05051f]" : "bg-[#05052d] text-[#ffd166]"
            }`}
          >
            {orders.length}
          </span>
        </button>
      </div>

      {/* TAB 1: ACTIVE PASSES */}
      {tab === "active" && (
        <>
          {activePasses.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#20205a] bg-[#0c0c3f]/45 p-6 text-center space-y-2">
              <p className="text-sm font-bold text-[#f5f7ff]">No upcoming active passes right now</p>
              <p className="text-xs text-[#9a9fc4]">
                {previousTickets.length > 0
                  ? `You have ${previousTickets.length} previous ticket${previousTickets.length === 1 ? "" : "s"} in your history.`
                  : "Browse upcoming events below to grab your next QR pass."}
              </p>
              {previousTickets.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setTab("previous")}
                  className="border-[#e845d6]/45 bg-[#05052d] text-[#f0abfc] hover:bg-[#e845d6]/15 rounded-xl text-xs font-bold mt-1"
                >
                  <History className="w-3.5 h-3.5 mr-1.5" />
                  View Previous Tickets ({previousTickets.length})
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activePasses.map((t) => (
                <TicketPassCard key={t.id} ticket={t} isPast={false} />
              ))}
            </div>
          )}
        </>
      )}

      {/* TAB 2: PREVIOUS / PAST TICKETS */}
      {tab === "previous" && (
        <>
          {previousTickets.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#20205a] bg-[#0c0c3f]/45 p-6 text-center space-y-1.5">
              <p className="text-sm font-bold text-[#f5f7ff]">No previous tickets yet</p>
              <p className="text-xs text-[#9a9fc4]">
                Passes from past events, checked-in shows, or refunded orders are archived here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {previousTickets.map((t) => (
                <TicketPassCard key={t.id} ticket={t} isPast={true} />
              ))}
            </div>
          )}
        </>
      )}

      {/* TAB 3: ORDER / PURCHASE HISTORY LEDGER */}
      {tab === "orders" && (
        <div className="rounded-3xl border border-[#20205a] bg-[#0c0c3f]/80 overflow-hidden shadow-xl">
          {orders.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#9a9fc4]">No ticket orders found.</div>
          ) : (
            <div className="divide-y divide-[#20205a]/70">
              {orders.map((ord) => {
                const isRefunded = ord.status === "refunded" || ord.status === "cancelled"
                const isFree = ord.totalCents === 0
                return (
                  <div
                    key={ord.id}
                    className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#05052d]/45 transition-colors"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#ffd166] uppercase tracking-wider">
                          {ord.organizerName}
                        </span>
                        {ord.ticketTier === "vip" && (
                          <Badge className="bg-[#ffd166]/20 text-[#ffd166] border border-[#ffd166]/50 text-[10px] font-extrabold">
                            ★ VIP TABLE
                          </Badge>
                        )}
                        <Badge
                          variant="outline"
                          className={
                            isRefunded
                              ? "border-red-500/40 bg-red-950/35 text-red-300 text-[10px]"
                              : ord.isEventPast
                              ? "border-[#9a9fc4]/35 bg-[#20205a]/40 text-[#cbd0f2] text-[10px]"
                              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-400 text-[10px]"
                          }
                        >
                          {isRefunded ? "Refunded" : ord.isEventPast ? "Completed Event" : "Paid"}
                        </Badge>
                        <span className="text-[11px] font-mono text-[#9a9fc4]">
                          Order #{ord.id.slice(0, 8).toUpperCase()}
                        </span>
                      </div>

                      <h3 className="text-base font-extrabold text-[#f5f7ff]">{ord.eventTitle}</h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#9a9fc4]">
                        <span className="inline-flex items-center gap-1 text-[#cbd0f2]">
                          <Calendar className="w-3.5 h-3.5 text-[#ffd166]" />
                          Event:{" "}
                          {new Date(ord.eventDate).toLocaleDateString("en-US", {
                            timeZone: "America/Chicago",
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#20efe0]" />
                          {ord.venueName}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#e845d6]" />
                          Purchased:{" "}
                          {new Date(ord.purchasedAt).toLocaleString("en-US", {
                            timeZone: "America/Chicago",
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>

                      {ord.passes.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {ord.passes.map((p) => (
                            <Link
                              key={p.qrToken}
                              href={`/tickets/${p.qrToken}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#05052d] border border-[#20205a] hover:border-[#20efe0]/50 text-[11px] font-mono text-[#20efe0] transition-colors"
                            >
                              <Ticket className="w-3 h-3" />
                              Ticket #{p.ticketNumber}
                              <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex md:flex-col items-center md:items-end justify-between gap-1 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-[#20205a]/60">
                      <div className="text-lg font-black font-mono text-white">
                        {isFree ? "FREE" : `$${(ord.totalCents / 100).toFixed(2)}`}
                      </div>
                      <div className="text-[11px] text-[#9a9fc4]">
                        {ord.quantity} ticket{ord.quantity === 1 ? "" : "s"} &bull; {ord.paymentType}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function TicketPassCard({ ticket, isPast }: { ticket: UserTicketItem; isPast: boolean }) {
  const isCheckedIn = ticket.status === "checked_in"
  const isCancelled =
    ticket.status === "cancelled" || ticket.status === "refunded" || ticket.orderStatus === "refunded"
  const isFree = ticket.unitPriceCents === 0

  return (
    <div
      className={`rounded-3xl p-5 flex flex-col justify-between gap-4 shadow-lg border ${
        isPast
          ? "border-[#20205a] bg-[#0c0c3f]/65"
          : "border-[#20efe0]/35 bg-gradient-to-br from-[#0c0c3f] to-[#081036]"
      }`}
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#ffd166] uppercase tracking-wider truncate">
            {ticket.organizerName}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {ticket.ticketTier === "vip" && (
              <Badge className="bg-[#ffd166]/20 text-[#ffd166] border border-[#ffd166]/50 text-[10px] font-extrabold">
                ★ VIP TABLE
              </Badge>
            )}
            <Badge
              variant="outline"
              className="border-[#20205a] bg-[#05052d] text-[#cbd0f2] text-[10px] font-mono"
            >
              {isFree ? "FREE" : `$${(ticket.unitPriceCents / 100).toFixed(2)}`}
            </Badge>
            <Badge
              variant="outline"
              className={
                isCheckedIn
                  ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10 text-[10px]"
                  : isCancelled
                  ? "border-red-500/40 text-red-400 bg-red-500/10 text-[10px]"
                  : ticket.isEventPast
                  ? "border-[#e845d6]/40 text-[#f0abfc] bg-[#e845d6]/10 text-[10px]"
                  : "border-[#20efe0]/40 text-[#20efe0] bg-[#20efe0]/10 text-[10px]"
              }
            >
              {isCheckedIn
                ? "Checked In"
                : isCancelled
                ? "Refunded / Cancelled"
                : ticket.isEventPast
                ? "Past Event"
                : "Valid Pass"}
            </Badge>
          </div>
        </div>

        <h3 className="text-lg font-extrabold text-[#f5f7ff] leading-snug">{ticket.eventTitle}</h3>

        <div className="space-y-1 text-xs text-[#cbd0f2]">
          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-[#ffd166] shrink-0" />
            <span>
              {new Date(ticket.eventDate).toLocaleDateString("en-US", {
                timeZone: "America/Chicago",
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
              })}{" "}
              &bull; {ticket.startTime || "8:00 PM"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#20efe0] shrink-0" />
            <span>{ticket.venueName}</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[#9a9fc4]">
            <Receipt className="w-3.5 h-3.5 text-[#e845d6] shrink-0" />
            <span>
              Purchased{" "}
              {new Date(ticket.purchasedAt).toLocaleDateString("en-US", {
                timeZone: "America/Chicago",
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
              {isCheckedIn && ticket.checkedInAt
                ? ` • Scanned ${new Date(ticket.checkedInAt).toLocaleTimeString("en-US", {
                    timeZone: "America/Chicago",
                    hour: "numeric",
                    minute: "2-digit",
                  })}`
                : ""}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#20205a]/70">
        <span className="text-xs font-mono text-[#9a9fc4] flex items-center gap-1.5">
          {isCheckedIn && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
          Ticket #{ticket.ticketNumber}
        </span>
        <Button
          asChild
          size="sm"
          variant={isPast ? "outline" : "default"}
          className={
            isPast
              ? "border-[#20205a] bg-[#05052d] text-[#dbe0fb] hover:bg-[#20205a]/60 font-bold rounded-xl h-9 px-4 text-xs"
              : "bg-[#20efe0] hover:bg-[#19cbbd] text-[#05051f] font-extrabold rounded-xl h-9 px-4 text-xs"
          }
        >
          <Link href={`/tickets/${ticket.qrToken}`}>
            <QrCode className="w-3.5 h-3.5 mr-1.5" />
            {isPast ? "View Ticket Stub" : "View QR Ticket"}
          </Link>
        </Button>
      </div>
    </div>
  )
}
