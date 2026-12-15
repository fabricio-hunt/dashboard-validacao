'use client'

import { useEffect, useState } from 'react'

function formatDueDateBr(iso: string): string {
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}

/**
 * Small permanent header badge showing the next maintenance due date. BillingGate only surfaces
 * this (via BillingWarningModal) in the 5 days before the due date, so without this badge the
 * client has no way to check or anticipate it earlier. Fetches its own data instead of threading
 * billing props through DashboardShell, since BillingGate sits above the whole app in
 * app/layout.tsx and never renders this far down. Mode 'blocked' never reaches here: in that
 * case BillingGate replaces the dashboard with BillingBlockedScreen instead of rendering it.
 */
export function BillingDueBadge() {
  const [dueDate, setDueDate] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/billing/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { dueDate?: string } | null) => {
        if (!cancelled && data?.dueDate) setDueDate(data.dueDate)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  if (!dueDate) return null

  return (
    <span className="hidden sm:inline-block shrink-0 px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-sap-band-blue text-sap-primary-deep border border-sap-primary/20 whitespace-nowrap">
      Pagamento vence em {formatDueDateBr(dueDate)}
    </span>
  )
}
