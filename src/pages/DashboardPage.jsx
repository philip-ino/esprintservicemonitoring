import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { tickets, reports as reportsApi, exportExcel } from '../api'
import toast from 'react-hot-toast'
import {
  Ticket, CheckCircle, Clock, AlertCircle, Activity,
  Search, Download, RefreshCw, Pencil, FileText,
  ChevronLeft, ChevronRight, Eye, X, Calendar,
  User, Wrench, Hash, FileText as FileIcon, MapPin, Layers, Trash2, Copy, MessageCircle
} from 'lucide-react'

const BRANCHES = ["BACOLOD","CABANATUAN","CAMSUR","CAVITE","CDO","CEBU","DAVAO","GENSAN","ILO-ILO","ISABELA","MANILA","PAGADIAN","PALAWAN","PANGSINAN","TACLOBAN","ZAMBOANGA"]
const STATUSES = ["ONGOING","FOR SCHEDULE","DONE","PENDING"]

/** Format a date string (YYYY-MM-DD or datetime) → "June 17, 2026" */
function formatDate(val) {
  if (!val || val === '0000-00-00' || val === '—') return '—'
  const d = new Date(val.includes('T') || val.includes(' ') ? val : val + 'T00:00:00')
  if (isNaN(d)) return val
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

/** Format datetime → "June 17, 2026 11:19 AM" */
function formatDateTime(val) {
  if (!val) return '—'
  const d = new Date(val)
  if (isNaN(d)) return val
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) +
    ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}

function StatusBadge({ status }) {
  const map = {
    'ONGOING':      'badge-ongoing',
    'DONE':         'badge-done',
    'FOR SCHEDULE': 'badge-schedule',
    'PENDING':      'badge-pending',
  }
  return <span className={`badge ${map[status] || 'badge-pending'}`}>{status}</span>
}

