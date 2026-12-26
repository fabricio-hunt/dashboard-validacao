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

test('due date is the 18th in every month, including short Februaries', () => {
  assert.equal(dueDateForCycle(2027, 0), '2027-01-18')
  assert.equal(dueDateForCycle(2027, 1), '2027-02-18')
  assert.equal(dueDateForCycle(2028, 1), '2028-02-18')
  assert.equal(dueDateForCycle(2027, 3), '2027-04-18')
})

test('advances from the 18th to the 18th of the following month', () => {
  assert.equal(nextCycleDueDate('2027-01-18'), '2027-02-18')
  assert.equal(nextCycleDueDate('2027-02-18'), '2027-03-18')
  assert.equal(nextCycleDueDate('2028-01-18'), '2028-02-18')
  assert.equal(nextCycleDueDate('2028-02-18'), '2028-03-18')
})

test('rolls over the year boundary', () => {
  assert.equal(nextCycleDueDate('2026-12-18'), '2027-01-18')
})

test('computes lastDayOfMonth correctly', () => {
  assert.equal(lastDayOfMonth(2026, 1), 28)
  assert.equal(lastDayOfMonth(2028, 1), 29)
  assert.equal(lastDayOfMonth(2026, 0), 31)
})

test('daysUntil and isOverdue agree at the exact boundaries', () => {
  assert.equal(daysUntil('2027-01-18', '2027-01-13'), 5)
  assert.equal(daysUntil('2027-01-18', '2027-01-17'), 1)
  assert.equal(daysUntil('2027-01-18', '2027-01-18'), 0)
  assert.equal(daysUntil('2027-01-18', '2027-01-19'), -1)

  assert.equal(isOverdue('2027-01-18', '2027-01-18'), false)
  assert.equal(isOverdue('2027-01-18', '2027-01-19'), true)
})

test('todayIsoInBrt shifts the UTC clock back 3 hours before reading the calendar day', () => {
  // 2026-12-05T02:30:00Z is still 2026-12-04 in BRT (UTC-3)
  assert.equal(todayIsoInBrt(new Date('2026-12-05T02:30:00Z')), '2026-12-04')
  // 2026-12-05T04:00:00Z has already rolled into 2026-12-05 in BRT
  assert.equal(todayIsoInBrt(new Date('2026-12-05T04:00:00Z')), '2026-12-05')
})

test('currentCycleDueDate seeds this month when the due day has not passed yet', () => {
  assert.equal(currentCycleDueDate(new Date('2026-12-10T12:00:00Z')), '2026-12-18')
})

test('currentCycleDueDate seeds next month once the due day has passed', () => {
  assert.equal(currentCycleDueDate(new Date('2026-12-26T12:00:00Z')), '2027-01-18')
  assert.equal(currentCycleDueDate(new Date('2027-01-18T12:00:00Z')), '2027-01-18')
  assert.equal(currentCycleDueDate(new Date('2027-01-19T12:00:00Z')), '2027-02-18')
})
