import { NextResponse } from "next/server";
import { requireAdminRequest } from "../../../../lib/adminAuth";

function parseDepartmentId(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseLineNo(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeAssignments(rawAssignments) {
  if (!Array.isArray(rawAssignments)) {
    return [];
  }

  const seen = new Set();
  const assignments = [];

  for (const item of rawAssignments) {
    const departmentId = parseDepartmentId(item?.department_id);
    const lineNo = parseLineNo(item?.line_no);

    if (departmentId === null || lineNo === null) {
      continue;
    }

    const key = `${departmentId}::${lineNo}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    assignments.push({ department_id: departmentId, line_no: lineNo });
  }

  return assignments;
}

export async function POST(request) {
  const authResult = await requireAdminRequest(request);

  if (authResult.error) {
    return authResult.error;
  }

  const { adminClient } = authResult;

  let body;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim();
  const password = String(body.password ?? "").trim();
  const fullName = String(body.full_name ?? "").trim();
  const role = String(body.role ?? "recorder").trim();
  const assignments = normalizeAssignments(body.assignments);

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 },
    );
  }

  if (!["admin", "management", "recorder"].includes(role)) {
    return NextResponse.json({ error: "Invalid role." }, { status: 400 });
  }

  if (role === "recorder" && assignments.length === 0) {
    return NextResponse.json(
      { error: "Recorders need at least one department + line assignment." },
      { status: 400 },
    );
  }

  const primaryAssignment = assignments[0] ?? null;

  const { data: createdUser, error: createError } =
    await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName || null,
        role,
        department_id: primaryAssignment?.department_id ?? null,
        line_no: primaryAssignment?.line_no ?? null,
      },
    });

  if (createError) {
    return NextResponse.json({ error: createError.message }, { status: 400 });
  }

  const user = createdUser?.user;

  if (!user) {
    return NextResponse.json(
      { error: "User creation failed." },
      { status: 500 },
    );
  }

  const { error: profileError } = await adminClient.from("profiles").upsert({
    id: user.id,
    email,
    full_name: fullName || null,
    role,
    department_id: primaryAssignment?.department_id ?? null,
    line_no: primaryAssignment?.line_no ?? null,
    is_active: true,
  });

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 500 });
  }

  if (role === "recorder" && assignments.length > 0) {
    const { error: assignmentError } = await adminClient
      .from("recorder_assignments")
      .insert(
        assignments.map((assignment) => ({
          profile_id: user.id,
          department_id: assignment.department_id,
          line_no: assignment.line_no,
        })),
      );

    if (assignmentError) {
      return NextResponse.json(
        { error: assignmentError.message },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({
    user: {
      id: user.id,
      email,
      full_name: fullName || null,
      role,
      assignments,
    },
  });
}
