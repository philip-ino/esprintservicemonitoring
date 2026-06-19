/**
 * api.js — Supabase-backed API layer
 * Drop-in replacement for the old PHP/axios API.
 * All function signatures are kept identical so pages need zero changes.
 */
import { supabase } from './lib/supabase'
import * as XLSX from 'xlsx'

// ── Helper: throw on Supabase errors ──────────────────────────────
function check(error, context) {
  if (error) {
    console.error(`[api] ${context}:`, error.message)
    throw { response: { data: { error: error.message } } }
  }
}

// ── AUTH ──────────────────────────────────────────────────────────
// Auth is handled by AuthContext.jsx directly via supabase.auth.
// These stubs are kept so any legacy import of auth.login/logout works.
export const auth = {
  login:  () => Promise.resolve(),
  logout: () => Promise.resolve(),
  me:     () => Promise.resolve({ data: null }),
}

// ── TICKETS ───────────────────────────────────────────────────────
export const tickets = {

  /** list({ branch, status, search, date_from, date_to, filter_by, page }) */
  list: async (params = {}) => {
    const {
      branch = '', status = '', search = '',
      date_from = '', date_to = '',
      filter_by = 'date_received',
      page = 1,
    } = params
    const limit = 20
    const from = (page - 1) * limit
    const to = from + limit - 1

    let query = supabase
      .from('tickets')
      .select('*', { count: 'exact' })
      .order('id', { ascending: false })
      .range(from, to)

    if (branch) query = query.eq('BRANCH', branch)
    if (status) query = query.ilike('status', status)
    if (search) {
      query = query.or(
        `CLIENT_NAME.ilike.%${search}%,MACHINE_MODEL.ilike.%${search}%,FSE_NAME.ilike.%${search}%,JT.ilike.%${search}%`
      )
    }

    if (filter_by === 'date_received') {
      if (date_from) query = query.gte('DATE', date_from)
      if (date_to)   query = query.lte('DATE', date_to)
    }

    const { data, error, count } = await query
    check(error, 'tickets.list')

    // For each ticket, get the latest report date
    const ticketsWithReportDate = await Promise.all(
      (data || []).map(async (t) => {
        const key = t.JT || `T-${t.id}`
        const { data: rep } = await supabase
          .from('reports')
          .select('report_date')
          .eq('jt', key)
          .order('report_date', { ascending: false })
          .limit(1)
          .maybeSingle()

        // If filtering by report_date, skip tickets outside range
        if (filter_by === 'report_date') {
          const rd = rep?.report_date ? rep.report_date.slice(0, 10) : null
          if (date_from && rd && rd < date_from) return null
          if (date_to   && rd && rd > date_to)   return null
          if ((date_from || date_to) && !rd)      return null
        }

        return { ...t, latest_report_date: rep?.report_date || null }
      })
    )

    const filtered = ticketsWithReportDate.filter(Boolean)
    const total = filter_by === 'report_date' ? filtered.length : (count || 0)

    return {
      data: {
        tickets: filtered,
        total,
        page,
        total_pages: Math.ceil(total / limit),
      }
    }
  },

  /** stats({ branch }) */
  stats: async (params = {}) => {
    const { branch = '' } = params

    const countByStatus = async (status) => {
      let q = supabase.from('tickets').select('*', { count: 'exact', head: true })
      if (branch) q = q.eq('BRANCH', branch)
      if (status) q = q.ilike('status', status)
      const { count } = await q
      return count || 0
    }

    const [total, done, for_schedule, ongoing, pending] = await Promise.all([
      countByStatus(''),
      countByStatus('DONE'),
      countByStatus('FOR SCHEDULE'),
      countByStatus('ONGOING'),
      countByStatus('PENDING'),
    ])

    return { data: { total, done, for_schedule, ongoing, pending } }
  },

  /** create(data) */
  create: async (data) => {
    const { error, data: created } = await supabase
      .from('tickets')
      .insert([sanitizeTicket(data)])
      .select('id')
      .single()
    check(error, 'tickets.create')
    return { data: { success: true, id: created.id } }
  },

  /** update({ id, ...fields }) */
  update: async (data) => {
    const { id, ...fields } = data
    if (!id) throw { response: { data: { error: 'ID required' } } }

    // If JT changed, update reports too
    const { data: old } = await supabase
      .from('tickets')
      .select('JT')
      .eq('id', id)
      .single()

    const { error } = await supabase
      .from('tickets')
      .update(sanitizeTicket(fields))
      .eq('id', id)
    check(error, 'tickets.update')

    if (old?.JT && fields.JT && old.JT !== fields.JT) {
      await supabase.from('reports').update({ jt: fields.JT }).eq('jt', old.JT)
    }

    return { data: { success: true } }
  },

  /** patch({ id, status?, date_done? }) */
  patch: async (data) => {
    const { id, ...fields } = data
    if (!id) throw { response: { data: { error: 'id required' } } }
    const { error } = await supabase.from('tickets').update(fields).eq('id', id)
    check(error, 'tickets.patch')
    return { data: { success: true } }
  },

  /** remove(id) */
  remove: async (id) => {
    // Delete related reports first
    const { data: ticket } = await supabase.from('tickets').select('JT').eq('id', id).single()
    const key = ticket?.JT || `T-${id}`
    await supabase.from('reports').delete().eq('jt', key)
    const { error } = await supabase.from('tickets').delete().eq('id', id)
    check(error, 'tickets.remove')
    return { data: { success: true } }
  },

  /** removeBulk(ids[]) */
  removeBulk: async (ids) => {
    for (const id of ids) {
      await tickets.remove(id)
    }
    return { data: { success: true, deleted: ids.length } }
  },
}

