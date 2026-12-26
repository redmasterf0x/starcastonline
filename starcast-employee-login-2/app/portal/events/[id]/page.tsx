import { redirect, notFound } from "next/navigation"
import { getEventScannerData } from "@/app/actions/band-tickets"
import { EventScannerClient } from "./event-scanner-client"

export const dynamic = "force-dynamic"

export default async function SellerEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ door_card_session?: string; door_card_cancelled?: string }>
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const res = await getEventScannerData(id)

  if (!res.success || !res.event || !res.band) {
    const errMsg = res.error || ""
    if (errMsg === "Unauthorized" || errMsg.toLowerCase().includes("authentication")) {
      redirect(`/login?redirect=/portal/events/${id}`)
    }
    if (errMsg === "Event not found") {
      notFound()
    }
    redirect("/tickets")
  }

  return (
    <EventScannerClient
      event={res.event}
      band={res.band}
      initialInstances={res.instances || []}
      canEdit={Boolean(res.canEdit)}
      canManageScanners={Boolean(res.canManageScanners)}
      isAdmin={Boolean(res.isAdmin)}
      isScannerOnly={Boolean(res.isScannerOnly)}
      initialScanners={res.scanners || []}
      initialCashSales={
        res.cashSales || {
          ticketsCount: 0,
          totalCents: 0,
          cardTicketsCount: 0,
          cardTotalCents: 0,
          inPersonTicketsCount: 0,
          inPersonTotalCents: 0,
          orders: [],
        }
      }
      initialDoorCardSession={sp?.door_card_session || null}
      initialDoorCardCancelled={sp?.door_card_cancelled === "1"}
    />
  )
}
