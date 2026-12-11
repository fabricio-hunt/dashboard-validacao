/**
 * Pure date math for the monthly maintenance due date. Mirrors the BRT (UTC-3) convention
 * already used in app/api/cron/stock-decrement/route.ts so "today" doesn't shift with the
 * UTC clock of whichever region runs the Vercel function.
 */
import { DUE_DAY_OF_MONTH } from '@/lib/stripe/subscriptionPlan'

const BRT_OFFSET_MS = 3 * 60 * 60 * 1000

function toBrtShifted(nowUtc: Date): Date {
  return new Date(nowUtc.getTime() - BRT_OFFSET_MS)
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function isoFromParts(year: number, month0: number, day: number): string {
  return `${year}-${pad(month0 + 1)}-${pad(day)}`
}

function parseIsoDateParts(iso: string): { year: number; month0: number; day: number } {
  const [year, month, day] = iso.split('-').map(Number)
  return { year, month0: month - 1, day }
}

/** Today's calendar date in BRT, as "YYYY-MM-DD". */
export function todayIsoInBrt(nowUtc: Date = new Date()): string {
  const brt = toBrtShifted(nowUtc)
  return isoFromParts(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate())
}

export function lastDayOfMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate()
}

/** Due date for a given month, clamped to the last day when the month is shorter than DUE_DAY_OF_MONTH (February). */
export function dueDateForCycle(year: number, month0: number): string {
  const day = Math.min(DUE_DAY_OF_MONTH, lastDayOfMonth(year, month0))
  return isoFromParts(year, month0, day)
}

/** Due date of the calendar month following `currentDueDateIso`, with the same end-of-month clamp. */
export function nextCycleDueDate(currentDueDateIso: string): string {
  const { year, month0 } = parseIsoDateParts(currentDueDateIso)
  const nextMonth0Raw = month0 + 1
  const nextYear = year + Math.floor(nextMonth0Raw / 12)
  const nextMonth0 = ((nextMonth0Raw % 12) + 12) % 12
  return dueDateForCycle(nextYear, nextMonth0)
}

/** Whole days between `todayIso` and `dueDateIso` (positive = due date is in the future). */
export function daysUntil(dueDateIso: string, todayIso: string): number {
  const due = parseIsoDateParts(dueDateIso)
  const today = parseIsoDateParts(todayIso)
  const dueMs = Date.UTC(due.year, due.month0, due.day)
  const todayMs = Date.UTC(today.year, today.month0, today.day)
  return Math.round((dueMs - todayMs) / (24 * 60 * 60 * 1000))
}

export function isOverdue(dueDateIso: string, todayIso: string): boolean {
  return daysUntil(dueDateIso, todayIso) < 0
}

/**
 * Due date to seed a brand-new billing record with, given "now": this month's due date if it
 * hasn't passed yet, otherwise next month's — so a cold start never seeds an already-overdue date.
 */
export function currentCycleDueDate(nowUtc: Date = new Date()): string {
  const brt = toBrtShifted(nowUtc)
  const year = brt.getUTCFullYear()
  const month0 = brt.getUTCMonth()
  const day = brt.getUTCDate()
  const thisMonthDue = dueDateForCycle(year, month0)
  const thisMonthDueDay = Math.min(DUE_DAY_OF_MONTH, lastDayOfMonth(year, month0))
  return day <= thisMonthDueDay ? thisMonthDue : nextCycleDueDate(thisMonthDue)
}