// ── REPORTS ───────────────────────────────────────────────────────
export const reports = {

  /** get(ticket_id) — returns { ticket, reports[] } */
  get: async (ticket_id) => {
    const { data: ticket, error: te } = await supabase
      .from('tickets')
      .select('*')
      .eq('id', ticket_id)
      .single()
    check(te, 'reports.get ticket')

    const key = ticket.JT || `T-${ticket.id}`
    const { data: reps, error: re } = await supabase
      .from('reports')
      .select('id, day_number, report_details, report_date')
      .eq('jt', key)
      .order('day_number', { ascending: true })
    check(re, 'reports.get reports')

    return { data: { ticket, reports: reps || [] } }
  },

  /** create({ ticket_id, report_details }) */
  create: async (data) => {
    const { ticket_id, report_details } = data
    if (!ticket_id || !report_details) {
      throw { response: { data: { error: 'ticket_id and report_details required' } } }
    }

    const { data: ticket, error: te } = await supabase
      .from('tickets').select('id, JT').eq('id', ticket_id).single()
    check(te, 'reports.create fetch ticket')

    const key = ticket.JT || `T-${ticket.id}`

    // Get next day number
    const { data: last } = await supabase
      .from('reports')
      .select('day_number')
      .eq('jt', key)
      .order('day_number', { ascending: false })
      .limit(1)
      .maybeSingle()
    const next_day = (last?.day_number || 0) + 1

    const { error } = await supabase
      .from('reports')
      .insert([{ jt: key, day_number: next_day, report_details, report_date: new Date().toISOString() }])
    check(error, 'reports.create insert')

    return { data: { success: true } }
  },

  /** patch({ id, report_date }) */
  patch: async (data) => {
    const { id, report_date } = data
    if (!id || !report_date) {
      throw { response: { data: { error: 'id and report_date required' } } }
    }
    const dt = new Date(report_date)
    if (isNaN(dt)) throw { response: { data: { error: 'Invalid date format' } } }
    const { error } = await supabase
      .from('reports').update({ report_date: dt.toISOString() }).eq('id', id)
    check(error, 'reports.patch')
    return { data: { success: true } }
  },
}

