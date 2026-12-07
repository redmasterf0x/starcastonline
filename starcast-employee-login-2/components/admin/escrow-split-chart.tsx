"use client"

import { useMemo, useState } from "react"
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { BarChart3, DollarSign, Percent, ShieldCheck, Wallet } from "lucide-react"

export interface EscrowChartEvent {
  id: string
  title: string
  bandName?: string
  onlineGrossCents?: number
  onlineNetCents?: number
  nominalFeePoolCents?: number
  stripeFeeCents?: number
  starcastNetCutCents?: number
  stripeFeeIsExact?: boolean
  onlineTicketsSold?: number
  escrowStatus?: string
}

interface EscrowSplitChartProps {
  events: EscrowChartEvent[]
}

export function AdminEscrowSplitChart({ events }: EscrowSplitChartProps) {
  const [viewMode, setViewMode] = useState<"fee_pool" | "full_revenue">("fee_pool")

  const summary = useMemo(() => {
    let grossCents = 0
    let sellerNetCents = 0
    let feePoolCents = 0
    let stripeFeeCents = 0
    let starcastCutCents = 0
    let onlineTickets = 0
    let exactEvents = 0
    let paidEvents = 0

    for (const ev of events) {
      const g = ev.onlineGrossCents || 0
      if (g <= 0) continue
      paidEvents += 1
      if (ev.stripeFeeIsExact) exactEvents += 1
      const pool = ev.nominalFeePoolCents ?? Math.round(g * 0.1)
      const seller = ev.onlineNetCents ?? Math.max(0, g - pool)
      const stripe = ev.stripeFeeCents ?? 0
      const starcast = ev.starcastNetCutCents ?? Math.max(0, pool - stripe)

      grossCents += g
      sellerNetCents += seller
      feePoolCents += pool
      stripeFeeCents += stripe
      starcastCutCents += starcast
      onlineTickets += ev.onlineTicketsSold || 0
    }

    const stripePctOfGross = grossCents > 0 ? (stripeFeeCents / grossCents) * 100 : 0
    const starcastPctOfGross = grossCents > 0 ? (starcastCutCents / grossCents) * 100 : 0
    const sellerPctOfGross = grossCents > 0 ? (sellerNetCents / grossCents) * 100 : 0
    const feePoolTotal = Math.max(1, stripeFeeCents + starcastCutCents)
    const stripeShareOfPool = grossCents > 0 ? (stripeFeeCents / feePoolTotal) * 100 : 30
    const starcastShareOfPool = grossCents > 0 ? (starcastCutCents / feePoolTotal) * 100 : 70

    return {
      grossCents,
      sellerNetCents,
      feePoolCents,
      stripeFeeCents,
      starcastCutCents,
      onlineTickets,
      stripePctOfGross,
      starcastPctOfGross,
      sellerPctOfGross,
      stripeShareOfPool,
      starcastShareOfPool,
      isAllExact: paidEvents > 0 && exactEvents === paidEvents,
    }
  }, [events])

  const chartData = useMemo(() => {
    return events
      .filter((ev) => (ev.onlineGrossCents || 0) > 0)
      .map((ev) => {
        const g = ev.onlineGrossCents || 0
        const pool = ev.nominalFeePoolCents ?? Math.round(g * 0.1)
        const seller = ev.onlineNetCents ?? Math.max(0, g - pool)
        const stripe = ev.stripeFeeCents ?? 0
        const starcast = ev.starcastNetCutCents ?? Math.max(0, pool - stripe)
        return {
          name: ev.title.length > 20 ? `${ev.title.slice(0, 18)}…` : ev.title,
          fullTitle: `${ev.title}${ev.bandName ? ` (${ev.bandName})` : ""}`,
          seller: Number((seller / 100).toFixed(2)),
          stripeFee: Number((stripe / 100).toFixed(2)),
          starcastCut: Number((starcast / 100).toFixed(2)),
          stripePct: g > 0 ? ((stripe / g) * 100).toFixed(1) : "0.0",
          starcastPct: g > 0 ? ((starcast / g) * 100).toFixed(1) : "0.0",
        }
      })
  }, [events])

  return (
    <Card className="bg-[#0c0c3f]/70 border-[#ffd166]/35 shadow-xl">
      <CardHeader className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <CardTitle className="text-[#f5f7ff] text-lg flex items-center gap-2">
            <Percent className="w-5 h-5 text-[#ffd166]" />
            StarCast Cut vs. Stripe Fee Breakdown (10% Fee Pool)
          </CardTitle>
          <CardDescription className="text-[#9a9fc4]">
            Sellers keep 90% of online ticket sales. From the remaining 10% pool, Stripe deducts its card fee and StarCast nets the exact remainder (e.g., if Stripe takes 3%, StarCast nets 7%).
          </CardDescription>
        </div>

        <div className="inline-flex rounded-xl bg-[#05052d] border border-[#20205a] p-0.5 text-xs shrink-0 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode("fee_pool")}
            className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
              viewMode === "fee_pool"
                ? "bg-[#ffd166] text-[#05051f]"
                : "text-[#9a9fc4] hover:text-white"
            }`}
          >
            10% Cut (StarCast vs. Stripe)
          </button>
          <button
            type="button"
            onClick={() => setViewMode("full_revenue")}
            className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
              viewMode === "full_revenue"
                ? "bg-[#20efe0] text-[#05051f]"
                : "text-[#9a9fc4] hover:text-white"
            }`}
          >
            Full 100% Split
          </button>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Top 4 KPI Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/85 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#9a9fc4]">
              <DollarSign className="w-3.5 h-3.5 text-white" />
              <span>Online Ticket Gross</span>
            </div>
            <p className="text-xl font-black text-white font-mono">
              ${(summary.grossCents / 100).toFixed(2)}
            </p>
            <p className="text-[11px] text-[#9a9fc4] font-mono">
              {summary.onlineTickets} online ticket{summary.onlineTickets === 1 ? "" : "s"}
            </p>
          </div>

          <div className="rounded-2xl border border-[#20efe0]/30 bg-[#05052d]/85 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#20efe0]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Seller Payouts</span>
            </div>
            <p className="text-xl font-black text-[#20efe0] font-mono">
              ${(summary.sellerNetCents / 100).toFixed(2)}
            </p>
            <p className="text-[11px] text-[#9a9fc4] font-mono">
              {summary.grossCents > 0 ? `${summary.sellerPctOfGross.toFixed(1)}% of gross` : "90.0% target"}
            </p>
          </div>

          <div className="rounded-2xl border border-rose-500/35 bg-rose-950/20 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-rose-300">
              <Percent className="w-3.5 h-3.5" />
              <span>Stripe Takes</span>
            </div>
            <p className="text-xl font-black text-rose-400 font-mono">
              ${(summary.stripeFeeCents / 100).toFixed(2)}
            </p>
            <p className="text-[11px] text-rose-200/80 font-mono">
              {summary.grossCents > 0
                ? `${summary.stripePctOfGross.toFixed(2)}% of gross`
                : "~2.9% + $0.30/order"}{" "}
              {summary.grossCents > 0 && (
                <span className="text-[10px] opacity-80">
                  ({summary.isAllExact ? "Exact" : "Est."})
                </span>
              )}
            </p>
          </div>

          <div className="rounded-2xl border border-[#ffd166]/45 bg-[#ffd166]/10 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#ffd166]">
              <Wallet className="w-3.5 h-3.5" />
              <span>StarCast Net Cut</span>
            </div>
            <p className="text-xl font-black text-[#ffd166] font-mono">
              ${(summary.starcastCutCents / 100).toFixed(2)}
            </p>
            <p className="text-[11px] text-[#ffd166]/90 font-mono font-bold">
              {summary.grossCents > 0
                ? `${summary.starcastPctOfGross.toFixed(2)}% of gross (10% − Stripe)`
                : "10% − Stripe fee"}
            </p>
          </div>
        </div>

        {/* Visual 10% Pool Split Meter */}
        <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/80 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#f5f7ff]">
              10% Fee Pool Split (${(summary.feePoolCents / 100).toFixed(2)} total pool)
            </span>
            <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
              <span className="text-[#ffd166] font-bold">
                StarCast Net: {summary.starcastPctOfGross.toFixed(2)}% ($
                {(summary.starcastCutCents / 100).toFixed(2)})
              </span>
              <span className="text-rose-400 font-bold">
                Stripe Fee: {summary.stripePctOfGross.toFixed(2)}% ($
                {(summary.stripeFeeCents / 100).toFixed(2)})
              </span>
            </div>
          </div>
          <div className="w-full h-3.5 rounded-full overflow-hidden bg-[#0c0c3f] border border-[#20205a] flex">
            <div
              className="h-full bg-gradient-to-r from-[#ea6f2a] to-[#ffd166] transition-all duration-500"
              style={{ width: `${Math.max(0, Math.min(100, summary.starcastShareOfPool))}%` }}
              title={`StarCast Net Cut: $${(summary.starcastCutCents / 100).toFixed(2)}`}
            />
            <div
              className="h-full bg-rose-500 transition-all duration-500"
              style={{ width: `${Math.max(0, Math.min(100, summary.stripeShareOfPool))}%` }}
              title={`Stripe Processing Fee: $${(summary.stripeFeeCents / 100).toFixed(2)}`}
            />
          </div>
        </div>

        {/* Interactive Recharts Stacked Bar Chart */}
        {chartData.length === 0 ? (
          <div className="h-52 rounded-2xl border border-dashed border-[#20205a] bg-[#05052d]/40 flex flex-col items-center justify-center text-center p-6 gap-2">
            <BarChart3 className="w-8 h-8 text-[#9a9fc4]/50" />
            <p className="text-sm font-semibold text-[#cbd0f2]">No paid online ticket sales to chart yet</p>
            <p className="text-xs text-[#9a9fc4] max-w-md">
              As soon as fans buy online tickets, this chart automatically plots Stripe&apos;s exact fee vs. StarCast&apos;s remaining net cut for every event.
            </p>
          </div>
        ) : (
          <div className="h-72 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#20205a" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke="#9a9fc4"
                  tick={{ fill: "#9a9fc4", fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: "#20205a" }}
                />
                <YAxis
                  stroke="#9a9fc4"
                  tick={{ fill: "#9a9fc4", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#05052d",
                    borderColor: "#20205a",
                    borderRadius: "12px",
                    color: "#f5f7ff",
                    fontSize: "12px",
                  }}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTitle || ""}
                  formatter={(value: any, name: string) => [`$${Number(value).toFixed(2)}`, name]}
                />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                {viewMode === "full_revenue" && (
                  <Bar
                    dataKey="seller"
                    name="Seller Payout (90%)"
                    stackId="split"
                    fill="#20efe0"
                    maxBarSize={52}
                  />
                )}
                <Bar
                  dataKey="starcastCut"
                  name="StarCast Net Cut (10% − Stripe)"
                  stackId="split"
                  fill="#ffd166"
                  maxBarSize={52}
                />
                <Bar
                  dataKey="stripeFee"
                  name="Stripe Fee"
                  stackId="split"
                  fill="#f43f5e"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={52}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
