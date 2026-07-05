import { NextResponse } from 'next/server'
import { requireAdminRequest } from '../../../../lib/adminAuth'

export async function POST(request) {
  const authResult = await requireAdminRequest(request)

  if (authResult.error) {
    return authResult.error
  }

  const { adminClient } = authResult

  let body

  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const name = String(body.name ?? '').trim()

  if (!name) {
    return NextResponse.json({ error: 'Department name is required.' }, { status: 400 })
  }

  const { data, error } = await adminClient
    .from('departments')
    .upsert({ name, is_active: true }, { onConflict: 'name' })
    .select('id, name')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({ department: data })
}
