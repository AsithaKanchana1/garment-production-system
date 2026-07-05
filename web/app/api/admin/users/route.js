import { NextResponse } from 'next/server'
import { requireAdminRequest } from '../../../../lib/adminAuth'

function parseDepartmentId(value) {
  if (value === null || value === undefined || value === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function parseLineNo(value) {
  if (value === null || value === undefined || value === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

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

  const email = String(body.email ?? '').trim()
  const password = String(body.password ?? '').trim()
  const fullName = String(body.full_name ?? '').trim()
  const role = String(body.role ?? 'recorder').trim()
  const departmentId = parseDepartmentId(body.department_id)
  const lineNo = parseLineNo(body.line_no)

  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 })
  }

  if (!['admin', 'management', 'recorder'].includes(role)) {
    return NextResponse.json({ error: 'Invalid role.' }, { status: 400 })
  }

  if (role === 'recorder' && (departmentId === null || lineNo === null)) {
    return NextResponse.json({ error: 'Recorders need a department and line number.' }, { status: 400 })
  }

  const { data: createdUser, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName || null,
      role,
      department_id: departmentId,
      line_no: lineNo,
    },
  })

  if (createError) {
    return NextResponse.json({ error: createError.message }, { status: 400 })
  }

  const user = createdUser?.user

  if (!user) {
    return NextResponse.json({ error: 'User creation failed.' }, { status: 500 })
  }

  const { error: profileError } = await adminClient.from('profiles').upsert({
    id: user.id,
    email,
    full_name: fullName || null,
    role,
    department_id: departmentId,
    line_no: lineNo,
    is_active: true,
  })

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 500 })
  }

  return NextResponse.json({
    user: {
      id: user.id,
      email,
      full_name: fullName || null,
      role,
      department_id: departmentId,
      line_no: lineNo,
    },
  })
}
