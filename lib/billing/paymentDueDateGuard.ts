/**
 * A Checkout Session is bound to the billing cycle that created it via metadata.dueDate.
 * After a due-date migration, a late webhook from the cancelled cycle must not advance
 * the new cycle.
 */
export function paymentMatchesCurrentDueDate(
  recordDueDate: string,
  sessionDueDate: string | null | undefined
): boolean {
  return typeof sessionDueDate === 'string' && sessionDueDate.length > 0 && sessionDueDate === recordDueDate
}
