/**
 * One-shot due-date migration for the monthly maintenance charge.
 *
 * Default is dry-run. Production writes require both --apply and
 * --confirm-production=I_AUTHORIZE_PRODUCTION_BILLING_MIGRATION.
 *
 * Usage:
 *   node --import tsx --env-file=.env.local scripts/migrate-billing-due-date.ts
 *   node --import tsx --env-file=.env.local scripts/migrate-billing-due-date.ts --env=development --apply
 */
import fs from 'node:fs'
import path from 'node:path'
import Stripe from 'stripe'

const FROM_DUE_DATE = '2026-12-30'
const TO_DUE_DATE = '2027-01-18'
const PRODUCTION_CONFIRMATION = 'I_AUTHORIZE_PRODUCTION_BILLING_MIGRATION'

type TargetEnv = 'development' | 'preview' | 'production'

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`
  const match = process.argv.find((arg) => arg.startsWith(prefix))
  return match ? match.slice(prefix.length) : undefined
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`)
}

function parseEnv(): TargetEnv {
  const value = argValue('env') ?? 'development'
  if (value === 'development' || value === 'preview' || value === 'production') return value
  throw new Error(`--env inválido: ${value}`)
}

function redactRecord(record: Record<string, unknown> | null) {
  if (!record) return null
  return {
    status: record.status ?? null,
    dueDate: record.dueDate ?? null,
    paidThroughDueDate: record.paidThroughDueDate ?? null,
    hasStripeCustomerId: Boolean(record.stripeCustomerId),
    lastPaymentAt: record.lastPaymentAt ?? null,
    lastCheckoutSessionId: record.lastCheckoutSessionId ?? null,
    processedEventCount: Array.isArray(record.processedEventIds) ? record.processedEventIds.length : 0,
    updatedAt: record.updatedAt ?? null,
  }
}

async function inspectCheckout(sessionId: string | null) {
  if (!sessionId) return null
  const secretKey = process.env.STRIPE_SECRET_KEY
  if (!secretKey) {
    return { id: sessionId, inspected: false, reason: 'STRIPE_SECRET_KEY ausente' }
  }
  const stripe = new Stripe(secretKey, { apiVersion: '2026-11-18.endive' })
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId)
    return {
      id: session.id,
      inspected: true,
      livemode: session.livemode,
      status: session.status,
      payment_status: session.payment_status,
      amount_total: session.amount_total,
      currency: session.currency,
      metadataDueDate: session.metadata?.dueDate ?? null,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'falha ao ler a sessão'
    return { id: sessionId, inspected: false, reason: message }
  }
}

async function expireCheckoutIfOpen(sessionId: string | null, apply: boolean) {
  const inspection = await inspectCheckout(sessionId)
  if (!inspection || !sessionId) return { inspection, expired: false }
  if (!apply) return { inspection, expired: false }
  if (!inspection.inspected || inspection.status !== 'open') {
    return { inspection, expired: false }
  }
  const secretKey = process.env.STRIPE_SECRET_KEY
  if (!secretKey) throw new Error('STRIPE_SECRET_KEY ausente para expirar o Checkout.')
  const stripe = new Stripe(secretKey, { apiVersion: '2026-11-18.endive' })
  const expired = await stripe.checkout.sessions.expire(sessionId)
  return {
    inspection: { ...inspection, status: expired.status, payment_status: expired.payment_status },
    expired: true,
  }
}

async function main() {
  const targetEnv = parseEnv()
  const apply = hasFlag('apply')
  const dryRun = !apply
  const confirmation = argValue('confirm-production')

  if (targetEnv === 'production' && apply && confirmation !== PRODUCTION_CONFIRMATION) {
    throw new Error(
      'Escrita em produção bloqueada. Passe --confirm-production=I_AUTHORIZE_PRODUCTION_BILLING_MIGRATION junto com --apply.'
    )
  }

  process.env.VERCEL_ENV = targetEnv

  const { getBillingRecord, getBillingRecordKey, migrateDueDate } = await import('../lib/billing/billingStore')

  const key = getBillingRecordKey()
  const expectedKey = targetEnv === 'production' ? 'billing:maintenance' : `billing:maintenance:${targetEnv}`
  if (key !== expectedKey) {
    throw new Error(`Chave Redis inesperada: ${key} (esperado ${expectedKey}). Abortando.`)
  }

  const before = await getBillingRecord()
  const sourceDueDate = targetEnv === 'production' ? FROM_DUE_DATE : (before?.dueDate ?? FROM_DUE_DATE)
  const checkout = await inspectCheckout(before?.lastCheckoutSessionId ?? null)

  const simulation = {
    at: new Date().toISOString(),
    dryRun,
    targetEnv,
    redisKey: key,
    from: sourceDueDate,
    to: TO_DUE_DATE,
    amountCentsUnchanged: 9500,
    before: redactRecord(before as unknown as Record<string, unknown> | null),
    checkout,
  }

  console.log(JSON.stringify(simulation, null, 2))

  if (!before) {
    throw new Error(`Nenhum registro em ${key}.`)
  }
  if (before.dueDate === TO_DUE_DATE) {
    console.log(JSON.stringify({ result: 'already_migrated', dueDate: before.dueDate }))
    return
  }
  if (targetEnv === 'production' && before.dueDate !== FROM_DUE_DATE) {
    throw new Error(`Estado inesperado: dueDate=${before.dueDate}. Migração automática recusada.`)
  }
  if (targetEnv === 'production' && (before.lastPaymentAt || before.paidThroughDueDate)) {
    throw new Error('Há indício de pagamento no ciclo atual. Migração automática recusada.')
  }

  if (dryRun) {
    console.log(
      JSON.stringify({
        result: 'dry_run',
        wouldSetDueDate: TO_DUE_DATE,
        wouldKeepAmountCents: 9500,
        wouldExpireCheckoutIfOpen: Boolean(before.lastCheckoutSessionId),
      })
    )
    return
  }

  const expireResult = await expireCheckoutIfOpen(before.lastCheckoutSessionId, true)
  const migration = await migrateDueDate({
    from: sourceDueDate,
    to: TO_DUE_DATE,
    reason: `calendar change to day 18 (${targetEnv})`,
  })
  const after = await getBillingRecord()

  const log = {
    ...simulation,
    dryRun: false,
    expireResult,
    migrationResult: migration.result,
    after: redactRecord(after as unknown as Record<string, unknown> | null),
  }

  const logDir = path.join('scripts', 'logs')
  fs.mkdirSync(logDir, { recursive: true })
  const logPath = path.join(logDir, `billing-due-date-migration-${targetEnv}-${Date.now()}.json`)
  fs.writeFileSync(logPath, JSON.stringify(log, null, 2))
  console.log(JSON.stringify({ result: migration.result, logPath, after: log.after }, null, 2))

  if (migration.result !== 'applied' && migration.result !== 'already_migrated') {
    process.exitCode = 1
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
