import { daysUntil, isOverdue } from '@/lib/billing/billingDateMath'
import { WARNING_DAYS_BEFORE_DUE } from '@/lib/stripe/subscriptionPlan'
import type { BillingRecord } from '@/lib/billing/billingStore'

export interface BillingView {
  mode: 'ok' | 'warning' | 'blocked'
  dueDate: string
  daysUntilDue: number
}

/**
 * Pure derivation of what to show, from the stored record and "today" — no KV/Stripe access,
 * so it's trivially unit-testable. `record === null` (cold start, nothing written yet) is
 * treated as "ok" so a fresh deploy never locks anyone out before billing is even configured.
 */
export function deriveBillingView(record: BillingRecord | null, todayIso: string): BillingView {
  if (!record) {
    return { mode: 'ok', dueDate: todayIso, daysUntilDue: WARNING_DAYS_BEFORE_DUE }
  }

  const daysUntilDue = daysUntil(record.dueDate, todayIso)

  if (isOverdue(record.dueDate, todayIso)) {
    return { mode: 'blocked', dueDate: record.dueDate, daysUntilDue }
  }
  if (daysUntilDue <= WARNING_DAYS_BEFORE_DUE) {
    return { mode: 'warning', dueDate: record.dueDate, daysUntilDue }
  }
  return { mode: 'ok', dueDate: record.dueDate, daysUntilDue }
}
