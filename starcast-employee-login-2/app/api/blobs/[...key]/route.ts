import { type NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { uploadedBlobs } from "@/lib/db/schema"
import { inArray } from "drizzle-orm"

const INLINE_SAFE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/avif",
  "image/heic",
  "image/heif",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/ogg",
  "audio/flac",
  "audio/aac",
  "audio/webm",
])

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ key: string[] }> }
) {
  try {
    const resolvedParams = await params
    const rawKey = resolvedParams.key.join("/")
    let decodedKey: string
    let decodedBase: string
    const baseFilename = rawKey.split("/").pop() || ""
    try {
      decodedKey = decodeURIComponent(rawKey)
      decodedBase = decodeURIComponent(baseFilename)
    } catch {
      return new NextResponse("Invalid file key", { status: 400 })
    }

    const candidates = Array.from(
      new Set([
        rawKey,
        decodedKey,
        rawKey.replace(/^\/+/, ""),
        decodedKey.replace(/^\/+/, ""),
        `/${rawKey.replace(/^\/+/, "")}`,
        `/${decodedKey.replace(/^\/+/, "")}`,
        `bands/banners/${baseFilename}`,
        `bands/banners/${decodedBase}`,
        `bands/logos/${baseFilename}`,
        `bands/logos/${decodedBase}`,
        `articles/${baseFilename}`,
        `articles/${decodedBase}`,
        `uploads/${baseFilename}`,
        `uploads/${decodedBase}`,
      ])
    )

    try {
      const rows = await db
        .select()
        .from(uploadedBlobs)
        .where(inArray(uploadedBlobs.pathname, candidates))
        .limit(1)

      if (rows.length > 0 && rows[0].data) {
        const buffer = Buffer.from(rows[0].data, "base64")
        const rawMime = (rows[0].contentType || "application/octet-stream").toLowerCase().split(";")[0].trim()
        const isSafeInline = INLINE_SAFE_MIME_TYPES.has(rawMime)
        const totalLength = buffer.length
        const rangeHeader = request.headers.get("range")
        const baseHeaders: Record<string, string> = {
          "Content-Type": isSafeInline ? rawMime : "application/octet-stream",
          "Accept-Ranges": "bytes",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; media-src 'self'; sandbox",
          "Cache-Control": "public, max-age=31536000, immutable",
        }
        if (!isSafeInline) {
          const safeDownloadName = (decodedBase || "download.bin").replace(/[^a-zA-Z0-9._-]/g, "_")
          baseHeaders["Content-Disposition"] = `attachment; filename="${safeDownloadName}"`
        }

        // Proper HTTP 206 Partial Content support for Safari/iOS audio & media seeking
        if (rangeHeader && rangeHeader.startsWith("bytes=") && totalLength > 0) {
          const [rawStart, rawEnd] = rangeHeader.replace(/^bytes=/, "").split("-").map((s) => s.trim())
          let start = rawStart ? parseInt(rawStart, 10) : 0
          let end = rawEnd ? parseInt(rawEnd, 10) : totalLength - 1
          if (!rawStart && rawEnd) {
            const suffixLen = parseInt(rawEnd, 10)
            start = Math.max(0, totalLength - suffixLen)
            end = totalLength - 1
          }
          if (isNaN(start) || isNaN(end) || start < 0 || start >= totalLength || end < start) {
            return new NextResponse("Requested Range Not Satisfiable", {
              status: 416,
              headers: { "Content-Range": `bytes */${totalLength}` },
            })
          }
          end = Math.min(end, totalLength - 1)
          const chunk = buffer.subarray(start, end + 1)
          return new NextResponse(chunk, {
            status: 206,
            headers: {
              ...baseHeaders,
              "Content-Range": `bytes ${start}-${end}/${totalLength}`,
              "Content-Length": chunk.length.toString(),
            },
          })
        }

        return new NextResponse(buffer, {
          headers: {
            ...baseHeaders,
            "Content-Length": totalLength.toString(),
          },
        })
      }
    } catch (dbErr) {
      console.warn("DB blob lookup error:", dbErr)
    }

    return new NextResponse("File Not Found", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=60",
      },
    })
  } catch (err) {
    console.error("Error retrieving blob:", err)
    return new NextResponse("Error retrieving file", { status: 500 })
  }
}
