import assert from 'node:assert/strict'
import test from 'node:test'
import { deriveBillingView } from './billingStatus'
import type { BillingRecord } from './billingStore'

function record(overrides: Partial<BillingRecord> = {}): BillingRecord {
  return {
    status: 'pending',
    dueDate: '2027-01-18',
    paidThroughDueDate: null,
    stripeCustomerId: null,
    lastPaymentAt: null,
    lastCheckoutSessionId: null,
    processedEventIds: [],
    updatedAt: '2026-12-26T00:00:00.000Z',
    ...overrides,
  }
}

test('no record (cold start) never blocks', () => {
  const view = deriveBillingView(null, '2027-01-18')
  assert.equal(view.mode, 'ok')
})

test('on 26 Dec 2026 with due date 18 Jan 2027 the dashboard stays ok', () => {
  const view = deriveBillingView(record({ dueDate: '2027-01-18' }), '2026-12-26')
  assert.equal(view.mode, 'ok')
  assert.equal(view.daysUntilDue, 23)
})

test('more than 5 days before due date is ok', () => {
  const view = deriveBillingView(record({ dueDate: '2027-01-18' }), '2027-01-08')
  assert.equal(view.mode, 'ok')
  assert.equal(view.daysUntilDue, 10)
})

test('exactly 5 days before due date starts the warning', () => {
  const view = deriveBillingView(record({ dueDate: '2027-01-18' }), '2027-01-13')
  assert.equal(view.mode, 'warning')
  assert.equal(view.daysUntilDue, 5)
})

test('1 day before due date is still a warning, not blocked', () => {
  const view = deriveBillingView(record({ dueDate: '2027-01-18' }), '2027-01-17')
  assert.equal(view.mode, 'warning')
  assert.equal(view.daysUntilDue, 1)
})

test('on the due date itself is still a warning, not blocked yet', () => {
  const view = deriveBillingView(record({ dueDate: '2027-01-18' }), '2027-01-18')
  assert.equal(view.mode, 'warning')
  assert.equal(view.daysUntilDue, 0)
})

test('one day past the due date blocks access', () => {
  const view = deriveBillingView(record({ dueDate: '2027-01-18' }), '2027-01-19')
  assert.equal(view.mode, 'blocked')
  assert.equal(view.daysUntilDue, -1)
})
