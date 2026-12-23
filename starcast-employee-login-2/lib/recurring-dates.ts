export type RecurrenceFrequency = "weekly" | "monthly" | "yearly"

export function isRecurringFrequency(
  value: string | null | undefined
): value is RecurrenceFrequency {
  return value === "weekly" || value === "monthly" || value === "yearly"
}

export function advanceOccurrenceDate(
  date: Date,
  frequency: RecurrenceFrequency,
  steps = 1
): Date {
  const next = new Date(date.getTime())
  if (frequency === "weekly") {
    next.setUTCDate(next.getUTCDate() + 7 * steps)
  } else if (frequency === "monthly") {
    next.setUTCMonth(next.getUTCMonth() + steps)
  } else if (frequency === "yearly") {
    next.setUTCFullYear(next.getUTCFullYear() + steps)
  }
  return next
}

export function getUpcomingOccurrences(
  startDate: Date | string,
  frequency: RecurrenceFrequency,
  count?: number
): Date[] {
  const base = startDate instanceof Date ? new Date(startDate.getTime()) : new Date(startDate)
  if (isNaN(base.getTime())) return []

  const total = count ?? (frequency === "weekly" ? 8 : frequency === "monthly" ? 6 : 3)
  const dates: Date[] = []
  for (let i = 0; i < total; i++) {
    dates.push(i === 0 ? new Date(base.getTime()) : advanceOccurrenceDate(base, frequency, i))
  }
  return dates
}

export function getRecurrencePeriodLabel(frequency: RecurrenceFrequency): string {
  if (frequency === "weekly") return "week"
  if (frequency === "monthly") return "month"
  return "year"
}
