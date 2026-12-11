import { NextResponse } from 'next/server'
import { getBillingRecord } from '@/lib/billing/billingStore'
import { deriveBillingView } from '@/lib/billing/billingStatus'
import { todayIsoInBrt } from '@/lib/billing/billingDateMath'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
}

/** Manual verification / health-check endpoint. Not used by the gate itself (it reads the record directly). */
export async function GET() {
  let record = null
  try {
    record = await getBillingRecord()
  } catch (err) {
    console.error('[billing/status] Falha ao ler o status de cobrança:', err)
  }
  const view = deriveBillingView(record, todayIsoInBrt())
  return NextResponse.json(view, { headers: NO_STORE_HEADERS })
}
