import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { createSupabaseAdminClient } from './supabaseAdmin'

export async function requireAdminRequest(request: NextRequest) {
  const adminClient = createSupabaseAdminClient()

  if (!adminClient) {
    return { error: NextResponse.json({ error: 'Supabase service role key is not configured.' }, { status: 500 }) }
  }

  const authorizationHeader = request.headers.get('authorization') ?? ''
  const token = authorizationHeader.startsWith('Bearer ') ? authorizationHeader.slice(7) : ''

  if (!token) {
    return { error: NextResponse.json({ error: 'Unauthorized.' }, { status: 401 }) }
  }

  const { data: userData, error: userError } = await adminClient.auth.getUser(token)

  if (userError || !userData?.user) {
    return { error: NextResponse.json({ error: 'Unauthorized.' }, { status: 401 }) }
  }

  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('role, is_active')
    .eq('id', userData.user.id)
    .single()

  if (profileError || !profile || profile.is_active !== true) {
    return { error: NextResponse.json({ error: 'Forbidden.' }, { status: 403 }) }
  }

  if (profile.role !== 'admin') {
    return { error: NextResponse.json({ error: 'Forbidden.' }, { status: 403 }) }
  }

  return { adminClient, user: userData.user }
}
