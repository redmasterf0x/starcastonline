import { ImageResponse } from "next/og"
import { db } from "@/lib/db"
import { bandEvents, bands, uploadedBlobs } from "@/lib/db/schema"
import { rollForwardRecurringEvents } from "@/lib/recurring-events"
import { eq, or } from "drizzle-orm"

export const runtime = "nodejs"

function cleanText(input?: string | null): string {
  if (!input) return ""
  return input
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

async function resolveImageDataUrl(imageUrl: string | null): Promise<string | null> {
  if (!imageUrl) return null
  if (imageUrl.startsWith("data:")) return imageUrl

  // 1. Internal /api/blobs/... stored in Postgres
  let blobKey: string | null = null
  if (imageUrl.includes("/api/blobs/")) {
    blobKey = imageUrl.split("/api/blobs/")[1]?.split(/[?#]/)[0] || null
  } else if (
    !imageUrl.startsWith("http://") &&
    !imageUrl.startsWith("https://") &&
    !imageUrl.startsWith("/")
  ) {
    blobKey = imageUrl
  }

  if (blobKey) {
    try {
      const decodedKey = decodeURIComponent(blobKey)
      const rows = await db
        .select()
        .from(uploadedBlobs)
        .where(or(eq(uploadedBlobs.pathname, blobKey), eq(uploadedBlobs.pathname, decodedKey)))
        .limit(1)

      if (rows.length > 0 && rows[0].data) {
        const mime = (rows[0].contentType || "image/jpeg").toLowerCase()
        // Satori natively renders png, jpeg, gif, svg
        if (
          mime.includes("png") ||
          mime.includes("jpeg") ||
          mime.includes("jpg") ||
          mime.includes("gif") ||
          mime.includes("webp")
        ) {
          return `data:${mime};base64,${rows[0].data}`
        }
      }
    } catch (err) {
      console.warn("OG Event card: Failed to load blob from DB", err)
    }
  }

  // 2. Safe external HTTPS URL (SSRF-guarded, 5MB max, image/* only)
  if (imageUrl.startsWith("https://")) {
    try {
      const parsed = new URL(imageUrl)
      const h = parsed.hostname.toLowerCase()
      if (
        h === "localhost" ||
        h === "127.0.0.1" ||
        h.startsWith("10.") ||
        h.startsWith("192.168.") ||
        h.startsWith("169.254.") ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(h)
      ) {
        return null
      }
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 3500)
      const res = await fetch(parsed.toString(), { signal: controller.signal, redirect: "error" })
      clearTimeout(timeout)

      if (res.ok) {
        const contentType = (res.headers.get("content-type") || "image/jpeg").toLowerCase()
        if (!contentType.startsWith("image/")) return null
        const len = Number(res.headers.get("content-length") || "0")
        if (len > 5 * 1024 * 1024) return null
        const buffer = await res.arrayBuffer()
        if (buffer.byteLength > 5 * 1024 * 1024) return null
        return `data:${contentType};base64,${Buffer.from(buffer).toString("base64")}`
      }
    } catch (err) {
      console.warn("OG Event card: Failed to fetch external image", err)
    }
  }

  return null
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  let eventTitle = "Live Event"
  let hostName = "StarCast Tickets"
  let venueName = ""
  let dateLabel = ""
  let priceLabel = "OFFICIAL TICKETS"
  let previewImageDataUrl: string | null = null

  try {
    await rollForwardRecurringEvents().catch(() => 0)
    const [row] = await db
      .select({
        event: bandEvents,
        bandName: bands.name,
        bandBannerUrl: bands.bannerUrl,
        bandLogoUrl: bands.logoUrl,
      })
      .from(bandEvents)
      .leftJoin(bands, eq(bands.id, bandEvents.bandId))
      .where(eq(bandEvents.id, id))
      .limit(1)

    if (row && row.event.status !== "pending_approval" && row.event.status !== "rejected") {
      eventTitle = cleanText(row.event.title) || "Live Event"
      hostName = cleanText(row.bandName || row.event.organizerName) || "StarCast Event"
      venueName = cleanText(row.event.venueName)

      const dt = new Date(row.event.eventDate)
      if (!isNaN(dt.getTime())) {
        const formattedDate = dt.toLocaleDateString("en-US", {
          timeZone: "America/Chicago",
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
        })
        const startStr = row.event.startTime ? ` • ${row.event.startTime}` : ""
        dateLabel = `${formattedDate}${startStr}`
      }

      if (row.event.status === "sold_out") {
        priceLabel = "SOLD OUT"
      } else if (row.event.priceCents > 0) {
        priceLabel = `$${(row.event.priceCents / 100).toFixed(2)} TICKETS`
      } else {
        priceLabel = "FREE ENTRY"
      }

      const rawPreview = row.event.flyerUrl || row.bandBannerUrl || row.bandLogoUrl || null
      previewImageDataUrl = await resolveImageDataUrl(rawPreview)
    }
  } catch (err) {
    console.error("OG Event card generation error:", err)
  }

  const ctaHeadline = `Get tickets to ${eventTitle} now!`
  const titleFontSize =
    ctaHeadline.length > 62 ? 36 : ctaHeadline.length > 44 ? 44 : ctaHeadline.length > 30 ? 50 : 56

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          position: "relative",
          overflow: "hidden",
          background: "linear-gradient(135deg, #05051f 0%, #0d0d42 55%, #170d38 100%)",
          color: "#f5f7ff",
          fontFamily: "sans-serif",
        }}
      >
        {/* Subtle background wash from event flyer */}
        {previewImageDataUrl && (
          <img
            src={previewImageDataUrl}
            alt=""
            style={{
              position: "absolute",
              top: "-20px",
              left: "-20px",
              width: "1240px",
              height: "670px",
              objectFit: "cover",
              opacity: 0.14,
            }}
          />
        )}

        {/* Dark cosmic vignette overlay */}
        <div
          style={{
            position: "absolute",
            inset: "0",
            background:
              "linear-gradient(90deg, rgba(5,5,31,0.86) 0%, rgba(12,12,63,0.92) 55%, rgba(5,5,31,0.96) 100%)",
            display: "flex",
          }}
        />

        {/* Top cosmic accent bar */}
        <div
          style={{
            position: "absolute",
            top: "0",
            left: "0",
            right: "0",
            height: "6px",
            background: "linear-gradient(90deg, #ea6f2a 0%, #ffd166 50%, #20efe0 100%)",
            display: "flex",
          }}
        />

        {/* Main 2-column layout */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            padding: "46px 52px",
            gap: "44px",
          }}
        >
          {/* Left: Event Preview Picture (full uncropped flyer) */}
          {previewImageDataUrl ? (
            <div
              style={{
                width: "490px",
                height: "510px",
                borderRadius: "24px",
                overflow: "hidden",
                border: "3px solid rgba(255, 209, 102, 0.45)",
                boxShadow: "0 24px 60px rgba(0, 0, 0, 0.65)",
                background: "#05051f",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <img
                src={previewImageDataUrl}
                alt={eventTitle}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                }}
              />
            </div>
          ) : (
            <div
              style={{
                width: "380px",
                height: "480px",
                borderRadius: "28px",
                border: "3px solid rgba(32, 239, 224, 0.35)",
                background: "linear-gradient(160deg, #121258 0%, #05052d 100%)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "32px",
                gap: "16px",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  fontSize: "76px",
                  color: "#ffd166",
                  display: "flex",
                }}
              >
                ★
              </div>
              <div
                style={{
                  fontSize: "26px",
                  fontWeight: 900,
                  letterSpacing: "0.12em",
                  color: "#ffffff",
                  textAlign: "center",
                  display: "flex",
                }}
              >
                STARCAST TICKETS
              </div>
              <div
                style={{
                  fontSize: "16px",
                  color: "#20efe0",
                  fontWeight: 700,
                  display: "flex",
                }}
              >
                OFFICIAL QR PASS
              </div>
            </div>
          )}

          {/* Right: Event CTA, Details & Brand */}
          <div
            style={{
              flex: 1,
              height: "100%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              paddingTop: "8px",
              paddingBottom: "8px",
            }}
          >
            {/* Top badges */}
            <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "8px 18px",
                  borderRadius: "999px",
                  background: "rgba(234, 111, 42, 0.2)",
                  border: "1.5px solid rgba(234, 111, 42, 0.65)",
                  color: "#ffd166",
                  fontSize: "17px",
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                }}
              >
                STARCAST TICKETS
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "8px 16px",
                  borderRadius: "999px",
                  background: "rgba(32, 239, 224, 0.14)",
                  border: "1.5px solid rgba(32, 239, 224, 0.45)",
                  color: "#20efe0",
                  fontSize: "16px",
                  fontWeight: 800,
                }}
              >
                {priceLabel}
              </div>
            </div>

            {/* Center: Headline + Presenter + Date/Venue */}
            <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
              <div
                style={{
                  fontSize: `${titleFontSize}px`,
                  fontWeight: 900,
                  lineHeight: 1.12,
                  color: "#ffffff",
                  letterSpacing: "-0.02em",
                  display: "flex",
                }}
              >
                {ctaHeadline}
              </div>

              <div
                style={{
                  fontSize: "23px",
                  fontWeight: 700,
                  color: "#ffd166",
                  display: "flex",
                }}
              >
                Presented by {hostName}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "4px" }}>
                {dateLabel && (
                  <div
                    style={{
                      fontSize: "21px",
                      fontWeight: 700,
                      color: "#dbe0fb",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <span style={{ color: "#20efe0", fontSize: "16px", fontWeight: 900, letterSpacing: "0.08em" }}>
                      WHEN
                    </span>
                    <span>{dateLabel}</span>
                  </div>
                )}
                {venueName && (
                  <div
                    style={{
                      fontSize: "21px",
                      fontWeight: 600,
                      color: "#cbd0f2",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <span style={{ color: "#ffd166", fontSize: "16px", fontWeight: 900, letterSpacing: "0.08em" }}>
                      WHERE
                    </span>
                    <span>{venueName}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom: Orange CTA button + domain */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "16px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "16px 32px",
                  borderRadius: "16px",
                  background: "linear-gradient(90deg, #ea6f2a 0%, #f59e0b 100%)",
                  color: "#05051f",
                  fontSize: "22px",
                  fontWeight: 900,
                  letterSpacing: "0.02em",
                  boxShadow: "0 10px 30px rgba(234, 111, 42, 0.4)",
                }}
              >
                GET TICKETS NOW →
              </div>

              <div
                style={{
                  fontSize: "19px",
                  fontWeight: 700,
                  color: "#9a9fc4",
                  display: "flex",
                }}
              >
                starcast.online
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  )
}
