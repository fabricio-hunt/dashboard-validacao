/**
 * Billing state for the monthly maintenance charge, stored in Upstash Redis (connected to this
 * Vercel project via the Redis Marketplace integration). Unlike lib/data/*.json, this state is
 * written by a webhook multiple times a month and read on every dashboard request, so the
 * commit-to-GitHub pattern used elsewhere (lib/integrations/githubContent.ts) is intentionally
 * not reused here — it would mean a slow redeploy per webhook delivery.
 */
import { Redis } from '@upstash/redis'
import { currentCycleDueDate, nextCycleDueDate } from '@/lib/billing/billingDateMath'

/**
 * Preview and Development share the same Vercel KV/Upstash instance as Production (one Redis
 * Marketplace integration, not one per environment), so the key is namespaced outside of
 * production to keep QAS/dev testing from reading or overwriting the real client's billing
 * record. Production keeps the original unsuffixed key — no migration needed.
 */
const ENVIRONMENT_KEY_SUFFIX = (process.env.VERCEL_ENV ?? 'development') !== 'production' ? `:${process.env.VERCEL_ENV ?? 'development'}` : ''
const BILLING_RECORD_KEY = `billing:maintenance${ENVIRONMENT_KEY_SUFFIX}`
const MAX_PROCESSED_EVENT_IDS = 50

export interface BillingRecord {
  status: 'pending' | 'paid' | 'overdue'
  dueDate: string
  paidThroughDueDate: string | null
  stripeCustomerId: string | null
  lastPaymentAt: string | null
  lastCheckoutSessionId: string | null
  processedEventIds: string[]
  updatedAt: string
}

let cachedClient: Redis | null = null

function getRedis(): Redis {
  if (cachedClient) return cachedClient

  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
  if (!url || !token) {
    throw new Error(
      'Credenciais do Upstash Redis não configuradas (UPSTASH_REDIS_REST_URL/TOKEN ou KV_REST_API_URL/TOKEN).'
    )
  }

  cachedClient = new Redis({ url, token })
  return cachedClient
}

export async function getBillingRecord(): Promise<BillingRecord | null> {
  const redis = getRedis()
  const record = await redis.get<BillingRecord>(BILLING_RECORD_KEY)
  return record ?? null
}

async function saveBillingRecord(record: BillingRecord): Promise<void> {
  const redis = getRedis()
  await redis.set(BILLING_RECORD_KEY, { ...record, updatedAt: new Date().toISOString() })
}

/** Seeds a fresh record on first use, so a cold start (no record yet) is never treated as overdue. */
export async function ensureBillingRecordInitialized(): Promise<BillingRecord> {
  const existing = await getBillingRecord()
  if (existing) return existing

  const seeded: BillingRecord = {
    status: 'pending',
    dueDate: currentCycleDueDate(),
    paidThroughDueDate: null,
    stripeCustomerId: null,
    lastPaymentAt: null,
    lastCheckoutSessionId: null,
    processedEventIds: [],
    updatedAt: new Date().toISOString(),
  }
  await saveBillingRecord(seeded)
  return seeded
}

export async function recordCheckoutSessionCreated(
  sessionId: string,
  customerIdIfKnown?: string | null
): Promise<void> {
  const record = await ensureBillingRecordInitialized()
  await saveBillingRecord({
    ...record,
    lastCheckoutSessionId: sessionId,
    stripeCustomerId: customerIdIfKnown ?? record.stripeCustomerId,
  })
}

/**
 * Advances the billing cycle after a confirmed payment. Idempotent by Stripe event id: Stripe
 * retries webhook deliveries, so replaying the same event must not double-advance the due date.
 */
export async function applyPaymentConfirmed(input: {
  eventId: string
  customerId: string | null
  paidAt: string
}): Promise<'applied' | 'duplicate'> {
  const record = await ensureBillingRecordInitialized()

  if (record.processedEventIds.includes(input.eventId)) {
    return 'duplicate'
  }

  const processedEventIds = [...record.processedEventIds, input.eventId].slice(-MAX_PROCESSED_EVENT_IDS)

  await saveBillingRecord({
    ...record,
    status: 'paid',
    paidThroughDueDate: record.dueDate,
    dueDate: nextCycleDueDate(record.dueDate),
    stripeCustomerId: input.customerId ?? record.stripeCustomerId,
    lastPaymentAt: input.paidAt,
    processedEventIds,
  })

  return 'applied'
}
