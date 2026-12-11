import assert from 'node:assert/strict'
import test from 'node:test'
import {
  currentCycleDueDate,
  daysUntil,
  dueDateForCycle,
  isOverdue,
  lastDayOfMonth,
  nextCycleDueDate,
  todayIsoInBrt,
} from './billingDateMath'

test('clamps the due date to the last day of short months', () => {
  assert.equal(dueDateForCycle(2026, 0), '2026-01-30') // January has 31 days
  assert.equal(dueDateForCycle(2026, 1), '2026-02-28') // 2026 is not a leap year
  assert.equal(dueDateForCycle(2028, 1), '2028-02-29') // 2028 is a leap year
  assert.equal(dueDateForCycle(2026, 3), '2026-04-30') // April has exactly 30 days
})

test('advances from January 30 to February 28/29 to March 30', () => {
  assert.equal(nextCycleDueDate('2026-01-30'), '2026-02-28')
  assert.equal(nextCycleDueDate('2026-02-28'), '2026-03-30')
  assert.equal(nextCycleDueDate('2028-01-30'), '2028-02-29')
  assert.equal(nextCycleDueDate('2028-02-29'), '2028-03-30')
})

test('rolls over the year boundary', () => {
  assert.equal(nextCycleDueDate('2026-12-30'), '2027-01-30')
})

test('computes lastDayOfMonth correctly', () => {
  assert.equal(lastDayOfMonth(2026, 1), 28)
  assert.equal(lastDayOfMonth(2028, 1), 29)
  assert.equal(lastDayOfMonth(2026, 0), 31)
})

test('daysUntil and isOverdue agree at the exact boundaries', () => {
  assert.equal(daysUntil('2026-12-30', '2026-12-25'), 5)
  assert.equal(daysUntil('2026-12-30', '2026-12-29'), 1)
  assert.equal(daysUntil('2026-12-30', '2026-12-30'), 0)
  assert.equal(daysUntil('2026-12-30', '2026-12-31'), -1)

  assert.equal(isOverdue('2026-12-30', '2026-12-30'), false)
  assert.equal(isOverdue('2026-12-30', '2026-12-31'), true)
})

test('todayIsoInBrt shifts the UTC clock back 3 hours before reading the calendar day', () => {
  // 2026-12-05T02:30:00Z is still 2026-12-04 in BRT (UTC-3)
  assert.equal(todayIsoInBrt(new Date('2026-12-05T02:30:00Z')), '2026-12-04')
  // 2026-12-05T04:00:00Z has already rolled into 2026-12-05 in BRT
  assert.equal(todayIsoInBrt(new Date('2026-12-05T04:00:00Z')), '2026-12-05')
})

test('currentCycleDueDate seeds this month when the due day has not passed yet', () => {
  assert.equal(currentCycleDueDate(new Date('2026-12-10T12:00:00Z')), '2026-12-30')
})

test('currentCycleDueDate seeds next month once the due day has passed', () => {
  assert.equal(currentCycleDueDate(new Date('2026-12-31T12:00:00Z')), '2027-01-30')
  // February 2026 (not a leap year): due date clamps to the 28th, so day 28 is still "due today"
  // and only day 29+ should roll over to March.
  assert.equal(currentCycleDueDate(new Date('2026-02-28T12:00:00Z')), '2026-02-28')
  assert.equal(currentCycleDueDate(new Date('2026-03-01T12:00:00Z')), '2026-03-30')
})
