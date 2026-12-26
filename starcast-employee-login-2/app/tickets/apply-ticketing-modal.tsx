"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { applyForUserTicketing } from "@/app/actions/band-tickets"
import { SellerOnboardingSlideshow } from "@/components/tickets/seller-onboarding-slideshow"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Ticket, Clock, CheckCircle2, AlertCircle, Send, Loader2 } from "lucide-react"

interface ApplyTicketingControlProps {
  isSignedIn: boolean
  isApprovedSeller: boolean
  applicationStatus: "none" | "applied" | "rejected" | "approved"
  defaultOrganizerName?: string
  existingNotes?: string
}

export function ApplyTicketingControl({
  isSignedIn,
  isApprovedSeller,
  applicationStatus,
  defaultOrganizerName = "",
  existingNotes = "",
}: ApplyTicketingControlProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [slideshowOpen, setSlideshowOpen] = useState(false)
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState(applicationStatus)
  const [organizerName, setOrganizerName] = useState(defaultOrganizerName)
  const [notes, setNotes] = useState(existingNotes)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [successMsg, setSuccessMsg] = useState("")

  useEffect(() => {
    setStatus(applicationStatus)
  }, [applicationStatus])

  useEffect(() => {
    if (!isApprovedSeller && isSignedIn && searchParams.get("apply") === "1") {
      setOpen(true)
    }
  }, [isApprovedSeller, isSignedIn, searchParams])

  if (isApprovedSeller) {
    return (
      <Button
        asChild
        className="bg-[#ffd166] hover:bg-[#f5c242] text-[#05051f] font-extrabold rounded-xl h-10 px-4 text-xs shadow-md"
      >
        <Link href="/tickets/seller-central">Ticket Seller Central &rarr;</Link>
      </Button>
    )
  }

  if (!isSignedIn) {
    return (
      <>
        <Button
          type="button"
          variant="outline"
          onClick={() => setSlideshowOpen(true)}
          className="border-[#20efe0]/40 bg-[#05052d]/80 text-[#f5f7ff] hover:bg-[#20205a]/70 rounded-xl h-10 px-4 text-xs font-semibold"
        >
          Apply for Ticketing Rights &rarr;
        </Button>

        <SellerOnboardingSlideshow
          open={slideshowOpen}
          onOpenChange={setSlideshowOpen}
          continueLabel="Sign In & Apply"
          onContinueToApply={() => {
            router.push(`/login?redirect=${encodeURIComponent("/tickets?apply=1")}`)
          }}
        />
      </>
    )
  }

  const isPending = status === "applied"
  const isRejected = status === "rejected"

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError("")
    setSuccessMsg("")
    try {
      const res = await applyForUserTicketing({
        organizerName,
        notes,
      })
      if (!res.success) {
        setError(res.error || "Failed to submit application.")
      } else {
        setStatus("applied")
        setSuccessMsg(
          "Application submitted! Once StarCast Admin approves your ticketing rights, the Ticket Seller Central button will unlock right here on the Tickets page."
        )
        router.refresh()
      }
    } catch (err: any) {
      setError(err?.message || "Failed to submit application.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setError("")
          if (isPending) {
            setOpen(true)
          } else {
            setSlideshowOpen(true)
          }
        }}
        className={
          isPending
            ? "border-[#ffd166]/50 bg-[#05052d]/85 text-[#ffd166] hover:bg-[#20205a]/70 rounded-xl h-10 px-4 text-xs font-bold"
            : "border-[#20efe0]/40 bg-[#05052d]/80 text-[#f5f7ff] hover:bg-[#20205a]/70 rounded-xl h-10 px-4 text-xs font-semibold"
        }
      >
        {isPending ? (
          <>
            <Clock className="w-3.5 h-3.5 mr-1.5 text-[#ffd166]" />
            Ticketing Application Pending
          </>
        ) : (
          <>Apply for Ticketing Rights &rarr;</>
        )}
      </Button>

      <SellerOnboardingSlideshow
        open={slideshowOpen}
        onOpenChange={setSlideshowOpen}
        continueLabel="Continue to Application"
        onContinueToApply={() => setOpen(true)}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[95vw] max-w-lg border-[#20205a] bg-[#0c0c3f] text-[#f5f7ff] shadow-2xl p-6 sm:p-7">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-white flex items-center gap-2">
              <Ticket className="w-5 h-5 text-[#ffd166]" />
              {isPending ? "Ticketing Application Pending" : "Apply for Ticketing Rights"}
            </DialogTitle>
            <DialogDescription className="text-[#9a9fc4]">
              {isPending
                ? "Your request is awaiting StarCast Admin review. Once approved, Ticket Seller Central will unlock right here on the Tickets page."
                : "Apply to sell official QR event tickets on Top City Tickets. Once approved, you'll unlock Ticket Seller Central, link your Stripe account, and submit events for admin approval."}
            </DialogDescription>
          </DialogHeader>

          {successMsg && (
            <div className="rounded-2xl border border-[#22b573]/40 bg-[#22b573]/15 p-3.5 text-xs text-[#22b573] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {isRejected && !successMsg && (
            <div className="rounded-2xl border border-red-500/40 bg-red-950/35 p-3.5 text-xs text-red-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>
                Your previous request was not approved. You may update your event details below and submit a new application.
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-red-500/40 bg-red-950/35 p-3 text-xs text-red-200">
              {error}
            </div>
          )}

          {isPending ? (
            <div className="space-y-4 py-1">
              <div className="rounded-2xl border border-[#ffd166]/35 bg-[#05052d]/80 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#ffd166] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Status: Pending Admin Review
                  </span>
                  <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px]">
                    In Review
                  </Badge>
                </div>
                {organizerName && (
                  <p className="text-xs text-[#cbd0f2]">
                    <span className="text-[#9a9fc4]">Organizer / Presenter:</span>{" "}
                    <strong className="text-white">{organizerName}</strong>
                  </p>
                )}
                {notes && (
                  <p className="text-xs text-[#9a9fc4] italic border-t border-[#20205a] pt-2">
                    &ldquo;{notes}&rdquo;
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/60 p-3.5 text-[11px] text-[#9a9fc4] space-y-1">
                <p className="text-[#dbe0fb] font-semibold">How the Seller Flow Works:</p>
                <p>1. StarCast Admin approves your ticketing rights.</p>
                <p>2. Enter <strong>Ticket Seller Central</strong> and link your Stripe Express payout account.</p>
                <p>3. Submit your event ticket request for Admin approval to go live.</p>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="bg-[#20efe0] hover:bg-[#19cbbd] text-[#05051f] font-extrabold rounded-xl text-xs"
                >
                  Done
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 py-1">
              <div>
                <Label htmlFor="tickets-apply-org" className="text-xs text-[#cbd0f2]">
                  Organizer / Promoter / Presenter Name *
                </Label>
                <Input
                  id="tickets-apply-org"
                  required
                  placeholder="e.g. Top City Live, Venue Name, or Your Name"
                  value={organizerName}
                  onChange={(e) => setOrganizerName(e.target.value)}
                  className="mt-1.5 bg-[#05052d] border-[#20205a] text-[#f5f7ff]"
                />
              </div>

              <div>
                <Label htmlFor="tickets-apply-notes" className="text-xs text-[#cbd0f2]">
                  What events will you be selling tickets for? *
                </Label>
                <Textarea
                  id="tickets-apply-notes"
                  required
                  rows={4}
                  placeholder="Tell us about the shows, events, or venue you want to ticket..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1.5 bg-[#05052d] border-[#20205a] text-[#f5f7ff]"
                />
              </div>

              <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/70 p-3.5 text-[11px] text-[#9a9fc4] space-y-1">
                <p className="text-[#dbe0fb] font-semibold">3-Step Ticketing Flow:</p>
                <p>1. Apply here &amp; get approved for <strong>Ticket Seller Central</strong>.</p>
                <p>2. Link your <strong>Stripe Express</strong> account inside Seller Central (90% net payouts 24h after event end).</p>
                <p>3. Request your ticketed event &mdash; goes live once approved by StarCast Admin.</p>
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => setOpen(false)}
                  className="border-[#20205a] bg-[#05052d] text-[#9a9fc4]"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-extrabold"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 mr-2" />
                  )}
                  Submit Application
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
