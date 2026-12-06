import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { bandLinks, bands } from "@/lib/db/schema"
import { getViewerPermissions } from "@/lib/permissions"
import { and, asc, eq } from "drizzle-orm"

function sanitizeSafeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : !trimmed.includes(":") && trimmed.includes(".")
      ? `https://${trimmed}`
      : null
  if (!candidate) return null
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null
    return parsed.toString()
  } catch {
    return null
  }
}

/** GET /api/bands/[slug]/links */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const band = await db
    .select()
    .from(bands)
    .where(eq(bands.slug, slug))
    .limit(1)
    .then((r) => r[0])
  if (!band) return NextResponse.json({ error: "Band not found" }, { status: 404 })

  const links = await db
    .select()
    .from(bandLinks)
    .where(eq(bandLinks.bandId, band.id))
    .orderBy(asc(bandLinks.position))

  return NextResponse.json(links)
}

/** POST /api/bands/[slug]/links */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const viewer = await getViewerPermissions()
  if (!viewer) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })

  const { slug } = await params
  const band = await db
    .select()
    .from(bands)
    .where(eq(bands.slug, slug))
    .limit(1)
    .then((r) => r[0])
  if (!band) return NextResponse.json({ error: "Band not found" }, { status: 404 })

  const canEdit = band.ownerUserId === viewer.userId || viewer.isAdmin
  if (!canEdit) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const body = await request.json()
  const { label, url, icon, position } = body
  const safeUrl = sanitizeSafeExternalUrl(url)
  if (!label?.trim() || !safeUrl) {
    return NextResponse.json({ error: "Valid label and https:// URL required" }, { status: 400 })
  }

  const [newLink] = await db
    .insert(bandLinks)
    .values({
      bandId: band.id,
      label: String(label).trim().slice(0, 120),
      url: safeUrl,
      icon: icon ? String(icon).slice(0, 60) : null,
      position: Number.isFinite(Number(position)) ? Math.floor(Number(position)) : 0,
    })
    .returning()

  return NextResponse.json(newLink, { status: 201 })
}

/** PUT /api/bands/[slug]/links */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ slug: string; id?: string }> }
) {
  const viewer = await getViewerPermissions()
  if (!viewer) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })

  const resolvedParams = await params
  const { slug } = resolvedParams
  const band = await db
    .select()
    .from(bands)
    .where(eq(bands.slug, slug))
    .limit(1)
    .then((r) => r[0])
  if (!band) return NextResponse.json({ error: "Band not found" }, { status: 404 })

  const canEdit = band.ownerUserId === viewer.userId || viewer.isAdmin
  if (!canEdit) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const body = await request.json()
  const urlObj = new URL(request.url)
  const linkId = Number(body.id ?? urlObj.searchParams.get("id") ?? resolvedParams.id)
  if (!linkId || isNaN(linkId)) {
    return NextResponse.json({ error: "Missing link id" }, { status: 400 })
  }

  const { label, url, icon, position } = body
  let safeUrl: string | undefined = undefined
  if (url !== undefined) {
    const validated = sanitizeSafeExternalUrl(url)
    if (!validated) {
      return NextResponse.json({ error: "Invalid link URL; must be https:// or http://" }, { status: 400 })
    }
    safeUrl = validated
  }

  const [updated] = await db
    .update(bandLinks)
    .set({
      ...(label !== undefined ? { label: String(label).trim().slice(0, 120) } : {}),
      ...(safeUrl !== undefined ? { url: safeUrl } : {}),
      ...(icon !== undefined ? { icon: icon ? String(icon).slice(0, 60) : null } : {}),
      ...(position !== undefined && Number.isFinite(Number(position))
        ? { position: Math.floor(Number(position)) }
        : {}),
    })
    .where(and(eq(bandLinks.id, linkId), eq(bandLinks.bandId, band.id)))
    .returning()

  if (!updated) {
    return NextResponse.json({ error: "Link not found for this band" }, { status: 404 })
  }

  return NextResponse.json(updated)
}

/** DELETE /api/bands/[slug]/links */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ slug: string; id?: string }> }
) {
  const viewer = await getViewerPermissions()
  if (!viewer) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })

  const resolvedParams = await params
  const { slug } = resolvedParams
  const band = await db
    .select()
    .from(bands)
    .where(eq(bands.slug, slug))
    .limit(1)
    .then((r) => r[0])
  if (!band) return NextResponse.json({ error: "Band not found" }, { status: 404 })

  const canEdit = band.ownerUserId === viewer.userId || viewer.isAdmin
  if (!canEdit) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const urlObj = new URL(request.url)
  let bodyId: any
  try {
    const body = await request.json()
    bodyId = body?.id
  } catch {
    // Body can be empty on DELETE
  }
  const linkId = Number(bodyId ?? urlObj.searchParams.get("id") ?? resolvedParams.id)
  if (!linkId || isNaN(linkId)) {
    return NextResponse.json({ error: "Missing link id" }, { status: 400 })
  }

  await db
    .delete(bandLinks)
    .where(and(eq(bandLinks.id, linkId), eq(bandLinks.bandId, band.id)))
  return NextResponse.json({ success: true })
}
