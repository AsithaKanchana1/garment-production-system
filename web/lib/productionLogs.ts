import { supabase } from './supabase'

function getCurrentMonthRange() {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), 1)
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1)

  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  }
}

export async function getCurrentMonthProductionLogs() {
  const { startIso, endIso } = getCurrentMonthRange()

  const { data, error } = await supabase
    .from('production_logs')
    .select(
      'id, user_id, department_id, line_no, style_id, po_number, time_slot, qty_cut, qty_line_in, qty_line_out, qty_qc_passed, qty_hanger_out, qty_iron, qty_warehouse_in, departments(name), styles(code, target_quantity), profiles(full_name)'
    )
    .gte('created_at', startIso)
    .lt('created_at', endIso)
    .order('time_slot', { ascending: true })

  if (error) {
    return []
  }

  return data ?? []
}
