"use server"

import { db } from "@/lib/db"
import { auth } from "@/lib/auth"
import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import {
  productions,
  productionCrew,
  productionRequests,
  profiles,
} from "@/lib/db/schema"
import { desc, asc, eq, or } from "drizzle-orm"

async function getSession() {
  return auth.api.getSession({ headers: await headers() })
}

async function requireUserId() {
  const session = await getSession()
  if (!session?.user) throw new Error("Unauthorized")
  return session.user.id
}

async function requireCrew() {
  const userId = await requireUserId()
  const rows = await db
    .select({
      isEmployee: profiles.isEmployee,
      isAdmin: profiles.isAdmin,
      role: profiles.role,
      canManageCalendar: profiles.canManageCalendar,
    })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1)
  const p = rows[0]
  const isAdmin = Boolean(p?.isAdmin || p?.role === "admin")
  const isCrew = Boolean(
    isAdmin || p?.isEmployee || p?.canManageCalendar || p?.role === "staff" || p?.role === "production"
  )
  if (!p || !isCrew) throw new Error("Forbidden")
  return {
    userId,
    isAdmin,
    isCrew,
    canManageCalendar: Boolean(isAdmin || p.canManageCalendar || p.role === "production"),
  }
}

/**
  * Requires the viewer to be staff AND have permission to add/edit calendar
  * events. Admins and crew members have calendar access.
  */
async function requireCalendarManager() {
  const crew = await requireCrew()
  if (!crew.canManageCalendar) throw new Error("Forbidden")
  return crew
}

function iso(d: Date | null): string | null {
  return d ? d.toISOString() : null
}

/** Current viewer's role flags for the production page. */
export async function getProductionViewer() {
  const session = await getSession()
  if (!session?.user) return null
  const rows = await db
    .select({
      isEmployee: profiles.isEmployee,
      isAdmin: profiles.isAdmin,
      role: profiles.role,
      canManageCalendar: profiles.canManageCalendar,
    })
    .from(profiles)
    .where(eq(profiles.userId, session.user.id))
    .limit(1)
  const p = rows[0]
  const isAdmin = Boolean((p?.isAdmin ?? false) || p?.role === "admin")
  const isCrew = Boolean(
    isAdmin ||
      (p?.isEmployee ?? false) ||
      (p?.canManageCalendar ?? false) ||
      p?.role === "staff" ||
      p?.role === "production"
  )
  return {
    userId: session.user.id,
    is_admin: isAdmin,
    is_employee: isCrew,
    can_manage_calendar: Boolean(isAdmin || p?.canManageCalendar || p?.role === "production"),
  }
}

/** All productions plus crew counts and crew assignments keyed by production id. */
export async function listProductions() {
  await requireCrew()
  const rows = await db.select().from(productions).orderBy(asc(productions.startDate))
  const crewRows = await db
    .select({
      productionId: productionCrew.productionId,
      userId: productionCrew.userId,
      role: productionCrew.role,
    })
    .from(productionCrew)

  const crewCounts: Record<string, number> = {}
  const crewByProduction: Record<string, { user_id: string; role: string }[]> = {}
  for (const c of crewRows) {
    crewCounts[c.productionId] = (crewCounts[c.productionId] ?? 0) + 1
    if (!crewByProduction[c.productionId]) {
      crewByProduction[c.productionId] = []
    }
    crewByProduction[c.productionId].push({
      user_id: c.userId,
      role: c.role ?? "",
    })
  }

  const mapped = rows.map((p) => ({
    id: p.id,
    title: p.title,
    description: p.description,
    start_date: iso(p.startDate) ?? "",
    end_date: iso(p.endDate),
    location: p.location,
    status: p.status,
    is_recurring: p.isRecurring,
    recurrence_frequency: p.recurrenceFrequency,
    recurrence_end_date: iso(p.recurrenceEndDate),
    assigned_crew: crewByProduction[p.id] ?? [],
  }))

  return { productions: mapped, crewCounts }
}

/** Production requests with the requester's name joined in. */
export async function listProductionRequests() {
  await requireCrew()
  const rows = await db
    .select({
      id: productionRequests.id,
      title: productionRequests.title,
      description: productionRequests.description,
      requested_date: productionRequests.requestedDate,
      location: productionRequests.location,
      requested_by: productionRequests.userId,
      status: productionRequests.status,
      is_recurring: productionRequests.isRecurring,
      recurrence_frequency: productionRequests.recurrenceFrequency,
      recurrence_end_date: productionRequests.recurrenceEndDate,
      firstName: profiles.firstName,
      lastName: profiles.lastName,
    })
    .from(productionRequests)
    .leftJoin(profiles, eq(profiles.userId, productionRequests.userId))
    .orderBy(desc(productionRequests.createdAt))

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    requested_date: iso(r.requested_date),
    location: r.location,
    requested_by: r.requested_by,
    status: r.status,
    is_recurring: r.is_recurring,
    recurrence_frequency: r.recurrence_frequency,
    recurrence_end_date: iso(r.recurrence_end_date),
    requester:
      r.firstName || r.lastName
        ? { first_name: r.firstName ?? "", last_name: r.lastName ?? "" }
        : null,
  }))
}

