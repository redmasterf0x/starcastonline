import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getViewerPermissions } from "@/lib/permissions"
import { db } from "@/lib/db"
import { bandEvents, bands, profiles } from "@/lib/db/schema"
import { eq, and, asc, sql } from "drizzle-orm"
import { Calendar, MapPin, ArrowRight, Music, QrCode, LogIn } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { getMyTicketHistory } from "@/app/actions/band-tickets"
import { rollForwardRecurringEvents } from "@/lib/recurring-events"
import { MyTicketsSection, type UserTicketItem, type UserOrderHistoryItem } from "./my-tickets-section"
import { ApplyTicketingControl } from "./apply-ticketing-modal"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Top City Tickets | Live Events, Concerts & Shows in Topeka, KS",
  description:
    "Browse upcoming live events, concerts, comedy, and broadcast shows in Topeka, Kansas. Fast guest checkout with instant QR tickets on StarCast Online.",
  keywords: [
    "topeka tickets",
    "top city tickets",
    "events in topeka ks",
    "topeka live music tickets",
    "concerts in topeka kansas",
    "starcast live tickets",
  ],
  alternates: {
    canonical: "https://starcast.online/tickets",
  },
  openGraph: {
    title: "Top City Tickets | Live Events & Shows in Topeka, KS",
    description:
      "Get official QR tickets for live events, concerts, and broadcasts in Topeka, Kansas — fast guest checkout, no account required.",
    url: "https://starcast.online/tickets",
    siteName: "StarCast Media",
    type: "website",
  },
}

