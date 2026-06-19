import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { reports } from '../api'
import toast from 'react-hot-toast'
import { ArrowLeft, Plus, Calendar, User, Wrench, Pencil, Check, X } from 'lucide-react'

/** Format YYYY-MM-DD → "June 17, 2026" */
function formatDate(val) {
  if (!val || val === '0000-00-00' || val === '—') return '—'
  const raw = val.includes('T') || val.includes(' ') ? val : val + 'T00:00:00'
  const d = new Date(raw)
  if (isNaN(d)) return val
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

/** Format datetime string → "June 17, 2026 11:19 AM" */
function formatDateTime(val) {
  if (!val) return '—'
  const d = new Date(val)
  if (isNaN(d)) return val
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) +
    ' · ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}

/** Extract YYYY-MM-DD from a datetime string for the date input */
function toDateInput(val) {
  if (!val) return ''
  const d = new Date(val)
  if (isNaN(d)) return ''
  return d.toISOString().slice(0, 10)
}

/* ──────────────────────────────────────────────
   Inline report date editor — pencil icon on
   each service report row
────────────────────────────────────────────── */
function ReportDateEditor({ report, onSave }) {
  const [editing, setEditing] = useState(false)
  const [val, setVal] = useState(toDateInput(report.report_date))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!editing) setVal(toDateInput(report.report_date))
  }, [report.report_date, editing])

  const handleSave = async () => {
    if (!val) return
    setSaving(true)
    try {
      await onSave(report.id, val)
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    setVal(toDateInput(report.report_date))
    setEditing(false)
  }

  if (editing) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input
          type="date"
          value={val}
          onChange={e => setVal(e.target.value)}
          autoFocus
          style={{
            border: '1px solid var(--primary)', borderRadius: 6,
            padding: '2px 8px', fontSize: 12, outline: 'none'
          }}
        />
        <button
          className="btn btn-ghost btn-icon"
          style={{ padding: 3, color: 'var(--success)' }}
          onClick={handleSave}
          disabled={saving || !val}
          title="Save date"
        >
          {saving
            ? <div className="spinner" style={{ width: 12, height: 12 }} />
            : <Check size={13} />}
        </button>
        <button
          className="btn btn-ghost btn-icon"
          style={{ padding: 3, color: 'var(--gray-400)' }}
          onClick={handleCancel}
          title="Cancel"
        >
          <X size={13} />
        </button>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ fontSize: 11, opacity: 0.75 }}>
        {formatDate(report.report_date)}
      </span>
      <button
        className="btn btn-ghost btn-icon"
        style={{ padding: 2, color: 'rgba(255,255,255,0.5)', flexShrink: 0 }}
        onClick={() => setEditing(true)}
        title="Edit report date"
      >
        <Pencil size={11} />
      </button>
    </div>
  )
}

