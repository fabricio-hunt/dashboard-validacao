/**
 * Lets the project owner reach the dashboard even when billing is overdue, without touching
 * the gate's code. Same shared-secret pattern already used for INVENTORY_ADJUST_TOKEN /
 * SALES_GOALS_EDIT_TOKEN, just carried in a cookie instead of a request header since this
 * gates page renders, not a single API call.
 */
export const ADMIN_BYPASS_COOKIE = 'medstock_admin_bypass'

export function isAdminBypassActive(cookieValue: string | undefined): boolean {
  const expected = process.env.BILLING_ADMIN_BYPASS_TOKEN
  if (!expected || !cookieValue) return false
  return cookieValue === expected
}