export default async function TicketsPage() {
  await rollForwardRecurringEvents().catch(() => 0)
  const now = new Date()
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null)

  const events = await db
    .select({
      event: bandEvents,
      band: {
        id: bands.id,
        name: bands.name,
        slug: bands.slug,
        logoUrl: bands.logoUrl,
      },
    })
    .from(bandEvents)
    .leftJoin(bands, eq(bands.id, bandEvents.bandId))
    .where(
      and(
        eq(bandEvents.status, "active"),
        sql`COALESCE(${bandEvents.eventEndDate}, ${bandEvents.eventDate} + interval '1 hour') >= ${now}`
      )
    )
    .orderBy(asc(bandEvents.eventDate))

  let isApprovedSeller = false
  let applicationStatus: "none" | "applied" | "rejected" | "approved" = "none"
  let defaultOrganizerName = ""
  let existingNotes = ""
  let myTickets: UserTicketItem[] = []
  let myOrders: UserOrderHistoryItem[] = []

  if (session?.user) {
    const [viewer, [userProfile], myBandRows, historyRes] = await Promise.all([
      getViewerPermissions().catch(() => null),
      db
        .select({
          ticketingStatus: profiles.ticketingStatus,
          ticketingApplicationNotes: profiles.ticketingApplicationNotes,
          sellerOrganizerName: profiles.sellerOrganizerName,
          firstName: profiles.firstName,
          lastName: profiles.lastName,
        })
        .from(profiles)
        .where(eq(profiles.userId, session.user.id))
        .limit(1),
      db
        .select({ id: bands.id, ticketingStatus: bands.ticketingStatus })
        .from(bands)
        .where(eq(bands.ownerUserId, session.user.id)),
      getMyTicketHistory(),
    ])
    const hasApprovedBand = myBandRows.some((b) => b.ticketingStatus === "approved")
    const hasPendingBand = myBandRows.some((b) => b.ticketingStatus === "applied")
    const hasRejectedBand = myBandRows.some((b) => b.ticketingStatus === "rejected")

    isApprovedSeller =
      userProfile?.ticketingStatus === "approved" ||
      hasApprovedBand ||
      Boolean(viewer?.isAdmin)

    applicationStatus = isApprovedSeller
      ? "approved"
      : userProfile?.ticketingStatus === "applied" || hasPendingBand
      ? "applied"
      : userProfile?.ticketingStatus === "rejected" || hasRejectedBand
      ? "rejected"
      : "none"

    defaultOrganizerName =
      userProfile?.sellerOrganizerName?.trim() ||
      `${userProfile?.firstName || ""} ${userProfile?.lastName || ""}`.trim() ||
      ""
    existingNotes = userProfile?.ticketingApplicationNotes || ""

    myTickets = historyRes.tickets || []
    myOrders = historyRes.orders || []
  }

  return (
    <div className="min-h-[calc(100vh-5rem)] px-4 py-8 sm:py-12">
      <div className="max-w-5xl mx-auto space-y-10">
        {/* Page Header — Top City Tickets Branded Dark Cosmic Glass */}
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#08051c]/88 backdrop-blur-md p-6 sm:p-8 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_20px_56px_rgba(0,0,0,0.45)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#2de2e6] via-[#e843d5] to-[#ebd067]"
          />
          <div
            className="pointer-events-none absolute -top-24 -left-20 h-64 w-64 rounded-full opacity-25 blur-3xl"
            style={{ background: "radial-gradient(circle, #e845d6 0%, transparent 70%)" }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 -right-20 h-64 w-64 rounded-full opacity-25 blur-3xl"
            style={{ background: "radial-gradient(circle, #20efe0 0%, transparent 70%)" }}
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/top-city-tickets-horizontal.webp"
                  alt="Top City Tickets"
                  className="h-16 sm:h-20 w-auto object-contain drop-shadow-[0_4px_18px_rgba(32,239,224,0.28)]"
                />
                <h1 className="sr-only">Top City Tickets</h1>
              </div>
              <p className="text-xs sm:text-sm text-[#cbd0f2] max-w-lg">
                Official live show &amp; event passes with instant QR delivery &bull;{" "}
                <span className="text-[#9a9fc4]">Powered by StarCast Online</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start md:self-center shrink-0">
              <Suspense fallback={null}>
                <ApplyTicketingControl
                  isSignedIn={Boolean(session?.user)}
                  isApprovedSeller={isApprovedSeller}
                  applicationStatus={applicationStatus}
                  defaultOrganizerName={defaultOrganizerName}
                  existingNotes={existingNotes}
                />
              </Suspense>
            </div>
          </div>
        </div>

        {/* ── MY TICKETS & PURCHASE HISTORY SECTION ── */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#f5f7ff] flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#20efe0]" />
              My Tickets &amp; Purchase History
              {session?.user && myTickets.length > 0 && (
                <Badge className="bg-[#20efe0]/15 text-[#20efe0] border-[#20efe0]/40 text-xs font-mono ml-1">
                  {myTickets.length}
                </Badge>
              )}
            </h2>
          </div>

          {!session?.user ? (
            <div className="rounded-3xl border border-[#20205a] bg-[#0c0c3f]/65 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-base font-bold text-[#f5f7ff]">Sign in to view your tickets &amp; purchase history</p>
                <p className="text-xs sm:text-sm text-[#9a9fc4]">
                  View active QR passes ready for the door, previous tickets from past shows, and your full order history.
                </p>
              </div>
              <Button
                asChild
                className="bg-[#20efe0] hover:bg-[#19cbbd] text-[#05051f] font-extrabold rounded-xl h-10 px-5 text-xs shrink-0"
              >
                <Link href="/login?redirect=/tickets">
                  <LogIn className="w-4 h-4 mr-1.5" />
                  Sign In
                </Link>
              </Button>
            </div>
          ) : (
            <MyTicketsSection tickets={myTickets} orders={myOrders} />
          )}
        </section>

        {/* ── UPCOMING EVENTS / TICKETS ON SALE ── */}
        <section className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#f5f7ff]">
            Upcoming Tickets
          </h2>

          {events.length === 0 ? (
            <div className="rounded-3xl border border-[#20205a] bg-gradient-to-b from-[#0c0c3f]/90 to-[#05052d]/90 p-10 sm:p-14 text-center space-y-5 shadow-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/top-city-tickets-stacked.webp"
                alt="Top City Tickets"
                className="h-28 w-auto mx-auto object-contain opacity-90 drop-shadow-[0_4px_16px_rgba(232,69,214,0.25)]"
              />
              <div className="space-y-2">
                <h3 className="text-xl sm:text-2xl font-bold text-[#f5f7ff]">
                  There are no tickets available right now
                </h3>
                <p className="text-sm text-[#9a9fc4] max-w-md mx-auto">
                  No upcoming Top City Tickets shows are currently on sale. Check back soon or explore local bands and artists on StarCast.
                </p>
              </div>
              <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
                <Button
                  asChild
                  className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-bold rounded-xl h-10 px-5 text-sm"
                >
                  <Link href="/bands">
                    <Music className="w-4 h-4 mr-2" />
                    Explore Bands
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {events.map(({ event, band }) => {
                const priceLabel =
                  event.priceCents > 0 ? `$${(event.priceCents / 100).toFixed(2)}` : "Free"
                return (
                  <div
                    key={event.id}
                    className="rounded-3xl border border-[#20205a] bg-[#0c0c3f]/80 overflow-hidden flex flex-col justify-between hover:border-[#ea6f2a]/50 transition-colors shadow-lg"
                  >
                    {event.flyerUrl && (
                      <Link href={`/events/${event.id}`} className="block w-full h-44 bg-[#05052d] overflow-hidden border-b border-[#20205a]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={event.flyerUrl}
                          alt={event.title}
                          className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                        />
                      </Link>
                    )}

                    <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#ffd166] uppercase tracking-wider truncate">
                            {band?.name || event.organizerName || "StarCast Event"}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {event.vipEnabled && (
                              <Badge className="bg-[#ffd166]/20 text-[#ffd166] border border-[#ffd166]/50 text-[10px] font-extrabold">
                                ★ VIP Table + Bar &amp; Food
                              </Badge>
                            )}
                            {event.recurrenceFrequency && event.recurrenceFrequency !== "one_time" && (
                              <Badge variant="outline" className="border-[#20efe0]/40 text-[#20efe0] bg-[#20efe0]/10 text-[10px] capitalize">
                                {event.recurrenceFrequency}
                              </Badge>
                            )}
                            <Badge className="bg-[#ea6f2a]/20 text-[#ea6f2a] border-[#ea6f2a]/40 font-mono text-xs">
                              {priceLabel}
                            </Badge>
                          </div>
                        </div>

                        <Link href={`/events/${event.id}`} className="block group">
                          <h3 className="text-xl font-extrabold text-[#f5f7ff] group-hover:text-[#ffd166] transition-colors leading-snug">
                            {event.title}
                          </h3>
                        </Link>

                        <div className="space-y-1.5 text-xs sm:text-sm text-[#cbd0f2]">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-[#ffd166] shrink-0" />
                            <span>
                              {new Date(event.eventDate).toLocaleDateString("en-US", {
                                timeZone: "America/Chicago",
                                weekday: "short",
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}{" "}
                              &bull; {event.startTime || "8:00 PM"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin className="w-4 h-4 text-[#20efe0] shrink-0" />
                            <span>
                              {event.venueName}
                              {event.venueAddress ? ` — ${event.venueAddress}` : ""}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#20205a]/70">
                        <span className="text-xs font-mono text-[#9a9fc4]">
                          {event.remainingInventory} of {event.totalInventory} left
                        </span>
                        <Button
                          asChild
                          size="sm"
                          className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-bold rounded-xl h-9 px-4 text-xs"
                        >
                          <Link href={`/events/${event.id}`}>
                            Get Tickets <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
