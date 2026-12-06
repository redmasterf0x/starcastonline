import { type NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { uploadedBlobs } from "@/lib/db/schema"
import { scanAudioForCopyrightAndDuplicates } from "@/lib/audio-fingerprint"
import { auth } from "@/lib/auth"

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024 // 10MB
const MAX_AUDIO_SIZE_BYTES = 50 * 1024 * 1024 // 50MB

const SAFE_IMAGE_MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  bmp: "image/bmp",
  avif: "image/avif",
}

const SAFE_AUDIO_MIME_BY_EXT: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  flac: "audio/flac",
  aac: "audio/aac",
  weba: "audio/webm",
  webm: "audio/webm",
}

function sanitizeFolder(raw: string | null): string {
  if (!raw) return "uploads"
  const cleaned = raw
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
  if (!cleaned || cleaned.includes("..") || !/^[a-zA-Z0-9/_-]{1,80}$/.test(cleaned)) {
    return "uploads"
  }
  return cleaned
}

export async function POST(request: NextRequest) {
  try {
    // Security: Require an authenticated user session for all uploads
    const session = await auth.api.getSession({ headers: request.headers })
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Authentication required to upload files." }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get("file") as File | null
    const folder = sanitizeFolder(formData.get("folder") as string | null)

    if (!file || file.size <= 0) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 })
    }

    const rawExt = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() || "" : ""
    const safeImageMime = SAFE_IMAGE_MIME_BY_EXT[rawExt]
    const safeAudioMime = SAFE_AUDIO_MIME_BY_EXT[rawExt]

    // Infer raster image from file.type ONLY for standard non-SVG raster formats when extension is missing
    const fallbackRasterMime =
      !rawExt && ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)
        ? file.type
        : undefined
    const fallbackAudioMime =
      !rawExt && ["audio/mpeg", "audio/wav", "audio/mp4", "audio/ogg", "audio/flac", "audio/webm"].includes(file.type)
        ? file.type
        : undefined

    const resolvedImageMime = safeImageMime || fallbackRasterMime
    const resolvedAudioMime = safeAudioMime || fallbackAudioMime
    const isImage = Boolean(resolvedImageMime)
    const isAudio = Boolean(resolvedAudioMime)

    // Strictly reject SVG, HTML, scripts, and unknown executable extensions to prevent Stored XSS
    if (!isImage && !isAudio) {
      return NextResponse.json(
        {
          error:
            "File type is not supported. Please upload a raster image (JPG, PNG, WEBP, GIF) or audio file (MP3, WAV, M4A, FLAC).",
        },
        { status: 400 }
      )
    }

    if (folder === "community" && !isImage) {
      return NextResponse.json(
        { error: "Only image files (JPG, PNG, WEBP, GIF) can be attached to posts." },
        { status: 400 }
      )
    }

    if (isImage && file.size > MAX_IMAGE_SIZE_BYTES) {
      return NextResponse.json(
        { error: `Image file exceeds maximum limit of 10MB (file is ${(file.size / (1024 * 1024)).toFixed(1)}MB).` },
        { status: 413 }
      )
    }

    if (isAudio && file.size > MAX_AUDIO_SIZE_BYTES) {
      return NextResponse.json(
        { error: `Audio file exceeds maximum limit of 50MB (file is ${(file.size / (1024 * 1024)).toFixed(1)}MB).` },
        { status: 413 }
      )
    }

    const safeMimeType = resolvedImageMime || resolvedAudioMime || "application/octet-stream"
    const sanitizedName = (file.name || "upload").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120)
    const pathname = `${folder}/${Date.now()}-${sanitizedName}`
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    const base64Data = buffer.toString("base64")

    let audioScan = null
    if (isAudio) {
      try {
        const extractedBandId = folder.startsWith("bands/") ? folder.split("/")[1] : undefined
        audioScan = await scanAudioForCopyrightAndDuplicates(buffer, {
          bandId: extractedBandId,
          title: file.name,
        })

        if (audioScan.status === "quarantined") {
          return NextResponse.json(
            {
              error:
                audioScan.matchDetails.notes ||
                "Copyright collision: this exact audio master is already registered by another artist on StarCast Online.",
              audioScan,
            },
            { status: 409 }
          )
        }
      } catch (scanErr) {
        console.warn("Audio fingerprint scan encountered non-fatal error:", scanErr)
      }
    }

    await db
      .insert(uploadedBlobs)
      .values({
        pathname,
        contentType: safeMimeType,
        data: base64Data,
      })
      .onConflictDoUpdate({
        target: uploadedBlobs.pathname,
        set: {
          contentType: safeMimeType,
          data: base64Data,
        },
      })

    return NextResponse.json({
      url: `/api/blobs/${pathname}`,
      audioScan: audioScan
        ? {
            audioHash: audioScan.audioHash,
            fingerprint: audioScan.fingerprint,
            fingerprintAlgorithm: audioScan.fingerprintAlgorithm,
            durationSeconds: audioScan.durationSeconds,
            proofOfMasterHash: audioScan.proofOfMasterHash,
            status: audioScan.status,
            matchDetails: audioScan.matchDetails,
          }
        : undefined,
    })
  } catch (error) {
    console.error("Upload error:", error)
    return NextResponse.json({ error: "Upload failed" }, { status: 500 })
  }
}