/* ──────────────────────────────────────────────
   View Details Modal — fetches full data on open
────────────────────────────────────────────── */
function ViewModal({ ticketId, onClose }) {
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(false)
  const [showText, setShowText] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!ticketId) return
    setDetail(null)
    setLoading(true)
    setShowText(false)
    setCopied(false)
    reportsApi.get(ticketId)
      .then(r => setDetail(r.data))
      .catch(() => toast.error('Failed to load details'))
      .finally(() => setLoading(false))
  }, [ticketId])

  if (!ticketId) return null

  const ticket = detail?.ticket
  const reportList = detail?.reports || []

  /** Build the Viber-ready message text matching the smart paste format */
  const buildViberText = () => {
    if (!ticket) return ''
    const lines = []
    lines.push(`Date: ${formatDate(ticket.DATE)}`)
    lines.push(`Company: ${ticket.CLIENT_NAME}`)
    lines.push(`Branch: ${ticket.BRANCH}`)
    lines.push(`Machine Model: ${ticket.MACHINE_MODEL}`)
    lines.push(`Concern: ${ticket.MACHINE_CONCERN}`)
    lines.push(`Assisted by FSE: ${ticket.FSE_NAME || '—'}`)
    lines.push(`Support Level: ${ticket.SUPPORT_LEVEL}`)
    lines.push(`Status: ${ticket.status}`)
    if (ticket.date_done) lines.push(`Service Date: ${formatDate(ticket.date_done)}`)
    if (ticket.NOTE) {
      lines.push(``)
      lines.push(`Note: ${ticket.NOTE}`)
    }
    return lines.join('\n')
  }

  const handleCopy = () => {
    const text = buildViberText()
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      toast.success('Copied to clipboard!')
      setTimeout(() => setCopied(false), 2500)
    }).catch(() => toast.error('Copy failed'))
  }

  const field = (icon, label, value) => (
    <div style={{ marginBottom: 14 }}>
      <div style={{
        fontSize: 11, fontWeight: 600, color: 'var(--gray-400)',
        textTransform: 'uppercase', letterSpacing: '0.05em',
        marginBottom: 3, display: 'flex', alignItems: 'center', gap: 4
      }}>
        {icon} {label}
      </div>
      <div style={{ fontSize: 14, color: 'var(--gray-900)', wordBreak: 'break-word' }}>
        {value || '—'}
      </div>
    </div>
  )

  const statusColors = {
    ONGOING:        { bg: '#dbeafe', color: '#1d4ed8' },
    DONE:           { bg: '#d1fae5', color: '#065f46' },
    'FOR SCHEDULE': { bg: '#fef3c7', color: '#92400e' },
    PENDING:        { bg: '#f3f4f6', color: '#374151' },
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 16
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: '#fff', borderRadius: 14, width: '100%', maxWidth: 660,
          maxHeight: '92vh', overflowY: 'auto',
          boxShadow: '0 24px 64px rgba(0,0,0,0.3)',
          display: 'flex', flexDirection: 'column'
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px', borderBottom: '1px solid var(--gray-100)',
          position: 'sticky', top: 0, background: '#fff', zIndex: 1, borderRadius: '14px 14px 0 0'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, background: 'var(--primary-light)',
              borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <Eye size={18} color="var(--primary)" />
            </div>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--gray-900)', margin: 0 }}>
                {loading ? 'Loading…' : ticket ? `Ticket #${ticket.ID}` : 'Ticket Details'}
              </h2>
              {ticket && (
                <p style={{ fontSize: 12, color: 'var(--gray-400)', margin: 0 }}>
                  {ticket.CLIENT_NAME}
                </p>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {ticket && (
              <span style={{
                ...(statusColors[ticket.status] || statusColors.PENDING),
                padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700
              }}>
                {ticket.status}
              </span>
            )}
            <button className="btn btn-ghost btn-icon" onClick={onClose} style={{ borderRadius: '50%' }}>
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: '20px', flex: 1 }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
              <div className="spinner" />
            </div>
          ) : !ticket ? (
            <p style={{ color: 'var(--gray-400)', textAlign: 'center', padding: 40 }}>Not found</p>
          ) : (
            <>
              {/* Ticket Info Grid — main fields */}
              <div style={{
                display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 28px',
                padding: '0 0 16px', borderBottom: '1px solid var(--gray-100)', marginBottom: 16
              }}>
                {field(<Calendar size={11} />, 'Date Received', formatDate(ticket.DATE))}
                {field(<Calendar size={11} />, 'Service Date', formatDate(ticket.date_done))}
                {field(<User size={11} />, 'Client Name', ticket.CLIENT_NAME)}
                {field(<Wrench size={11} />, 'Machine Model', ticket.MACHINE_MODEL)}
                {field(null, 'Concern', ticket.MACHINE_CONCERN)}
                {field(<User size={11} />, 'FSE', ticket.FSE_NAME)}
                {field(<MapPin size={11} />, 'Branch', ticket.BRANCH)}
                {field(<Layers size={11} />, 'Support Level', ticket.SUPPORT_LEVEL)}
              </div>

              {/* Extended Details */}
              {(ticket.TIME_RECEIVED || ticket.RECEIVED_BY || ticket.ASSISTED_BY || ticket.LOCATION || ticket.CLIENT_CONTACT_NAME || ticket.CONTACT_NUMBER || ticket.ACUMATICA || ticket.NETSUITE || ticket.JT || ticket.SR_NUMBER || ticket.SERVICE_REPAIR_HOURS || ticket.TIME_DISPATCH || ticket.TIME_STARTED || ticket.TIME_ENDED || ticket.RECEIVE_THRU || ticket.NOT_TEXTED || ticket.TEXTED || ticket.SURRENDERED_SR || ticket.REMARKS || ticket.FEEDBACK_CHANNEL || ticket.STATUS_L1L2L3 || ticket.TIME_START || ticket.TIME_COMPLETED) && (
                <div style={{
                  padding: '0 0 16px', borderBottom: '1px solid var(--gray-100)', marginBottom: 16
                }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gray-500)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Full Details
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 28px' }}>
                    {ticket.TIME_RECEIVED && field(null, 'Time Received', ticket.TIME_RECEIVED)}
                    {ticket.RECEIVED_BY && field(null, 'Received By', ticket.RECEIVED_BY)}
                    {ticket.ASSISTED_BY && field(null, 'Assisted By', ticket.ASSISTED_BY)}
                    {ticket.STATUS_L1L2L3 && field(null, 'L1/L2/L3 Status', ticket.STATUS_L1L2L3)}
                    {ticket.TIME_START && field(null, 'Time Start', ticket.TIME_START)}
                    {ticket.TIME_COMPLETED && field(null, 'Time Completed', ticket.TIME_COMPLETED)}
                    {ticket.LOCATION && field(<MapPin size={11} />, 'Location', ticket.LOCATION)}
                    {ticket.CLIENT_CONTACT_NAME && field(<User size={11} />, 'Client Contact', ticket.CLIENT_CONTACT_NAME)}
                    {ticket.CONTACT_NUMBER && field(null, 'Contact #', ticket.CONTACT_NUMBER)}
                    {ticket.ACUMATICA && field(null, 'Acumatica', ticket.ACUMATICA)}
                    {ticket.NETSUITE && field(null, 'Netsuite', ticket.NETSUITE)}
                    {ticket.JT && field(null, 'JT #', ticket.JT)}
                    {ticket.SR_NUMBER && field(null, 'SR #', ticket.SR_NUMBER)}
                    {ticket.SERVICE_REPAIR_HOURS && field(null, 'Service Repair Hours', ticket.SERVICE_REPAIR_HOURS)}
                    {ticket.TIME_DISPATCH && field(null, 'Time Dispatch', ticket.TIME_DISPATCH)}
                    {ticket.TIME_STARTED && field(null, 'Time Started', ticket.TIME_STARTED)}
                    {ticket.TIME_ENDED && field(null, 'Time Ended', ticket.TIME_ENDED)}
                    {ticket.RECEIVE_THRU && field(null, 'Receive Thru', ticket.RECEIVE_THRU)}
                    {ticket.NOT_TEXTED && field(null, 'Not Texted/Viber/Call', ticket.NOT_TEXTED)}
                    {ticket.TEXTED && field(null, 'Texted/Viber/Call', ticket.TEXTED)}
                    {ticket.SURRENDERED_SR && field(null, 'Surrendered SR', ticket.SURRENDERED_SR)}
                    {ticket.FEEDBACK_CHANNEL && field(null, 'Feedback Channel', ticket.FEEDBACK_CHANNEL)}
                  </div>
                  {ticket.REMARKS && (
                    <div style={{ marginTop: 8 }}>
                      {field(null, 'Remarks', ticket.REMARKS)}
                    </div>
                  )}
                </div>
              )}

              {/* Notes */}
              {ticket.NOTE && (
                <div style={{
                  padding: '12px 14px', background: 'var(--gray-50)',
                  borderRadius: 8, border: '1px solid var(--gray-100)',
                  marginBottom: 16
                }}>
                  <div style={{
                    fontSize: 11, fontWeight: 600, color: 'var(--gray-400)',
                    textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6
                  }}>
                    L1 Report / Note
                  </div>
                  <p style={{ fontSize: 13, color: 'var(--gray-700)', whiteSpace: 'pre-wrap', lineHeight: 1.7, margin: 0 }}>
                    {ticket.NOTE}
                  </p>
                </div>
              )}

              {/* Service Reports */}
              <div>
                <div style={{
                  fontSize: 13, fontWeight: 700, color: 'var(--gray-700)',
                  marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6
                }}>
                  <FileIcon size={14} />
                  Service Reports
                  <span style={{
                    background: 'var(--primary-light)', color: 'var(--primary)',
                    borderRadius: 999, padding: '1px 7px', fontSize: 11, fontWeight: 600
                  }}>
                    {reportList.length}
                  </span>
                </div>

                {reportList.length === 0 ? (
                  <div style={{
                    padding: '20px', textAlign: 'center',
                    background: 'var(--gray-50)', borderRadius: 8,
                    border: '1px dashed var(--gray-200)'
                  }}>
                    <p style={{ color: 'var(--gray-400)', fontSize: 13, margin: 0 }}>
                      No service reports yet
                    </p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {reportList.map(r => (
                      <div key={r.id} className="report-card">
                        <div className="report-card-header">
                          <span style={{ fontWeight: 600 }}>Day {r.day_number}</span>
                          <span style={{ fontSize: 11, opacity: 0.75 }}>
                            {formatDate(r.report_date)}
                          </span>
                        </div>
                        <div className="report-card-body" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                          {r.report_details}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Generated Viber Text */}
        {ticket && showText && (
          <div style={{ padding: '0 20px 16px' }}>
            <div style={{
              background: '#f0fdf4', border: '1px solid #bbf7d0',
              borderRadius: 8, padding: 12
            }}>
              <div style={{
                display: 'flex', justifyContent: 'space-between',
                alignItems: 'center', marginBottom: 8
              }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#15803d' }}>
                  📱 Viber Message
                </span>
                <button
                  className="btn btn-sm btn-ghost"
                  style={{ color: copied ? '#15803d' : 'var(--gray-500)', gap: 4 }}
                  onClick={handleCopy}
                >
                  <Copy size={13} />
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
              <pre style={{
                fontSize: 12, color: '#166534', whiteSpace: 'pre-wrap',
                wordBreak: 'break-word', margin: 0, lineHeight: 1.7,
                fontFamily: 'inherit'
              }}>
                {buildViberText()}
              </pre>
            </div>
          </div>
        )}

        {/* Footer */}
        <div style={{
          padding: '12px 20px', borderTop: '1px solid var(--gray-100)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          position: 'sticky', bottom: 0, background: '#fff',
          borderRadius: '0 0 14px 14px'
        }}>
          <button
            className="btn btn-sm btn-outline"
            style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#15803d', borderColor: '#bbf7d0' }}
            onClick={() => setShowText(s => !s)}
            disabled={!ticket}
          >
            <MessageCircle size={14} />
            {showText ? 'Hide Message' : 'Generate Viber Message'}
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {ticket && showText && (
              <button
                className="btn btn-sm"
                style={{ background: '#15803d', color: '#fff', border: 'none', gap: 6 }}
                onClick={handleCopy}
              >
                <Copy size={13} />
                {copied ? 'Copied!' : 'Copy to Clipboard'}
              </button>
            )}
            <button className="btn btn-outline" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ──────────────────────────────────────────────
   Dashboard Page
────────────────────────────────────────────── */
export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [data, setData] = useState({ tickets: [], total: 0, page: 1, total_pages: 1 })
  const [stats, setStats] = useState({ total: 0, done: 0, for_schedule: 0, ongoing: 0, pending: 0 })

  // draft = what the user is typing/selecting in the filter bar (not yet applied)
  const [draft, setDraft] = useState({
    branch: '', status: '', search: '',
    date_from: '', date_to: '', filter_by: 'date_received',
  })

  // committed = what's actually been sent to the API (updated on Search / page change)
  const [filters, setFilters] = useState({
    branch: '', status: '', search: '',
    date_from: '', date_to: '', filter_by: 'date_received',
    page: 1
  })

  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState(null)
  const [viewTicketId, setViewTicketId] = useState(null)
  const [selected, setSelected] = useState(new Set()) // multi-select ids
  const [bulkDeleting, setBulkDeleting] = useState(false)

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const params = { ...filters }
      if (user.role === 'BRANCH_MANAGER') params.branch = user.branch

      console.log('[fetchAll] params sent to API:', params)

      const [ticketRes, statsRes] = await Promise.all([
        tickets.list(params),
        tickets.stats({ branch: params.branch }),
      ])
      const ticketData = ticketRes.data
      setData({
        tickets:     Array.isArray(ticketData.tickets) ? ticketData.tickets : [],
        total:       ticketData.total       ?? 0,
        page:        ticketData.page        ?? 1,
        total_pages: ticketData.total_pages ?? 1,
      })
      setStats(statsRes.data)
      setSelected(new Set()) // clear selection on reload
    } catch {
      toast.error('Failed to load tickets')
    } finally {
      setLoading(false)
    }
  }, [filters, user])

  useEffect(() => { fetchAll() }, [fetchAll])

  // Apply draft → committed filters and reset to page 1
  const applyFilters = () => {
    setFilters({ ...draft, page: 1 })
  }

  // Clear all filters
  const clearFilters = () => {
    const empty = { branch: '', status: '', search: '', date_from: '', date_to: '', filter_by: 'date_received' }
    setDraft(empty)
    setFilters({ ...empty, page: 1 })
  }

  const handleStatusChange = async (id, status) => {
    setSavingId(id)
    try {
      // Auto-fill today's date when status is set to DONE
      const patchData = { id, status }
      if (status === 'DONE') {
        const today = new Date().toISOString().slice(0, 10) // YYYY-MM-DD
        patchData.date_done = today
      }
      await tickets.patch(patchData)
      toast.success('Status updated')
      fetchAll()
    } catch {
      toast.error('Failed to update status')
    } finally {
      setSavingId(null)
    }
  }

  const handleDelete = async (id, clientName) => {
    if (!window.confirm(`Delete ticket #${id} — ${clientName}?\n\nThis will also remove all related service reports and cannot be undone.`)) return
    try {
      await tickets.remove(id)
      toast.success(`Ticket #${id} deleted`)
      fetchAll()
    } catch {
      toast.error('Failed to delete ticket')
    }
  }

  // ── Multi-select helpers ──
  const allIds = data.tickets.map(t => t.id)
  const allSelected = allIds.length > 0 && allIds.every(id => selected.has(id))
  const someSelected = allIds.some(id => selected.has(id)) && !allSelected

  const toggleOne = (id) => setSelected(prev => {
    const next = new Set(prev)
    next.has(id) ? next.delete(id) : next.add(id)
    return next
  })

  const toggleAll = () => {
    if (allSelected) {
      setSelected(new Set())
    } else {
      setSelected(new Set(allIds))
    }
  }

  const handleBulkDelete = async () => {
    const ids = [...selected]
    if (!window.confirm(`Delete ${ids.length} selected ticket${ids.length > 1 ? 's' : ''}?\n\nAll related service reports will also be removed. This cannot be undone.`)) return
    setBulkDeleting(true)
    try {
      await tickets.removeBulk(ids)
      toast.success(`${ids.length} ticket${ids.length > 1 ? 's' : ''} deleted`)
      fetchAll()
    } catch {
      toast.error('Failed to delete tickets')
    } finally {
      setBulkDeleting(false)
    }
  }

  const handleExport = async () => {
    const params = { ...filters }
    if (user.role === 'BRANCH_MANAGER') params.branch = user.branch
    await exportExcel(params)
  }

  const setPage = (p) => setFilters(f => ({ ...f, page: p }))

  const statCards = [
    { key: 'total',        label: 'Total Tickets', icon: <Ticket size={18} />,       cls: 'total'   },
    { key: 'done',         label: 'Done',          icon: <CheckCircle size={18} />,   cls: 'done'    },
    { key: 'for_schedule', label: 'For Schedule',  icon: <Clock size={18} />,         cls: 'sched'   },
    { key: 'ongoing',      label: 'Ongoing',       icon: <Activity size={18} />,      cls: 'ongoing' },
    { key: 'pending',      label: 'Pending',       icon: <AlertCircle size={18} />,   cls: 'pending' },
  ]

  return (
    <div>
      {/* Stats */}
      <div className="stat-grid">
        {statCards.map(c => (
          <div
            key={c.key}
            className={`stat-card ${c.cls}`}
            style={{ cursor: 'pointer' }}
            onClick={() => {
              if (c.key === 'total') {
                setDraft(d => ({ ...d, status: '' }))
                setFilters(f => ({ ...f, status: '', page: 1 }))
              } else {
                const statusMap = { done: 'DONE', for_schedule: 'FOR SCHEDULE', ongoing: 'ONGOING', pending: 'PENDING' }
                const status = statusMap[c.key] || ''
                setDraft(d => ({ ...d, status }))
                setFilters(f => ({ ...f, status, page: 1 }))
              }
            }}
          >
            <div className="stat-icon">{c.icon}</div>
            <div className="stat-label">{c.label}</div>
            <div className="stat-value">{stats[c.key] ?? 0}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="filter-bar">
        {user.role === 'ADMIN' && (
          <div className="filter-group">
            <span className="filter-label">Branch</span>
            <select
              className="filter-control"
              value={draft.branch}
              onChange={e => setDraft(f => ({ ...f, branch: e.target.value }))}
            >
              <option value="">All Branches</option>
              {BRANCHES.map(b => <option key={b}>{b}</option>)}
            </select>
          </div>
        )}

        <div className="filter-group">
          <span className="filter-label">Status</span>
          <select
            className="filter-control"
            value={draft.status}
            onChange={e => setDraft(f => ({ ...f, status: e.target.value }))}
          >
            <option value="">All Status</option>
            {STATUSES.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>

        {/* Date Range Filter */}
        <div className="filter-group">
          <span className="filter-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            Filter by
          </span>
          <select
            className="filter-control"
            value={draft.filter_by}
            onChange={e => setDraft(f => ({ ...f, filter_by: e.target.value }))}
            style={{ minWidth: 140 }}
          >
            <option value="date_received">Date Received</option>
            <option value="report_date">Report Date</option>
          </select>
        </div>

        <div className="filter-group">
          <span className="filter-label">From</span>
          <input
            type="date"
            className="filter-control"
            value={draft.date_from}
            onChange={e => setDraft(f => ({ ...f, date_from: e.target.value }))}
            style={{ minWidth: 130 }}
          />
        </div>

        <div className="filter-group">
          <span className="filter-label">To</span>
          <input
            type="date"
            className="filter-control"
            value={draft.date_to}
            onChange={e => setDraft(f => ({ ...f, date_to: e.target.value }))}
            style={{ minWidth: 130 }}
          />
        </div>

        <div className="filter-group" style={{ flex: 1 }}>
          <span className="filter-label">Search</span>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)' }} />
            <input
              className="filter-control"
              style={{ paddingLeft: 30, width: '100%' }}
              placeholder="Client, machine, FSE…"
              value={draft.search}
              onChange={e => setDraft(f => ({ ...f, search: e.target.value }))}
              onKeyDown={e => e.key === 'Enter' && applyFilters()}
            />
          </div>
        </div>

        <div className="filter-group" style={{ justifyContent: 'flex-end' }}>
          <span className="filter-label">&nbsp;</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" onClick={applyFilters}>
              <Search size={14} /> Search
            </button>
            <button
              className="btn btn-outline"
              onClick={clearFilters}
              title="Clear filters"
            >
              <RefreshCw size={14} />
            </button>
            <button className="btn btn-success" onClick={handleExport}>
              <Download size={14} /> Export
            </button>
          </div>
        </div>
      </div>

      {/* Active date filter badge */}
      {(filters.date_from || filters.date_to) && (
        <div style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Calendar size={13} style={{ color: 'var(--primary)' }} />
          <span style={{ fontSize: 12, color: 'var(--primary)', fontWeight: 500 }}>
            {filters.filter_by === 'report_date' ? 'Report Date' : 'Date Received'}:{' '}
            {filters.date_from ? formatDate(filters.date_from) : 'any'}
            {' — '}
            {filters.date_to ? formatDate(filters.date_to) : 'any'}
          </span>
          <button
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--gray-400)', padding: 0 }}
            onClick={() => {
              setDraft(d => ({ ...d, date_from: '', date_to: '' }))
              setFilters(f => ({ ...f, date_from: '', date_to: '', page: 1 }))
            }}
            title="Clear date filter"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Bulk delete bar — appears when items are selected (admin only) */}
      {user.role === 'ADMIN' && selected.size > 0 && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '10px 16px', marginBottom: 8,
          background: '#fef2f2', border: '1px solid #fecaca',
          borderRadius: 8
        }}>
          <Trash2 size={15} color="#ef4444" />
          <span style={{ fontSize: 13, fontWeight: 600, color: '#b91c1c', flex: 1 }}>
            {selected.size} ticket{selected.size > 1 ? 's' : ''} selected
          </span>
          <button
            className="btn btn-sm btn-ghost"
            style={{ color: 'var(--gray-500)' }}
            onClick={() => setSelected(new Set())}
          >
            Clear selection
          </button>
          <button
            className="btn btn-sm"
            style={{ background: '#ef4444', color: '#fff', border: 'none' }}
            onClick={handleBulkDelete}
            disabled={bulkDeleting}
          >
            {bulkDeleting
              ? <><div className="spinner" style={{ width: 12, height: 12, borderColor: '#fff #fff #fff transparent' }} /> Deleting…</>
              : <><Trash2 size={13} /> Delete {selected.size} selected</>
            }
          </button>
        </div>
      )}

      {/* Table */}
      <div className="card">
        <div className="card-header">
          <h2>Ticket Received from Hotline Support</h2>
          <span style={{ fontSize: 12, color: 'var(--gray-400)' }}>
            {data.total} total records
          </span>
        </div>

        <div className="table-wrapper">
          {loading ? (
            <div className="loading-center"><div className="spinner" /></div>
          ) : data.tickets.length === 0 ? (
            <div className="empty-state">
              <Ticket size={40} />
              <p>No tickets found</p>
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  {user.role === 'ADMIN' && (
                    <th style={{ width: 36, textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={allSelected}
                        ref={el => { if (el) el.indeterminate = someSelected }}
                        onChange={toggleAll}
                        title="Select all"
                        style={{ cursor: 'pointer', width: 15, height: 15 }}
                      />
                    </th>
                  )}
                  <th>Actions</th>
                  <th>Date Received</th>
                  <th>Client</th>
                  <th>Machine</th>
                  <th>Concern</th>
                  <th>Service Date</th>
                  <th>FSE</th>
                  <th>Branch</th>
                  <th>Support</th>
                  <th>Status</th>
                  <th>Report</th>
                </tr>
              </thead>
              <tbody>
                {data.tickets.map(row => (
                  <tr key={row.id} style={{ background: selected.has(row.id) ? '#fef2f2' : undefined }}>
                    {user.role === 'ADMIN' && (
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={selected.has(row.id)}
                          onChange={() => toggleOne(row.id)}
                          style={{ cursor: 'pointer', width: 15, height: 15 }}
                        />
                      </td>
                    )}
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {/* View button */}
                        <button
                          className="btn btn-sm btn-ghost"
                          onClick={() => setViewTicketId(row.id)}
                          title="View Details"
                          style={{ color: 'var(--primary)' }}
                        >
                          <Eye size={13} /> View
                        </button>
                        {/* Edit button */}
                        <button
                          className="btn btn-sm btn-outline"
                          onClick={() => navigate(`/tickets/${row.id}/edit`)}
                          title="Edit"
                        >
                          <Pencil size={13} /> Edit
                        </button>
                      </div>
                    </td>
                    <td className="td-muted">
                      {formatDate(row.DATE)}
                    </td>
                    <td style={{ fontWeight: 500, maxWidth: 180 }}>{row.CLIENT_NAME}</td>
                    <td className="td-muted" style={{ maxWidth: 140 }}>{row.MACHINE_MODEL}</td>
                    <td style={{ maxWidth: 160 }}>{row.MACHINE_CONCERN}</td>
                    <td className="td-muted" style={{ fontSize: 13 }}>
                      {filters.filter_by === 'report_date'
                        ? formatDate(row.latest_report_date)
                        : formatDate(row.date_done)}
                    </td>
                    <td>{row.FSE_NAME || '—'}</td>
                    <td>
                      <span style={{
                        background: 'var(--primary-light)', color: 'var(--primary-dark)',
                        borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 600
                      }}>
                        {row.BRANCH}
                      </span>
                    </td>
                    <td className="td-muted" style={{ fontSize: 11 }}>{row.SUPPORT_LEVEL}</td>
                    <td>
                      <div className="status-select-wrap">
                        <select
                          className="status-select"
                          value={row.status}
                          onChange={e => handleStatusChange(row.id, e.target.value)}
                          disabled={savingId === row.id}
                        >
                          {STATUSES.map(s => <option key={s}>{s}</option>)}
                        </select>
                        {savingId === row.id && <div className="spinner" style={{ width: 14, height: 14 }} />}
                      </div>
                    </td>
                    <td>
                      <button
                        className="btn btn-sm btn-ghost"
                        onClick={() => navigate(`/tickets/${row.id}/notes`)}
                        title="View Notes"
                      >
                        <FileText size={13} /> Notes
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {data.total_pages > 1 && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--gray-100)' }}>
            <div className="pagination">
              <button className="page-btn" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>
                <ChevronLeft size={14} />
              </button>
              {Array.from({ length: data.total_pages }, (_, i) => i + 1)
                .filter(p => p === 1 || p === data.total_pages || Math.abs(p - data.page) <= 2)
                .map((p, idx, arr) => (
                  <span key={p}>
                    {idx > 0 && arr[idx - 1] !== p - 1 && <span style={{ padding: '0 4px', color: 'var(--gray-400)' }}>…</span>}
                    <button className={`page-btn ${p === data.page ? 'active' : ''}`} onClick={() => setPage(p)}>{p}</button>
                  </span>
                ))
              }
              <button className="page-btn" disabled={data.page >= data.total_pages} onClick={() => setPage(data.page + 1)}>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* View Details Modal */}
      <ViewModal ticketId={viewTicketId} onClose={() => setViewTicketId(null)} />
    </div>
  )
}
