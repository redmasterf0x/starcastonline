"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  QrCode,
  ShieldCheck,
  Sparkles,
  Ticket,
  TrendingDown,
  UserPlus,
  Users,
  X,
} from "lucide-react"

interface SellerOnboardingSlideshowProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onContinueToApply: () => void
  continueLabel?: string
}

const TOTAL_SLIDES = 4

export function SellerOnboardingSlideshow({
  open,
  onOpenChange,
  onContinueToApply,
  continueLabel = "Continue to Application",
}: SellerOnboardingSlideshowProps) {
  const [slide, setSlide] = useState(0)

  useEffect(() => {
    if (open) setSlide(0)
  }, [open])

  function handleSkipOrFinish() {
    onOpenChange(false)
    onContinueToApply()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-2xl max-h-[92vh] overflow-y-auto border-2 border-[#20efe0]/45 bg-[#08091f] text-[#f5f7ff] shadow-[0_0_50px_rgba(32,239,224,0.18)] p-0 gap-0">
        {/* Top City Tickets neon gradient bar */}
        <div
          className="h-1.5 w-full"
          style={{
            background: "linear-gradient(90deg, #2de2e6 0%, #e843d5 50%, #ebd067 100%)",
          }}
        />

        {/* Header bar with Logo, Step counter, and Skip button */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-7 pr-12 sm:pr-14 pt-5 pb-3 border-b border-[#20205a]/80">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/top-city-tickets-horizontal.webp"
              alt="Top City Tickets"
              className="h-8 w-auto object-contain"
            />
            <Badge className="bg-[#20efe0]/15 text-[#20efe0] border border-[#20efe0]/40 text-[10px] font-mono">
              Slide {slide + 1} / {TOTAL_SLIDES}
            </Badge>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleSkipOrFinish}
            className="text-xs text-[#9a9fc4] hover:text-white hover:bg-[#20205a]/60 rounded-lg h-8 px-3"
          >
            Skip Intro &rarr;
          </Button>
        </div>

        {/* Accessible hidden title/description for Radix Dialog */}
        <DialogTitle className="sr-only">How Top City Tickets Seller Central Works</DialogTitle>
        <DialogDescription className="sr-only">
          Quick 4-slide walkthrough comparing ticketing fees and explaining how approval, event links, door scanners, and payouts work.
        </DialogDescription>

        {/* Slide Body */}
        <div className="px-5 sm:px-7 py-5 sm:py-6 space-y-5">
          {slide === 0 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Badge className="bg-[#e843d5]/20 text-[#ff8bf2] border border-[#e843d5]/50 text-[11px] font-bold">
                  <TrendingDown className="w-3.5 h-3.5 mr-1.5" />
                  Real Fee Breakdown
                </Badge>
                <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                  Selling tickets to an event? Stop getting crushed by outrageous fees.
                </h2>
                <p className="text-xs sm:text-sm text-[#cbd0f2] leading-relaxed">
                  Big ticketing sites bury you and your fans in flat per-ticket surcharges plus service &amp; processing fees. On normal $10&ndash;$20 local show tickets, they swallow <strong className="text-red-300">15% to 35%+</strong> &mdash; and even at our <strong className="text-[#ffd166]">$50 max ticket price</strong>, Eventbrite &amp; StubHub still take more than Top City Tickets!
                </p>
              </div>

              {/* Real Fee Comparison Table */}
              <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/90 overflow-hidden">
                <div className="grid grid-cols-4 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-[#9a9fc4] bg-[#0c0c3f] px-3 sm:px-4 py-2.5 border-b border-[#20205a]">
                  <span>Platform</span>
                  <span className="text-center">$10 Ticket</span>
                  <span className="text-center">$20 Ticket</span>
                  <span className="text-center">$50 Max</span>
                </div>

                {/* Eventbrite */}
                <div className="grid grid-cols-4 items-center px-3 sm:px-4 py-3 border-b border-[#20205a]/60 text-xs">
                  <div>
                    <p className="font-bold text-white">Eventbrite</p>
                    <p className="text-[10px] text-[#9a9fc4]">3.7% + $1.79 + 2.9%</p>
                  </div>
                  <div className="text-center">
                    <p className="font-mono font-bold text-red-400">$2.45</p>
                    <p className="text-[10px] text-red-300/80">24.5% gone</p>
                  </div>
                  <div className="text-center">
                    <p className="font-mono font-bold text-red-400">$3.11</p>
                    <p className="text-[10px] text-red-300/80">15.6% gone</p>
                  </div>
                  <div className="text-center">
                    <p className="font-mono font-bold text-amber-300">$5.09</p>
                    <p className="text-[10px] text-amber-200/80">10.2% gone</p>
                  </div>
                </div>

                {/* StubHub */}
                <div className="grid grid-cols-4 items-center px-3 sm:px-4 py-3 border-b border-[#20205a]/60 text-xs">
                  <div>
                    <p className="font-bold text-white">StubHub</p>
                    <p className="text-[10px] text-[#9a9fc4]">~10% seller + 15&ndash;25% buyer</p>
                  </div>
                  <div className="text-center">
                    <p className="font-mono font-bold text-red-400">~$3.00+</p>
                    <p className="text-[10px] text-red-300/80">30%+ total</p>
                  </div>
                  <div className="text-center">
                    <p className="font-mono font-bold text-red-400">~$6.00+</p>
                    <p className="text-[10px] text-red-300/80">30%+ total</p>
                  </div>
                  <div className="text-center">
                    <p className="font-mono font-bold text-red-400">$12.50&ndash;$17.50</p>
                    <p className="text-[10px] text-red-300/80">25&ndash;35% total</p>
                  </div>
                </div>

                {/* Top City Tickets */}
                <div className="grid grid-cols-4 items-center px-3 sm:px-4 py-3.5 bg-[#20efe0]/10 text-xs">
                  <div>
                    <p className="font-black text-[#20efe0]">Top City Tickets</p>
                    <p className="text-[10px] text-[#ffd166] font-semibold">10% all-in online</p>
                  </div>
                  <div className="text-center">
                    <p className="font-mono font-black text-[#20efe0]">$1.00</p>
                    <p className="text-[10px] text-emerald-300 font-semibold">Keep $9.00</p>
                  </div>
                  <div className="text-center">
                    <p className="font-mono font-black text-[#20efe0]">$2.00</p>
                    <p className="text-[10px] text-emerald-300 font-semibold">Keep $18.00</p>
                  </div>
                  <div className="text-center">
                    <p className="font-mono font-black text-[#20efe0]">$5.00</p>
                    <p className="text-[10px] text-emerald-300 font-semibold">Keep $45.00</p>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[#9a9fc4] leading-relaxed">
                *Published U.S. standard rates. Tickets on <strong className="text-white">Top City Tickets</strong> are capped at <strong className="text-[#ffd166]">$50 max</strong> to keep local shows affordable &mdash; and Door Cash &amp; In-Person Door Card sales have a <strong className="text-[#20efe0]">$0 StarCast fee</strong>!
              </p>
            </div>
          )}

          {slide === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Badge className="bg-[#ffd166]/20 text-[#ffd166] border border-[#ffd166]/45 text-[11px] font-bold">
                  <Ticket className="w-3.5 h-3.5 mr-1.5" />
                  Free to List &amp; Sell
                </Badge>
                <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                  List your tickets for free &mdash; get approved &amp; get your own event link.
                </h2>
                <p className="text-xs sm:text-sm text-[#cbd0f2] leading-relaxed">
                  No subscriptions, no setup costs, and no band page required. Here&apos;s how fast it is to go live:
                </p>
              </div>

              <div className="space-y-3">
                <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/85 p-4 flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-xl bg-[#20efe0]/15 border border-[#20efe0]/40 text-[#20efe0] font-black text-sm flex items-center justify-center shrink-0">
                    1
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-bold text-sm text-white">Quick Admin Seller Approval</p>
                    <p className="text-xs text-[#9a9fc4] leading-relaxed">
                      Submit your quick application right after this intro. Once StarCast Admin approves you, <strong className="text-[#f5f7ff]">Ticket Seller Central</strong> unlocks and you connect your Stripe payout account.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/85 p-4 flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-xl bg-[#e843d5]/15 border border-[#e843d5]/40 text-[#ff8bf2] font-black text-sm flex items-center justify-center shrink-0">
                    2
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-bold text-sm text-white">Submit Your Event for Review</p>
                    <p className="text-xs text-[#9a9fc4] leading-relaxed">
                      Add your event name, flyer, date, venue address, ticket price, and ticket count. StarCast Admin reviews it to keep the platform legit and scam-free.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#20efe0]/35 bg-[#05052d]/90 p-4 flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-xl bg-[#ffd166]/15 border border-[#ffd166]/45 text-[#ffd166] font-black text-sm flex items-center justify-center shrink-0">
                    3
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-bold text-sm text-white">Get Your Official Event Page &amp; Link</p>
                    <p className="text-xs text-[#9a9fc4] leading-relaxed">
                      As soon as Admin approves your event, you get a dedicated shareable link with your flyer thumbnail for Facebook/texts, a venue mini-map with directions, and fast no-account guest checkout!
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {slide === 2 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Badge className="bg-[#20efe0]/15 text-[#20efe0] border border-[#20efe0]/45 text-[11px] font-bold">
                  <QrCode className="w-3.5 h-3.5 mr-1.5" />
                  Door Scanning &amp; Ticketeers
                </Badge>
                <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                  Add your door ticketeer &mdash; and you&apos;re completely set.
                </h2>
                <p className="text-xs sm:text-sm text-[#cbd0f2] leading-relaxed">
                  You don&apos;t even have to work the door yourself. Assign anyone as your event&apos;s official <strong className="text-[#20efe0]">Door Scanner (Ticketeer)</strong> in seconds:
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/85 p-4 space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#20efe0]">
                    <UserPlus className="w-4 h-4" />
                    1. Add Them by Email
                  </div>
                  <p className="text-xs text-[#9a9fc4] leading-relaxed">
                    Open your event&apos;s <strong className="text-white">Door Hub</strong> and enter your door person&apos;s StarCast account email. They immediately get scanner access for that event.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/85 p-4 space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#ffd166]">
                    <QrCode className="w-4 h-4" />
                    2. Scan QR Codes at the Door
                  </div>
                  <p className="text-xs text-[#9a9fc4] leading-relaxed">
                    They point their phone camera at each fan&apos;s digital or printed QR pass &mdash; instant green flash &amp; chime, with automatic duplicate-scan protection.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/85 p-4 space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#ff8bf2]">
                    <CreditCard className="w-4 h-4" />
                    3. Take Walk-Up Cash or Card
                  </div>
                  <p className="text-xs text-[#9a9fc4] leading-relaxed">
                    Ticketeers can also log <strong className="text-white">Door Cash</strong> or <strong className="text-white">In-Person Credit Card</strong> sales right at the door &mdash; with <strong className="text-[#20efe0]">$0 StarCast fee</strong>.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/85 p-4 space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-400">
                    <ShieldCheck className="w-4 h-4" />
                    4. Safe &amp; Role-Protected
                  </div>
                  <p className="text-xs text-[#9a9fc4] leading-relaxed">
                    Door-only ticketeers can check guests in &amp; print receipts, but <strong className="text-white">cannot</strong> change prices, edit your event, or view your private payout totals.
                  </p>
                </div>
              </div>
            </div>
          )}

          {slide === 3 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Badge className="bg-[#ea6f2a]/20 text-[#ffd166] border border-[#ea6f2a]/50 text-[11px] font-bold">
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                  Built for Promoters &amp; Artists
                </Badge>
                <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                  When promoters &amp; ticketers get ripped off, the artist does too.
                </h2>
                <p className="text-xs sm:text-sm text-[#cbd0f2] leading-relaxed">
                  That&apos;s why we built <strong className="text-[#20efe0]">Top City Tickets</strong> to be the fairest ticketing platform on the planet:
                </p>
              </div>

              <div className="rounded-2xl border border-[#20efe0]/40 bg-gradient-to-br from-[#071529] via-[#0c0c3f] to-[#1a0b2e] p-4 sm:p-5 space-y-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#20efe0] shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm text-[#f5f7ff] leading-relaxed">
                    <strong className="text-[#ffd166]">Small 10% All-In Online Fee Pool:</strong> You keep <strong className="text-[#20efe0]">90% of every online ticket</strong>. Standard credit card processing (the fee every business pays to accept cards) is routed through the absolute cheapest direct processor possible (<strong className="text-white">Stripe Connect</strong>) and comes out of that 10% &mdash; no stacked junk fees.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#20efe0] shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm text-[#f5f7ff] leading-relaxed">
                    <strong className="text-[#ffd166]">$0 StarCast Fee on Door Sales:</strong> Take cash or in-person card payments at the door with zero StarCast platform cut.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#20efe0] shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm text-[#f5f7ff] leading-relaxed">
                    <strong className="text-[#ffd166]">Automatic 24h Post-Show Payouts:</strong> Online proceeds transfer directly to your linked Stripe Express account 24 hours after your event ends, with 1-click tax CSV reports included.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#ffd166]/35 bg-[#ffd166]/10 px-4 py-3 text-center">
                <p className="text-xs sm:text-sm font-extrabold text-[#ffd166]">
                  More money in the hands of promoters, venues, and artists &mdash; not corporate middlemen.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls: Progress Dots + Back / Next / Apply */}
        <div className="px-5 sm:px-7 py-4 border-t border-[#20205a]/80 bg-[#05051f]/80 flex flex-wrap items-center justify-between gap-3">
          {/* Progress Dots */}
          <div className="flex items-center gap-2">
            {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Go to slide ${idx + 1}`}
                onClick={() => setSlide(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === slide
                    ? "w-7 bg-[#20efe0]"
                    : "w-2 bg-[#20205a] hover:bg-[#9a9fc4]"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {slide > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSlide((s) => Math.max(0, s - 1))}
                className="border-[#20205a] bg-[#0c0c3f] text-[#dbe0fb] hover:bg-[#20205a] rounded-xl h-9 px-3.5 text-xs font-semibold"
              >
                <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
                Back
              </Button>
            )}

            {slide < TOTAL_SLIDES - 1 ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1))}
                className="bg-[#20efe0] hover:bg-[#19cbbd] text-[#05051f] font-extrabold rounded-xl h-9 px-4 text-xs"
              >
                Next
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={handleSkipOrFinish}
                className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-extrabold rounded-xl h-9 px-4 text-xs shadow-lg shadow-[#ea6f2a]/25"
              >
                {continueLabel}
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
