import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

// Never cache: an uptime monitor must see the current state. `fetchCache` matters too: this route reads
// no cookies, so without it Next's patched fetch would replay the first successful database answer forever
// (seen in testing: "ok" while the database was down).
export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'

const DB_TIMEOUT_MS = 3000

/**
 * GET /api/health — uptime signal for a monitor (pre-launch audit row 40).
 * 200 `{ status: 'ok' }` when the app is up and the database answers a trivial query;
 * 503 `{ status: 'degraded' }` otherwise. Public, so it returns no detail about why.
 */
export async function GET() {
  try {
    const query = createAdminClient().from('services').select('id').limit(1)
    const result = await Promise.race([
      query.then(({ error }) => !error),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), DB_TIMEOUT_MS)),
    ])
    if (!result) throw new Error('database not reachable')
    return NextResponse.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ status: 'degraded' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