/** All crew members (employees & staff) for the assignment picker. */
export async function listCrewMembers() {
  await requireCrew()
  const rows = await db
    .select()
    .from(profiles)
    .where(or(eq(profiles.isEmployee, true), eq(profiles.role, "staff"), eq(profiles.isAdmin, true), eq(profiles.role, "admin")))
    .orderBy(asc(profiles.firstName))
  return rows.map((p) => ({
    user_id: p.userId,
    first_name: p.firstName,
    last_name: p.lastName,
    email: p.email,
    phone: p.phone,
    profile_pic: p.profilePic,
    location: p.location,
  }))
}

const recurrenceFrequencies = ["daily", "weekly", "monthly", "quarterly", "yearly"] as const
const MAX_RECURRENCE_OCCURRENCES = 500

type RecurrenceFrequency = (typeof recurrenceFrequencies)[number]

type ProductionInput = {
  title: string
  description?: string | null
  start_date: string
  end_date?: string | null
  location?: string | null
  status: string
  is_recurring?: boolean
  recurrence_frequency?: string | null
  recurrence_end_date?: string | null
}

function parseRecurrenceEndDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr || !dateStr.trim()) return null
  const rawDate = dateStr.trim().slice(0, 10)
  const d = new Date(`${rawDate}T23:59:59.999Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

function getApproximateOccurrenceCount(start: Date, end: Date, frequency: RecurrenceFrequency) {
  const days = Math.floor((end.getTime() - start.getTime()) / 86_400_000)
  if (frequency === "daily") return days + 1
  if (frequency === "weekly") return Math.floor(days / 7) + 1
  if (frequency === "monthly") return Math.floor(days / 28) + 1
  if (frequency === "quarterly") return Math.floor(days / 84) + 1
  return Math.floor(days / 365) + 1
}

function validateProductionInput(input: ProductionInput) {
  if (!input.title.trim()) throw new Error("A title is required")
  const start = new Date(input.start_date)
  if (Number.isNaN(start.getTime())) throw new Error("A valid start date is required")

  if (input.end_date) {
    const end = new Date(input.end_date)
    if (!Number.isNaN(end.getTime()) && end < start) {
      throw new Error("The end date must be on or after the start date")
    }
  }

  if (!input.is_recurring) return

  if (!recurrenceFrequencies.includes(input.recurrence_frequency as RecurrenceFrequency)) {
    throw new Error("Select a valid repeat frequency")
  }
  if (!input.recurrence_end_date) return

  const recurrenceEnd = parseRecurrenceEndDate(input.recurrence_end_date)
  if (!recurrenceEnd || recurrenceEnd < start) {
    throw new Error("The repeat end date must be on or after the start date")
  }
  if (getApproximateOccurrenceCount(start, recurrenceEnd, input.recurrence_frequency as RecurrenceFrequency) > MAX_RECURRENCE_OCCURRENCES) {
    throw new Error(`Repeating schedules are limited to ${MAX_RECURRENCE_OCCURRENCES} occurrences`)
  }
}

/** Create a production and its crew assignments. Returns the new production row. */
export async function createProduction(
  input: ProductionInput,
  crew: { user_id: string; role?: string | null }[],
) {
  await requireCalendarManager()
  validateProductionInput(input)
  const [row] = await db
    .insert(productions)
    .values({
      title: input.title.trim(),
      description: input.description || null,
      startDate: new Date(input.start_date),
      endDate: input.end_date ? new Date(input.end_date) : null,
      location: input.location || null,
      status: input.status,
      isRecurring: input.is_recurring ?? false,
      recurrenceFrequency: input.is_recurring ? input.recurrence_frequency || null : null,
      recurrenceEndDate:
        input.is_recurring && input.recurrence_end_date
          ? parseRecurrenceEndDate(input.recurrence_end_date)
          : null,
    })
    .returning()

  if (crew.length > 0) {
    await db.insert(productionCrew).values(
      crew.map((c) => ({
        productionId: row.id,
        userId: c.user_id,
        role: c.role || null,
        notifiedAt: new Date(),
      })),
    )
  }

  revalidatePath("/production")

  return {
    id: row.id,
    title: row.title,
    start_date: iso(row.startDate),
    location: row.location,
  }
}

/** Update an existing production and optionally its crew assignments. */
export async function updateProduction(
  id: string,
  input: ProductionInput,
  crew?: { user_id: string; role?: string | null }[],
) {
  await requireCalendarManager()
  validateProductionInput(input)

  const baseId = id.split("--occurrence-")[0]
  const recurrenceEndDate =
    input.is_recurring && input.recurrence_end_date
      ? parseRecurrenceEndDate(input.recurrence_end_date)
      : null

  const result = await db
    .update(productions)
    .set({
      title: input.title.trim(),
      description: input.description || null,
      startDate: new Date(input.start_date),
      endDate: input.end_date ? new Date(input.end_date) : null,
      location: input.location || null,
      status: input.status,
      isRecurring: input.is_recurring ?? false,
      recurrenceFrequency: input.is_recurring ? input.recurrence_frequency || null : null,
      recurrenceEndDate,
    })
    .where(eq(productions.id, baseId))
    .returning()

  if (!result || result.length === 0) {
    throw new Error("Production not found in database or could not be updated")
  }

  if (crew !== undefined) {
    await db.delete(productionCrew).where(eq(productionCrew.productionId, baseId))
    if (crew.length > 0) {
      await db.insert(productionCrew).values(
        crew.map((c) => ({
          productionId: baseId,
          userId: c.user_id,
          role: c.role || null,
          notifiedAt: new Date(),
        })),
      )
    }
  }

  revalidatePath("/production")

  return {
    id: result[0].id,
    title: result[0].title,
    start_date: iso(result[0].startDate),
  }
}

/** Delete a production and its crew assignments. */
export async function deleteProduction(id: string) {
  await requireCalendarManager()
  const baseId = id.split("--occurrence-")[0]
  await db.delete(productionCrew).where(eq(productionCrew.productionId, baseId))
  const result = await db.delete(productions).where(eq(productions.id, baseId)).returning()

  if (!result || result.length === 0) {
    throw new Error("Production not found or could not be deleted")
  }

  revalidatePath("/production")
  return { success: true }
}

/** Clear all productions and crew assignments from the calendar (Admin only). */
export async function clearAllProductions() {
  const crew = await requireCrew()
  if (!crew.isAdmin) throw new Error("Forbidden: Only admins can clear the entire production calendar.")
  await db.delete(productionCrew)
  await db.delete(productions)
  revalidatePath("/production")
  return { success: true }
}

/** Submit a new production request (any signed-in user). */
export async function submitProductionRequest(input: ProductionInput) {
  const userId = await requireUserId()
  validateProductionInput(input)
  await db.insert(productionRequests).values({
    userId,
    title: input.title.trim(),
    description: input.description || null,
    requestedDate: input.start_date ? new Date(input.start_date) : null,
    location: input.location || null,
    isRecurring: input.is_recurring ?? false,
    recurrenceFrequency: input.is_recurring ? input.recurrence_frequency || null : null,
    recurrenceEndDate:
      input.is_recurring && input.recurrence_end_date
        ? parseRecurrenceEndDate(input.recurrence_end_date)
        : null,
  })
  revalidatePath("/production")
}

/** Approve a request: create the production and mark the request approved. */
export async function approveProductionRequest(request: {
  id: string
  title: string
  description?: string | null
  requested_date?: string | null
  location?: string | null
  is_recurring?: boolean
  recurrence_frequency?: string | null
  recurrence_end_date?: string | null
}) {
  await requireCalendarManager()
  const input: ProductionInput = {
    title: request.title,
    description: request.description,
    start_date: request.requested_date || "",
    location: request.location,
    status: "upcoming",
    is_recurring: request.is_recurring,
    recurrence_frequency: request.recurrence_frequency,
    recurrence_end_date: request.recurrence_end_date,
  }
  validateProductionInput(input)
  await db.insert(productions).values({
    title: request.title,
    description: request.description || null,
    startDate: new Date(input.start_date),
    location: request.location || null,
    status: "upcoming",
    isRecurring: request.is_recurring ?? false,
    recurrenceFrequency: request.is_recurring ? request.recurrence_frequency || null : null,
    recurrenceEndDate:
      request.is_recurring && request.recurrence_end_date
        ? parseRecurrenceEndDate(request.recurrence_end_date)
        : null,
  })
  await db
    .update(productionRequests)
    .set({ status: "approved" })
    .where(eq(productionRequests.id, request.id))
  revalidatePath("/production")
}

/** Reject a production request. */
export async function rejectProductionRequest(requestId: string) {
  await requireCalendarManager()
  await db
    .update(productionRequests)
    .set({ status: "rejected" })
    .where(eq(productionRequests.id, requestId))
  revalidatePath("/production")
}
