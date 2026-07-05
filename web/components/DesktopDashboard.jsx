"use client"

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { METRIC_FIELDS, METRIC_LABELS } from '../lib/factory'

function startOfTodayIso() {
  const value = new Date()
  value.setHours(0, 0, 0, 0)
  return value.toISOString()
}

function createEmptyMetrics() {
  return METRIC_FIELDS.reduce((accumulator, field) => {
    accumulator[field] = 0
    return accumulator
  }, {})
}

export default function DesktopDashboard({ profile, initialLogs = [] }) {
  const [logs, setLogs] = useState(initialLogs)
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(false)
  const [loadingDepartments, setLoadingDepartments] = useState(false)
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState(createEmptyMetrics())
  const [notice, setNotice] = useState('')
  const [creatingUser, setCreatingUser] = useState(false)
  const [creatingDepartment, setCreatingDepartment] = useState(false)
  const [newDepartmentName, setNewDepartmentName] = useState('')
  const [newUser, setNewUser] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'recorder',
    department_id: '',
    line_no: '',
  })

  async function getAuthHeaders() {
    const { data } = await supabase.auth.getSession()
    const accessToken = data?.session?.access_token

    if (!accessToken) {
      return null
    }

    return {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    }
  }

  async function loadLogs() {
    setLoading(true)
    setError('')

    const { data, error: queryError } = await supabase
      .from('production_logs')
      .select('id, user_id, department_id, line_no, style_id, po_number, time_slot, qty_cut, qty_line_in, qty_line_out, qty_qc_passed, qty_hanger_out, qty_iron, qty_warehouse_in, departments(name), styles(code, target_quantity), profiles(full_name)')
      .gte('created_at', startOfTodayIso())
      .order('time_slot', { ascending: true })

    if (queryError) {
      setError(queryError.message)
      setLogs([])
      setLoading(false)
      return
    }

    setLogs(data ?? [])
    setLoading(false)
  }

  async function loadDepartments() {
    setLoadingDepartments(true)

    const { data, error: queryError } = await supabase.from('departments').select('id, name').eq('is_active', true).order('name')

    if (queryError) {
      setError(queryError.message)
      setDepartments([])
      setLoadingDepartments(false)
      return
    }

    setDepartments(data ?? [])
    setLoadingDepartments(false)
  }

  useEffect(() => {
    if (!initialLogs.length) {
      loadLogs()
    }
    loadDepartments()
  }, [initialLogs.length])

  const groupedRows = useMemo(() => {
    const grouped = new Map()

    for (const log of logs) {
      const departmentName = log.departments?.name ?? 'Department'
      const styleCode = log.styles?.code ?? 'Unassigned'
      const key = `${departmentName}::${log.line_no}::${styleCode}`

      if (!grouped.has(key)) {
        grouped.set(key, {
          departmentName,
          lineNo: log.line_no,
          styleCode,
          targetQuantity: log.styles?.target_quantity ?? 0,
          rows: [],
          totals: createEmptyMetrics(),
        })
      }

      const entry = grouped.get(key)
      entry.rows.push(log)

      for (const field of METRIC_FIELDS) {
        entry.totals[field] += Number(log[field] ?? 0)
      }
    }

    return Array.from(grouped.values())
  }, [logs])

  const totalActual = useMemo(() => logs.reduce((sum, log) => sum + Number(log.qty_line_out ?? 0), 0), [logs])
  const recorderNeedsAssignment = newUser.role === 'recorder'

  function beginEdit(log) {
    setEditingId(log.id)
    const nextDraft = {}
    for (const field of METRIC_FIELDS) {
      nextDraft[field] = Number(log[field] ?? 0)
    }
    setDraft(nextDraft)
    setNotice('')
  }

  async function saveEdit(logId) {
    const { error: updateError } = await supabase.from('production_logs').update(draft).eq('id', logId)

    if (updateError) {
      setNotice(updateError.message)
      return
    }

    setNotice('Entry updated successfully.')
    setEditingId(null)
    await loadLogs()
  }

  async function createDepartment(event) {
    event.preventDefault()
    setCreatingDepartment(true)
    setNotice('')
    setError('')

    const headers = await getAuthHeaders()

    if (!headers) {
      setError('Please sign in again.')
      setCreatingDepartment(false)
      return
    }

    const response = await fetch('/api/admin/departments', {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: newDepartmentName }),
    })

    const payload = await response.json().catch(() => ({}))

    if (!response.ok) {
      setError(payload.error || 'Unable to create department.')
      setCreatingDepartment(false)
      return
    }

    setNotice(`Created ${payload.department?.name ?? 'department'} successfully.`)
    setNewDepartmentName('')
    await loadDepartments()
    setCreatingDepartment(false)
  }

  async function createUser(event) {
    event.preventDefault()
    setCreatingUser(true)
    setNotice('')
    setError('')

    if (recorderNeedsAssignment && (!newUser.department_id || !newUser.line_no)) {
      setError('Recorders need a department and line number.')
      setCreatingUser(false)
      return
    }

    const headers = await getAuthHeaders()

    if (!headers) {
      setError('Please sign in again.')
      setCreatingUser(false)
      return
    }

    const response = await fetch('/api/admin/users', {
      method: 'POST',
      headers,
      body: JSON.stringify(newUser),
    })

    const payload = await response.json().catch(() => ({}))

    if (!response.ok) {
      setError(payload.error || 'Unable to create user.')
      setCreatingUser(false)
      return
    }

    setNotice(`Created ${payload.user?.email ?? 'new user'} successfully.`)
    setNewUser({
      full_name: '',
      email: '',
      password: '',
      role: 'recorder',
      department_id: departments[0]?.id ? String(departments[0].id) : '',
      line_no: '',
    })
    setCreatingUser(false)
  }

  return (
    <section className="rounded-3xl border border-white/10 bg-white/5 p-4 shadow-2xl shadow-cyan-950/20 backdrop-blur md:p-6">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">Desktop management</p>
          <h2 className="mt-1 text-2xl font-semibold text-white">Today&apos;s production overview</h2>
          <p className="text-sm text-slate-300">Signed in as {profile.full_name || profile.email}. Real-time management and override tools are enabled.</p>
        </div>
        <button onClick={loadLogs} className="rounded-2xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 text-sm font-medium text-cyan-100 transition hover:bg-cyan-400/20">Refresh</button>
      </div>

      {error ? <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</div> : null}
      {notice ? <div className="mt-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">{notice}</div> : null}

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4"><p className="text-sm text-slate-400">Logs Today</p><p className="mt-2 text-3xl font-semibold text-white">{logs.length}</p></div>
        <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4"><p className="text-sm text-slate-400">Line Out Total</p><p className="mt-2 text-3xl font-semibold text-white">{totalActual}</p></div>
        <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4"><p className="text-sm text-slate-400">Role</p><p className="mt-2 text-3xl font-semibold text-white capitalize">{profile.role}</p></div>
      </div>

      {profile.role === 'admin' ? (
        <form onSubmit={createDepartment} className="mt-5 rounded-3xl border border-white/10 bg-white/5 p-4 md:p-5">
          <div className="flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">Admin tools</p>
              <h3 className="mt-1 text-xl font-semibold text-white">Create department</h3>
              <p className="text-sm text-slate-300">Departments separate cutting, ironing, sewing, and other teams.</p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-end">
            <label className="space-y-2 text-sm text-slate-200 md:flex-1">
              <span>Department name</span>
              <input
                className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                value={newDepartmentName}
                onChange={(event) => setNewDepartmentName(event.target.value)}
                placeholder="Cutting Department"
              />
            </label>

            <button
              type="submit"
              disabled={creatingDepartment}
              className="rounded-2xl bg-cyan-400 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creatingDepartment ? 'Creating department...' : 'Create department'}
            </button>
          </div>
        </form>
      ) : null}

      {profile.role === 'admin' ? (
        <form onSubmit={createUser} className="mt-5 rounded-3xl border border-cyan-400/20 bg-cyan-400/5 p-4 md:p-5">
          <div className="flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">Admin tools</p>
              <h3 className="mt-1 text-xl font-semibold text-white">Create new user</h3>
              <p className="text-sm text-slate-300">This creates the Supabase auth account and the matching profile row.</p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <label className="space-y-2 text-sm text-slate-200">
              <span>Full name</span>
              <input
                className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                value={newUser.full_name}
                onChange={(event) => setNewUser((current) => ({ ...current, full_name: event.target.value }))}
                placeholder="Team Leader Name"
              />
            </label>

            <label className="space-y-2 text-sm text-slate-200">
              <span>Email</span>
              <input
                className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                value={newUser.email}
                onChange={(event) => setNewUser((current) => ({ ...current, email: event.target.value }))}
                placeholder="user@example.com"
                type="email"
              />
            </label>

            <label className="space-y-2 text-sm text-slate-200">
              <span>Temp password</span>
              <input
                className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                value={newUser.password}
                onChange={(event) => setNewUser((current) => ({ ...current, password: event.target.value }))}
                placeholder="Temporary password"
                type="password"
              />
            </label>

            <label className="space-y-2 text-sm text-slate-200">
              <span>Role</span>
              <select
                className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                value={newUser.role}
                onChange={(event) => setNewUser((current) => ({ ...current, role: event.target.value }))}
              >
                <option value="admin">Admin</option>
                <option value="management">Management</option>
                <option value="recorder">Recorder</option>
              </select>
            </label>
          </div>

          <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-end">
            <label className="space-y-2 text-sm text-slate-200 md:flex-1">
              <span>Department</span>
              <select
                className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                value={newUser.department_id}
                onChange={(event) => setNewUser((current) => ({ ...current, department_id: event.target.value }))}
              >
                <option value="">Select department</option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2 text-sm text-slate-200 md:w-48">
              <span>Line No</span>
              <input
                className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                value={newUser.line_no}
                onChange={(event) => setNewUser((current) => ({ ...current, line_no: event.target.value }))}
                placeholder="1"
                type="number"
                min="1"
              />
            </label>

            <button
              type="submit"
              disabled={creatingUser}
              className="rounded-2xl bg-cyan-400 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creatingUser ? 'Creating user...' : 'Create user'}
            </button>
          </div>
        </form>
      ) : null}

      <div className="mt-5 space-y-4">
        {loading ? <div className="rounded-2xl border border-white/10 bg-slate-950/40 p-6 text-sm text-slate-300">Loading todays logs...</div> : null}
        {loadingDepartments ? <div className="rounded-2xl border border-white/10 bg-slate-950/40 p-6 text-sm text-slate-300">Loading departments...</div> : null}

        {groupedRows.map((group) => {
          const progress = group.targetQuantity > 0 ? Math.min(100, Math.round((group.totals.qty_line_out / group.targetQuantity) * 100)) : 0

          return (
            <div key={`${group.departmentName}-${group.lineNo}-${group.styleCode}`} className="rounded-2xl border border-white/10 bg-slate-950/40 p-4">
              <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-white">{group.departmentName}</h3>
                  <p className="text-sm text-slate-300">Line No {group.lineNo} • Style {group.styleCode} • Target {group.targetQuantity}</p>
                </div>
                <div className="w-full max-w-xs rounded-full bg-white/5 p-1"><div className="h-3 rounded-full bg-cyan-400" style={{ width: `${progress}%` }} /></div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full divide-y divide-white/10 text-sm">
                  <thead className="text-left text-slate-300">
                    <tr>
                      <th className="py-2 pr-4">Time</th>
                      {METRIC_FIELDS.map((field) => <th key={field} className="py-2 px-3">{METRIC_LABELS[field]}</th>)}
                      <th className="py-2 pl-4">Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-100">
                    {group.rows.map((log) => {
                      const isEditing = editingId === log.id
                      return (
                        <tr key={log.id}>
                          <td className="whitespace-nowrap py-3 pr-4 text-slate-300">{new Date(log.time_slot).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</td>
                          {METRIC_FIELDS.map((field) => (
                            <td key={field} className="py-3 px-3 text-center">
                              {isEditing ? (
                                <input
                                  type="number"
                                  min="0"
                                  className="w-20 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 text-center text-white outline-none"
                                  value={draft[field]}
                                  onChange={(event) => setDraft((current) => ({ ...current, [field]: Number(event.target.value) }))}
                                />
                              ) : (
                                log[field]
                              )}
                            </td>
                          ))}
                          <td className="py-3 pl-4">
                            {isEditing ? (
                              <div className="flex gap-2">
                                <button className="rounded-xl bg-cyan-400 px-3 py-2 font-medium text-slate-950" onClick={() => saveEdit(log.id)}>Save</button>
                                <button className="rounded-xl border border-white/10 px-3 py-2 text-slate-200" onClick={() => setEditingId(null)}>Cancel</button>
                              </div>
                            ) : (
                              <button className="rounded-xl border border-white/10 px-3 py-2 text-slate-200 transition hover:border-cyan-400/40 hover:text-white" onClick={() => beginEdit(log)}>Edit</button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}