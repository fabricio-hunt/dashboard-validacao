import Stripe from 'stripe'

let cachedClient: Stripe | null = null

/** Server-only Stripe SDK singleton. Never import this from a client component. */
export function getStripe(): Stripe {
  if (cachedClient) return cachedClient

  const secretKey = process.env.STRIPE_SECRET_KEY
  if (!secretKey) {
    throw new Error('STRIPE_SECRET_KEY não configurado no servidor.')
  }

  cachedClient = new Stripe(secretKey, {
    apiVersion: '2026-11-18.endive',
  })
  return cachedClient
}
