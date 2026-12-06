import Link from "next/link"
import { verifyAndFulfillDoorCardSale } from "@/app/actions/band-tickets"
import { ResponsiveHeader } from "@/components/responsive-header"
import { Footer } from "@/components/footer"
import { Button } from "@/components/ui/button"
import { CheckCircle2, XCircle, Ticket, QrCode, ArrowLeft, Printer } from "lucide-react"

export const dynamic = "force-dynamic"

export default async function DoorCardConfirmedPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string; cancelled?: string; event?: string }>
}) {
  const sp = await searchParams

  if (sp.cancelled === "1") {
    return (
      <div className="min-h-screen bg-[#05051f] text-[#f5f7ff] flex flex-col justify-between">
        <ResponsiveHeader />
        <main className="flex-1 flex items-center justify-center px-4 py-14">
          <div className="max-w-md w-full rounded-3xl border border-amber-500/40 bg-[#0c0c3f]/90 p-7 text-center space-y-5 shadow-2xl">
            <div className="mx-auto w-16 h-16 rounded-full bg-amber-500/15 border-2 border-amber-400 flex items-center justify-center text-amber-300">
              <XCircle className="w-9 h-9" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-black text-white">Payment Cancelled</h1>
              <p className="text-sm text-[#cbd0f2]">
                Your card was not charged. Let the door attendant know if you&apos;d like to try again or pay with cash.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
              {sp.event && (
                <Button
                  asChild
                  className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-bold rounded-xl"
                >
                  <Link href={`/events/${sp.event}`}>View Event Page</Link>
                </Button>
              )}
              <Button
                asChild
                variant="outline"
                className="border-[#20205a] bg-[#05052d] text-[#dbe0fb] rounded-xl"
              >
                <Link href="/tickets">Browse Tickets</Link>
              </Button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    )
  }

  const res = sp.session_id
    ? await verifyAndFulfillDoorCardSale(sp.session_id, { skipRevalidate: true })
    : { success: false as const, error: "Missing checkout session." }

  if (!res.success || !res.paid) {
    return (
      <div className="min-h-screen bg-[#05051f] text-[#f5f7ff] flex flex-col justify-between">
        <ResponsiveHeader />
        <main className="flex-1 flex items-center justify-center px-4 py-14">
          <div className="max-w-md w-full rounded-3xl border border-red-500/40 bg-[#0c0c3f]/90 p-7 text-center space-y-5 shadow-2xl">
            <div className="mx-auto w-16 h-16 rounded-full bg-red-500/15 border-2 border-red-400 flex items-center justify-center text-red-300">
              <XCircle className="w-9 h-9" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-black text-white">Payment Pending</h1>
              <p className="text-sm text-[#cbd0f2]">
                {res.error || "We could not confirm this door card payment yet. Please show this screen to the door attendant."}
              </p>
            </div>
            <Button
              asChild
              variant="outline"
              className="border-[#20205a] bg-[#05052d] text-[#dbe0fb] rounded-xl"
            >
              <Link href="/tickets">Back to Tickets</Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#05051f] text-[#f5f7ff] flex flex-col justify-between">
      <ResponsiveHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-14">
        <div className="max-w-md w-full rounded-3xl border border-emerald-500/55 bg-[#0c0c3f]/95 p-7 sm:p-8 text-center space-y-5 shadow-2xl">
          <div className="mx-auto w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-400">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-1.5">
            <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
              Paid at Door &bull; Checked In
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              You&apos;re All Set!
            </h1>
            <p className="text-sm text-[#cbd0f2]">
              Show this confirmation to the door attendant — your entry is already checked in.
            </p>
          </div>

          <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/90 p-4 text-left space-y-2 text-xs sm:text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9a9fc4]">Event</span>
              <span className="font-bold text-white text-right">{res.eventTitle}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9a9fc4]">Venue</span>
              <span className="font-semibold text-[#dbe0fb] text-right">{res.venueName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9a9fc4]">Guest</span>
              <span className="font-semibold text-[#dbe0fb] text-right">{res.guestName}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#20205a]">
              <span className="text-[#9a9fc4]">
                {res.quantity} {res.quantity === 1 ? "Door Ticket" : "Door Tickets"}
              </span>
              <span className="font-mono font-black text-emerald-400 text-base">
                ${((res.totalCents || 0) / 100).toFixed(2)}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            {res.isDoorStaff && res.eventId && (
              <>
                <Button
                  asChild
                  className="w-full bg-[#20efe0] hover:bg-[#19cbbd] text-[#05051f] font-extrabold rounded-xl h-11"
                >
                  <Link href={`/portal/events/${res.eventId}`}>
                    <ArrowLeft className="w-4 h-4 mr-1.5" />
                    Return to Event Door Hub
                  </Link>
                </Button>
                {res.orderId && (
                  <Button
                    asChild
                    variant="outline"
                    className="w-full border-[#20efe0]/40 bg-[#05052d] text-[#20efe0] hover:bg-[#20efe0]/15 font-bold rounded-xl h-10 text-xs"
                  >
                    <Link href={`/portal/events/${res.eventId}/print?order=${res.orderId}`}>
                      <Printer className="w-3.5 h-3.5 mr-1.5" />
                      Print Guest&apos;s Door Ticket
                    </Link>
                  </Button>
                )}
              </>
            )}

            {res.firstToken && (
              <Button
                asChild
                variant={res.isDoorStaff ? "outline" : "default"}
                className={
                  res.isDoorStaff
                    ? "w-full border-[#20205a] bg-[#05052d] text-[#dbe0fb] rounded-xl h-10 text-xs"
                    : "w-full bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-extrabold rounded-xl h-11"
                }
              >
                <Link href={`/tickets/${res.firstToken}`}>
                  {res.isDoorStaff ? (
                    <QrCode className="w-4 h-4 mr-1.5" />
                  ) : (
                    <Ticket className="w-4 h-4 mr-1.5" />
                  )}
                  View / Print My Digital Ticket
                </Link>
              </Button>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  )
}
