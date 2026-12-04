import { supabase, isConfigured } from '@/lib/supabase'

interface AuditEntry {
  action: string
  entity_type: string
  entity_id?: string
  group_id?: string | null
  staff_id?: string | null
  admin_id?: string | null
  old_value?: string | null
  new_value?: string | null
  reason?: string | null
  points_changed?: number | null
}

/**
 * Insert an audit log entry. Silently fails in demo mode.
 */
export async function logAudit(entry: AuditEntry): Promise<void> {
  if (!isConfigured) return

  try {
    await supabase.from('audit_log').insert({
      action: entry.action,
      entity_type: entry.entity_type,
      entity_id: entry.entity_id || null,
      group_id: entry.group_id || null,
      staff_id: entry.staff_id || null,
      admin_id: entry.admin_id || null,
      old_value: entry.old_value || null,
      new_value: entry.new_value || null,
      reason: entry.reason || null,
      points_changed: entry.points_changed ?? null,
    })
  } catch (err) {
    console.error('Audit log failed:', err)
  }
}
