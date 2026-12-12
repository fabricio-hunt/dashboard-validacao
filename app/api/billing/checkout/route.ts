import { NextRequest, NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe/stripeServer'
import { MAINTENANCE_AMOUNT_CENTS, MAINTENANCE_CURRENCY, MAINTENANCE_PRODUCT_NAME } from '@/lib/stripe/subscriptionPlan'
import { ensureBillingRecordInitialized, recordCheckoutSessionCreated } from '@/lib/billing/billingStore'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
}

/**
 * Creates a fresh one-time Checkout Session (card + Pix) for the current billing cycle.
 * Not a Stripe Subscription: Pix has no automatic recurring debit, so each cycle gets its own
 * session, created on demand here rather than pre-generated — see docs/STRIPE_MAINTENANCE_PLAN.md.
 */
export async function POST(req: NextRequest) {
  try {
    const record = await ensureBillingRecordInitialized()
    const stripe = getStripe()
    const origin = req.nextUrl.origin

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      allowed_payment_method_types: ['card', 'pix'],
      customer: record.stripeCustomerId ?? undefined,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: MAINTENANCE_CURRENCY,
            unit_amount: MAINTENANCE_AMOUNT_CENTS,
            product_data: { name: MAINTENANCE_PRODUCT_NAME },
          },
        },
      ],
      metadata: { dueDate: record.dueDate },
      success_url: `${origin}/?pagamento=sucesso`,
      cancel_url: `${origin}/?pagamento=cancelado`,
    })

    await recordCheckoutSessionCreated(session.id, typeof session.customer === 'string' ? session.customer : null)

    return NextResponse.json({ url: session.url }, { headers: NO_STORE_HEADERS })
  } catch (err: unknown) {
    console.error('[billing/checkout] Falha ao criar a sessão de pagamento:', err)
    return NextResponse.json(
      { message: 'Não foi possível iniciar o pagamento. Tente novamente em instantes.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
