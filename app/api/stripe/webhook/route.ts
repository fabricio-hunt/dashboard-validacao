import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { getStripe } from '@/lib/stripe/stripeServer'
import { applyPaymentConfirmed } from '@/lib/billing/billingStore'

export const dynamic = 'force-dynamic'

/**
 * Stripe signs this payload against the exact raw bytes it sent — req.text() here is load-bearing.
 * Parsing with req.json() and re-serializing would alter whitespace/key order and silently break
 * signature verification. Do not add body-parsing middleware in front of this route.
 */
export async function POST(req: NextRequest) {
  const signature = req.headers.get('stripe-signature')
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
  if (!signature || !webhookSecret) {
    return NextResponse.json({ message: 'Webhook não configurado.' }, { status: 400 })
  }

  const rawBody = await req.text()

  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(rawBody, signature, webhookSecret)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Assinatura inválida.'
    return NextResponse.json({ message }, { status: 400 })
  }

  try {
    // checkout.session.completed fires once the Checkout UX is "done", but for Pix the payment
    // itself is asynchronous — the money has only actually landed once async_payment_succeeded
    // fires. Treating "completed" alone as paid would unblock access before a Pix QR is settled.
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object as Stripe.Checkout.Session
      if (session.payment_status === 'paid') {
        const result = await applyPaymentConfirmed({
          eventId: event.id,
          customerId: typeof session.customer === 'string' ? session.customer : null,
          paidAt: new Date(session.created * 1000).toISOString(),
          sessionDueDate: session.metadata?.dueDate ?? null,
        })
        if (result === 'ignored') {
          console.warn('[stripe/webhook] Pagamento ignorado: dueDate da sessão não confere com o ciclo vigente.', {
            eventId: event.id,
            sessionId: session.id,
            sessionDueDate: session.metadata?.dueDate ?? null,
          })
        }
      }
    }

    return NextResponse.json({ received: true })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao processar o webhook.'
    return NextResponse.json({ message }, { status: 500 })
  }
}
