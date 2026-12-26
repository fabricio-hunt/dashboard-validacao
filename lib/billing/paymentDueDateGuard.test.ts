import assert from 'node:assert/strict'
import test from 'node:test'
import { paymentMatchesCurrentDueDate } from './paymentDueDateGuard'

test('accepts a payment whose Checkout dueDate matches the current cycle', () => {
  assert.equal(paymentMatchesCurrentDueDate('2027-01-18', '2027-01-18'), true)
})

test('rejects a late payment from the cancelled 30 Dec 2026 cycle', () => {
  assert.equal(paymentMatchesCurrentDueDate('2027-01-18', '2026-12-30'), false)
})

test('rejects a payment with missing Checkout metadata', () => {
  assert.equal(paymentMatchesCurrentDueDate('2027-01-18', null), false)
  assert.equal(paymentMatchesCurrentDueDate('2027-01-18', undefined), false)
  assert.equal(paymentMatchesCurrentDueDate('2027-01-18', ''), false)
})