// ── BRANCH MANAGERS ───────────────────────────────────────────────
export const branchManagers = {

  /** list() */
  list: async () => {
    const { data, error } = await supabase
      .from('branch_managers')
      .select('id, branch, username, fullname, created_at')
      .order('branch', { ascending: true })
    check(error, 'branchManagers.list')
    return { data: data || [] }
  },

  /** create({ branch, username, fullname, password }) */
  create: async (payload) => {
    const { branch, username, fullname, password } = payload
    if (!branch || !username || !fullname || !password) {
      throw { response: { data: { error: 'All fields are required' } } }
    }

    // Check duplicate
    const { data: existing } = await supabase
      .from('branch_managers')
      .select('id')
      .or(`branch.eq.${branch},username.eq.${username}`)
      .maybeSingle()

    if (existing) throw { response: { data: { error: 'Branch or username already exists' } } }

    // Create Supabase auth user for branch manager
    const email = `${username.toLowerCase().replace(/\s+/g, '_')}@branch.internal`
    const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })
    if (authErr) throw { response: { data: { error: authErr.message } } }

    // Insert profile
    await supabase.from('profiles').insert([{
      id: authData.user.id,
      email,
      username,
      fullname,
      role: 'BRANCH_MANAGER',
      branch,
    }])

    // Insert branch_managers record
    const { error: bmErr } = await supabase
      .from('branch_managers')
      .insert([{ branch, username, fullname }])
    check(bmErr, 'branchManagers.create')

    return { data: { success: true } }
  },
}

// ── EXPORT EXCEL ─────────────────────────────────────────────────
// Client-side export — no PHP needed. Same filters as the PHP version.
export const exportExcel = async (params = {}) => {
  const {
    branch = '', status = '',
    date_from = '', date_to = '',
    filter_by = 'date_received',
  } = params

  let query = supabase
    .from('tickets')
    .select('id, DATE, CLIENT_NAME, MACHINE_MODEL, MACHINE_CONCERN, date_done, JT, FSE_NAME, BRANCH, SUPPORT_LEVEL, status, NOTE')
    .order('id', { ascending: false })

  if (branch) query = query.eq('BRANCH', branch)
  if (status) query = query.ilike('status', status)
  if (filter_by === 'date_received') {
    if (date_from) query = query.gte('DATE', date_from)
    if (date_to)   query = query.lte('DATE', date_to)
  }

  const { data, error } = await query
  if (error) { console.error('[exportExcel]', error); return }

  const rows = (data || []).map(t => ({
    ID: t.id,
    'Date Received': t.DATE,
    Client: t.CLIENT_NAME,
    Machine: t.MACHINE_MODEL,
    Concern: t.MACHINE_CONCERN,
    'Service Date': t.date_done || '',
    'Job Ticket': t.JT || '',
    FSE: t.FSE_NAME,
    Branch: t.BRANCH,
    Support: t.SUPPORT_LEVEL,
    Status: t.status,
    Note: t.NOTE,
  }))

  const ws = XLSX.utils.json_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Tickets')
  XLSX.writeFile(wb, `tickets_export_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

// ── HELPER ────────────────────────────────────────────────────────
function sanitizeTicket(data) {
  const allowed = [
    'CLIENT_NAME', 'MACHINE_MODEL', 'MACHINE_CONCERN', 'date_done', 'JT',
    'FSE_NAME', 'BRANCH', 'SUPPORT_LEVEL', 'status', 'NOTE',
    'TIME_RECEIVED', 'RECEIVED_BY', 'ASSISTED_BY', 'STATUS_L1L2L3',
    'TIME_START', 'TIME_COMPLETED', 'LOCATION', 'CLIENT_CONTACT_NAME',
    'CONTACT_NUMBER', 'ACUMATICA', 'NETSUITE', 'SR_NUMBER',
    'SERVICE_REPAIR_HOURS', 'TIME_DISPATCH', 'TIME_STARTED', 'TIME_ENDED',
    'RECEIVE_THRU', 'NOT_TEXTED', 'TEXTED', 'SURRENDERED_SR',
    'REMARKS', 'FEEDBACK_CHANNEL', 'DATE',
  ]
  const out = {}
  for (const k of allowed) {
    if (data[k] !== undefined) out[k] = data[k] === '' ? null : data[k]
  }
  // Default DATE to today if not set
  if (!out.DATE) out.DATE = new Date().toISOString().slice(0, 10)
  return out
}

export default { auth, tickets, reports, branchManagers, exportExcel }
