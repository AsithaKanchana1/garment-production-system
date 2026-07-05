"use client"

import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { METRIC_FIELDS, METRIC_LABELS, TIME_SLOTS } from '../lib/factory'

function createEmptyMetrics() {
  return METRIC_FIELDS.reduce((accumulator, field) => {
    accumulator[field] = 0
    return accumulator
  }, {})
}

function buildTimestampFromSlot(slotLabel) {
  const now = new Date()
  const [time, period] = slotLabel.split(' ')
  const [hoursValue, minutesValue] = time.split(':').map(Number)
  let hours = hoursValue % 12
  if (period === 'PM') hours += 12
  if (period === 'AM' && hoursValue === 12) hours = 0
  const timestamp = new Date(now)
  timestamp.setHours(hours, minutesValue, 0, 0)
  return timestamp.toISOString()
}

export default function MobileRecorder({ profile: initialProfile }) {
  const [profile, setProfile] = useState(initialProfile ?? null)
  const [styleCode, setStyleCode] = useState('')
  const [poNumber, setPoNumber] = useState('')
  const [selectedSlot, setSelectedSlot] = useState(TIME_SLOTS[0])
  const [metrics, setMetrics] = useState(createEmptyMetrics())
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const slotRefs = useRef([])

  useEffect(() => {
    if (profile) return

    let mounted = true

    async function loadProfile() {
      const { data: sessionData } = await supabase.auth.getSession()
      const userId = sessionData?.session?.user?.id

      if (!userId) return

      const { data } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, department_id, line_no, is_active, departments(name)')
        .eq('id', userId)
        .single()

      if (mounted && data) {
        setProfile(data)
      }
    }

    loadProfile()

    return () => {
      mounted = false
    }
  }, [profile])

  useEffect(() => {
    const slotIndex = TIME_SLOTS.indexOf(selectedSlot)
    const element = slotRefs.current[slotIndex]
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }, [selectedSlot])

  const departmentId = profile?.department_id ?? null
  const lineNo = profile?.line_no ?? null
  const departmentName = profile?.departments?.name ?? 'Department'
  const canSubmit = useMemo(() => Boolean(profile?.id && departmentId !== null && lineNo !== null), [departmentId, lineNo, profile])

  function updateMetric(field, delta) {
    setMetrics((current) => ({ ...current, [field]: Math.max(0, Number(current[field] ?? 0) + delta) }))
  }

  async function handleSubmit() {
    if (!profile?.id || departmentId === null || lineNo === null) {
      setNotice('Your account is missing an assigned department/line number.')
      return
    }

    setSaving(true)
    setNotice('')

    const { data: style } = await supabase.from('styles').select('id, code').eq('code', styleCode.trim()).maybeSingle()

    if (styleCode.trim() && !style) {
      setSaving(false)
      setNotice('Style code not found. Add the style in Supabase first.')
      return
    }

    const payload = {
      user_id: profile.id,
      department_id: departmentId,
      line_no: lineNo,
      style_id: style?.id ?? null,
      po_number: poNumber.trim() || null,
      time_slot: buildTimestampFromSlot(selectedSlot),
      ...metrics,
    }

    const { error } = await supabase.from('production_logs').insert(payload)
    setSaving(false)

    if (error) {
      setNotice(error.message)
      return
    }

    setNotice('Saved. Moving to the next slot.')
    setMetrics(createEmptyMetrics())

    const currentIndex = TIME_SLOTS.indexOf(selectedSlot)
    const nextSlot = TIME_SLOTS[Math.min(currentIndex + 1, TIME_SLOTS.length - 1)]
    setSelectedSlot(nextSlot)
  }

  return (
    <section className="rounded-3xl border border-white/10 bg-white/5 p-4 shadow-2xl shadow-cyan-950/20 backdrop-blur md:p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">Mobile recorder</p>
          <h2 className="mt-1 text-2xl font-semibold text-white">Fast production entry</h2>
          <p className="text-sm text-slate-300">Thumb-friendly controls for {departmentName} / Line No {lineNo ?? '-'}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-slate-950/50 px-3 py-2 text-xs text-slate-300">{profile?.role ?? 'loading'}</div>
      </div>

      {notice ? <div className="mt-4 rounded-2xl border border-cyan-400/20 bg-cyan-400/10 px-4 py-3 text-sm text-cyan-100">{notice}</div> : null}

      <div className="mt-5">
        <p className="mb-2 text-sm font-medium text-slate-200">Time slot</p>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {TIME_SLOTS.map((slot, index) => {
            const active = slot === selectedSlot
            return (
              <button
                key={slot}
                ref={(element) => {
                  slotRefs.current[index] = element
                }}
                onClick={() => setSelectedSlot(slot)}
                className={`shrink-0 rounded-full px-4 py-3 text-sm font-semibold transition ${active ? 'bg-cyan-400 text-slate-950' : 'border border-white/10 bg-slate-950/50 text-slate-200 hover:border-cyan-400/40'}`}
              >
                {slot}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <label className="space-y-2 text-sm text-slate-200">
          <span>Style code</span>
          <input className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60" value={styleCode} onChange={(event) => setStyleCode(event.target.value)} placeholder="0310" />
        </label>
        <label className="space-y-2 text-sm text-slate-200">
          <span>PO number</span>
          <input className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60" value={poNumber} onChange={(event) => setPoNumber(event.target.value)} placeholder="95519" />
        </label>
      </div>

      <div className="mt-5 space-y-3">
        {METRIC_FIELDS.map((field) => (
          <div key={field} className="rounded-3xl border border-white/10 bg-slate-950/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-white">{METRIC_LABELS[field]}</p>
                <p className="text-xs text-slate-400">Use large stepper buttons for rapid updates.</p>
              </div>
              <div className="text-3xl font-semibold text-cyan-300">{metrics[field]}</div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-6">
              {[-25, -10, -1, 1, 10, 25].map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => updateMetric(field, step)}
                  className={`rounded-2xl px-4 py-4 text-lg font-semibold transition ${step < 0 ? 'bg-rose-500/15 text-rose-100 ring-1 ring-rose-400/20 hover:bg-rose-500/25' : 'bg-cyan-400/15 text-cyan-100 ring-1 ring-cyan-400/20 hover:bg-cyan-400/25'}`}
                >
                  {step > 0 ? `+${step}` : step}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <button type="button" disabled={!canSubmit || saving} onClick={handleSubmit} className="flex-1 rounded-2xl bg-cyan-400 px-4 py-4 text-lg font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60">
          {saving ? 'Saving...' : 'Save entry'}
        </button>
      </div>
    </section>
  )
}
