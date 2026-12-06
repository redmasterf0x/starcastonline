"use client"

import { MapPin, Navigation, ExternalLink } from "lucide-react"

interface EventLocationMapProps {
  venueName: string
  venueAddress?: string | null
  compact?: boolean
}

export function EventLocationMap({
  venueName,
  venueAddress,
  compact = false,
}: EventLocationMapProps) {
  const cleanVenue = venueName?.trim() || ""
  const cleanAddress = venueAddress?.trim() || ""
  const destination = cleanAddress
    ? cleanVenue && !cleanAddress.toLowerCase().includes(cleanVenue.toLowerCase())
      ? `${cleanVenue}, ${cleanAddress}`
      : cleanAddress
    : cleanVenue

  if (!destination) return null

  const encoded = encodeURIComponent(destination)
  const embedUrl = `https://maps.google.com/maps?q=${encoded}&t=&z=15&ie=UTF8&iwloc=&output=embed`
  const googleDirectionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encoded}`
  const appleDirectionsUrl = `https://maps.apple.com/?daddr=${encoded}`

  return (
    <div className="rounded-2xl border border-[#20205a] bg-[#05052d]/85 overflow-hidden space-y-0">
      <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#20205a]/80">
        <div className="flex items-start gap-2.5 min-w-0">
          <MapPin className="w-4 h-4 text-[#20efe0] mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#20efe0]">
              Venue &amp; Directions
            </p>
            <p className="text-sm font-bold text-white truncate">{cleanVenue || cleanAddress}</p>
            {cleanAddress && (
              <p className="text-xs text-[#9a9fc4] break-words">{cleanAddress}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={googleDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ea6f2a] hover:bg-[#bc3f00] text-white text-xs font-bold transition-colors shadow-sm"
          >
            <Navigation className="w-3.5 h-3.5" />
            Get Directions
          </a>
          <a
            href={appleDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#20205a] bg-[#0c0c3f] hover:border-[#20efe0]/60 text-[#dbe0fb] text-xs font-semibold transition-colors"
          >
            Apple Maps
            <ExternalLink className="w-3 h-3 text-[#20efe0]" />
          </a>
        </div>
      </div>

      <div className={`w-full bg-[#070826] ${compact ? "h-44" : "h-52 sm:h-60"}`}>
        <iframe
          title={`Map to ${destination}`}
          src={embedUrl}
          className="w-full h-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      </div>
    </div>
  )
}