/* ──────────────────────────────────────────────
   Main Page
────────────────────────────────────────────── */
export default function TicketNotePage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [reportText, setReportText] = useState('')
  const [saving, setSaving] = useState(false)

  const loadData = () => {
    setLoading(true)
    reports.get(id)
      .then(r => setData(r.data))
      .catch(() => toast.error('Failed to load ticket'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadData() }, [id])

  const handleAddReport = async (e) => {
    e.preventDefault()
    if (!reportText.trim()) return
    setSaving(true)
    try {
      await reports.create({ ticket_id: parseInt(id), report_details: reportText })
      toast.success('Report added!')
      setReportText('')
      setShowAdd(false)
      loadData()
    } catch {
      toast.error('Failed to add report')
    } finally {
      setSaving(false)
    }
  }

  const handleReportDateSave = async (reportId, dateVal) => {
    try {
      await reports.patch({ id: reportId, report_date: dateVal })
      toast.success('Report date updated')
      loadData()
    } catch {
      toast.error('Failed to update report date')
    }
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (!data) return <div className="empty-state"><p>Ticket not found</p></div>

  const { ticket } = data
  const reportList = data.reports || []

  const statusColors = {
    ONGOING:        { bg: '#dbeafe', color: '#1d4ed8' },
    DONE:           { bg: '#d1fae5', color: '#065f46' },
    'FOR SCHEDULE': { bg: '#fef3c7', color: '#92400e' },
    PENDING:        { bg: 'var(--gray-100)', color: 'var(--gray-600)' },
  }
  const sc = statusColors[ticket.status] || statusColors.PENDING

  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <button className="btn btn-ghost btn-icon" onClick={() => navigate('/')}>
          <ArrowLeft size={18} />
        </button>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontSize: 20, fontWeight: 700 }}>Ticket Notes & Reports</h1>
          <p style={{ fontSize: 13, color: 'var(--gray-400)', marginTop: 2 }}>{ticket.CLIENT_NAME}</p>
        </div>
        <span style={{ ...sc, padding: '4px 12px', borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
          {ticket.status}
        </span>
      </div>

      {/* Ticket summary */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header"><h2>Ticket Summary</h2></div>
        <div className="card-body">
          <div className="detail-grid">
            <div className="detail-item">
              <label><User size={11} style={{ display: 'inline', marginRight: 4 }} />Client</label>
              <p>{ticket.CLIENT_NAME}</p>
            </div>
            <div className="detail-item">
              <label><Wrench size={11} style={{ display: 'inline', marginRight: 4 }} />Machine</label>
              <p>{ticket.MACHINE_MODEL}</p>
            </div>
            <div className="detail-item">
              <label>Concern</label>
              <p>{ticket.MACHINE_CONCERN}</p>
            </div>
            <div className="detail-item">
              <label>FSE</label>
              <p>{ticket.FSE_NAME || '—'}</p>
            </div>
            <div className="detail-item">
              <label><Calendar size={11} style={{ display: 'inline', marginRight: 4 }} />Service Date</label>
              <p>{formatDate(ticket.date_done)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Details + L1 Note */}
      {(ticket.LOCATION || ticket.CLIENT_CONTACT_NAME || ticket.CONTACT_NUMBER || ticket.TIME_RECEIVED || ticket.TIME_START || ticket.TIME_COMPLETED || ticket.RECEIVED_BY || ticket.NETSUITE || ticket.JT || ticket.SR_NUMBER || ticket.RECEIVE_THRU || ticket.NOTE) && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header"><h2>Details</h2></div>
          <div className="card-body">
            {(ticket.LOCATION || ticket.CLIENT_CONTACT_NAME || ticket.CONTACT_NUMBER || ticket.TIME_RECEIVED || ticket.TIME_START || ticket.TIME_COMPLETED || ticket.RECEIVED_BY || ticket.NETSUITE || ticket.JT || ticket.SR_NUMBER || ticket.RECEIVE_THRU) && (
              <div className="detail-grid" style={{ marginBottom: ticket.NOTE ? 16 : 0 }}>
                {ticket.LOCATION && <div className="detail-item">
                  <label>Location</label>
                  <p>{ticket.LOCATION}</p>
                </div>}
                {ticket.CLIENT_CONTACT_NAME && <div className="detail-item">
                  <label>Contact Person</label>
                  <p>{ticket.CLIENT_CONTACT_NAME}</p>
                </div>}
                {ticket.CONTACT_NUMBER && <div className="detail-item">
                  <label>Contact #</label>
                  <p>{ticket.CONTACT_NUMBER}</p>
                </div>}
                {ticket.TIME_RECEIVED && <div className="detail-item">
                  <label>Time Received</label>
                  <p>{ticket.TIME_RECEIVED}</p>
                </div>}
                {ticket.TIME_START && <div className="detail-item">
                  <label>Time Start</label>
                  <p>{ticket.TIME_START}</p>
                </div>}
                {ticket.TIME_COMPLETED && <div className="detail-item">
                  <label>Time Completed</label>
                  <p>{ticket.TIME_COMPLETED}</p>
                </div>}
                {ticket.RECEIVED_BY && <div className="detail-item">
                  <label>Received By</label>
                  <p>{ticket.RECEIVED_BY}</p>
                </div>}
                {ticket.NETSUITE && <div className="detail-item">
                  <label>Netsuite</label>
                  <p>{ticket.NETSUITE}</p>
                </div>}
                {ticket.JT && <div className="detail-item">
                  <label>JT #</label>
                  <p>{ticket.JT}</p>
                </div>}
                {ticket.SR_NUMBER && <div className="detail-item">
                  <label>SR #</label>
                  <p>{ticket.SR_NUMBER}</p>
                </div>}
                {ticket.RECEIVE_THRU && <div className="detail-item">
                  <label>Receive Thru</label>
                  <p>{ticket.RECEIVE_THRU}</p>
                </div>}
              </div>
            )}
            {ticket.NOTE && (
              <div style={{ borderTop: '1px solid var(--gray-100)', paddingTop: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--gray-400)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                  L1 Report / Note
                </div>
                <p style={{ whiteSpace: 'pre-wrap', color: 'var(--gray-700)', fontSize: 13, lineHeight: 1.7, margin: 0 }}>
                  {ticket.NOTE}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reports */}
      <div className="card">
        <div className="card-header">
          <h2>Service Reports ({reportList.length})</h2>
          <button className="btn btn-sm btn-primary" onClick={() => setShowAdd(s => !s)}>
            <Plus size={13} /> Add Report
          </button>
        </div>

        {/* Add report form */}
        {showAdd && (
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--gray-100)', background: 'var(--gray-50)' }}>
            <form onSubmit={handleAddReport}>
              <div className="form-group">
                <label className="form-label">Report Details</label>
                <textarea
                  className="form-control"
                  rows={5}
                  value={reportText}
                  onChange={e => setReportText(e.target.value)}
                  placeholder="Enter detailed service report…"
                  autoFocus
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit" className="btn btn-success" disabled={saving}>
                  {saving ? <span className="spinner" /> : 'Save Report'}
                </button>
                <button type="button" className="btn btn-outline" onClick={() => setShowAdd(false)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="card-body" style={{ padding: reportList.length ? 16 : 20 }}>
          {reportList.length === 0 ? (
            <div className="empty-state" style={{ padding: '32px 0' }}>
              <p>No service reports yet.</p>
            </div>
          ) : (
            reportList.map(r => (
              <div key={r.id} className="report-card">
                {/* Header: Day label + editable date */}
                <div className="report-card-header">
                  <span style={{ fontWeight: 600 }}>Day {r.day_number}</span>
                  <ReportDateEditor report={r} onSave={handleReportDateSave} />
                </div>
                <div className="report-card-body" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                  {r.report_details}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
