import { NextRequest, NextResponse } from 'next/server'
import { ADMIN_BYPASS_COOKIE } from '@/lib/billing/adminBypass'

export const dynamic = 'force-dynamic'

const BYPASS_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 180 // 180 dias

/**
 * Not linked from any UI. Visiting with the correct ?token= sets a long-lived cookie that lets
 * the owner skip the billing gate for support/testing. A wrong or missing token 404s — not
 * 401 — so this route's existence isn't distinguishable from "page not found" to anyone probing it.
 */
export async function GET(req: NextRequest) {
  const expected = process.env.BILLING_ADMIN_BYPASS_TOKEN
  const provided = req.nextUrl.searchParams.get('token')

  if (!expected || !provided || provided !== expected) {
    return NextResponse.json({ message: 'Not found' }, { status: 404 })
  }

  const response = NextResponse.redirect(new URL('/', req.url))
  response.cookies.set(ADMIN_BYPASS_COOKIE, expected, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: BYPASS_COOKIE_MAX_AGE_SECONDS,
    path: '/',
  })
  return response
}
