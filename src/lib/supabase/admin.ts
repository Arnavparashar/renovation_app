// Build-time guard: importing this module from a Client Component ('use client') fails the build,
// so the service-role key can never be bundled for the browser.
import 'server-only'
import { createClient } from '@supabase/supabase-js'

// Service-role client — NEVER expose to browser
// Only used in server-side API routes / server actions
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}
