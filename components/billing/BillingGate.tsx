import { cookies } from 'next/headers'
import { getBillingRecord } from '@/lib/billing/billingStore'
import { deriveBillingView } from '@/lib/billing/billingStatus'
import { todayIsoInBrt } from '@/lib/billing/billingDateMath'
import { ADMIN_BYPASS_COOKIE, isAdminBypassActive } from '@/lib/billing/adminBypass'
import { BillingBlockedScreen } from '@/components/billing/BillingBlockedScreen'
import { BillingWarningModal } from '@/components/billing/BillingWarningModal'

/**
 * Single wiring point for the billing paywall, composed around {children} in app/layout.tsx.
 * No auth/session exists in this app, so this is the only choke point every page renders
 * through; app/api/** route handlers bypass layouts entirely and are unaffected.
 */
export async function BillingGate({ children }: { children: React.ReactNode }) {
  const bypassCookie = cookies().get(ADMIN_BYPASS_COOKIE)?.value
  if (isAdminBypassActive(bypassCookie)) {
    return <>{children}</>
  }

  // Billing config/infra problems (missing Redis credentials, Redis outage, etc.) must never
  // take the whole dashboard down — fail open (treat as "ok") and let the error surface in logs.
  let record = null
  try {
    record = await getBillingRecord()
  } catch (err) {
    console.error('[BillingGate] Falha ao ler o status de cobrança, liberando acesso:', err)
  }

  const view = deriveBillingView(record, todayIsoInBrt())

  if (view.mode === 'blocked') {
    return <BillingBlockedScreen dueDate={view.dueDate} />
  }

  return (
    <>
      {children}
      {view.mode === 'warning' && <BillingWarningModal dueDate={view.dueDate} daysUntilDue={view.daysUntilDue} />}
    </>
  )
}
