import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getThemeBySlug } from '@/lib/themes/data'
import { themeSaveSchema } from '@/lib/validations/api'

async function parseDeviceId(req: Request): Promise<string | null> {
  const parsed = themeSaveSchema.safeParse(await req.json().catch(() => null))
  return parsed.success ? parsed.data.deviceId : null
}

/** POST saves a theme, DELETE unsaves it — both for the browser's own device id (see lib/themes/device.ts).
 *  No login: this is the public design-inspiration gallery, so a "save" is anonymous and per-browser. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!getThemeBySlug((await params).slug)) return NextResponse.json({ error: 'Unknown theme' }, { status: 404 })
  const deviceId = await parseDeviceId(req)
  if (!deviceId) return NextResponse.json({ error: 'Invalid device id' }, { status: 400 })

  const admin = createAdminClient()
  const { error } = await admin
    .from('theme_saves')
    .upsert(
      { theme_slug: (await params).slug, device_id: deviceId },
      { onConflict: 'theme_slug,device_id', ignoreDuplicates: true },
    )
  if (error) return NextResponse.json({ error: 'Could not save' }, { status: 500 })

  const { data: count } = await admin.rpc('theme_save_count', { p_slug: (await params).slug })
  return NextResponse.json({ saved: true, count: Number(count ?? 0) })
}

export async function DELETE(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!getThemeBySlug((await params).slug)) return NextResponse.json({ error: 'Unknown theme' }, { status: 404 })
  const deviceId = await parseDeviceId(req)
  if (!deviceId) return NextResponse.json({ error: 'Invalid device id' }, { status: 400 })

  const admin = createAdminClient()
  const { error } = await admin
    .from('theme_saves')
    .delete()
    .eq('theme_slug', (await params).slug)
    .eq('device_id', deviceId)
  if (error) return NextResponse.json({ error: 'Could not unsave' }, { status: 500 })

  const { data: count } = await admin.rpc('theme_save_count', { p_slug: (await params).slug })
  return NextResponse.json({ saved: false, count: Number(count ?? 0) })
}
