import { supabase } from './supabase'

function startOfTodayIso() {
  const value = new Date()
  value.setHours(0, 0, 0, 0)
  return value.toISOString()
}

export async function getTodaysProductionLogs() {
  const { data, error } = await supabase
    .from('production_logs')
    .select(
      'id, user_id, department_id, line_no, style_id, po_number, time_slot, qty_cut, qty_line_in, qty_line_out, qty_qc_passed, qty_hanger_out, qty_iron, qty_warehouse_in, departments(name), styles(code, target_quantity), profiles(full_name)'
    )
    .gte('created_at', startOfTodayIso())
    .order('time_slot', { ascending: true })

  if (error) {
    return []
  }

  return data ?? []
}
