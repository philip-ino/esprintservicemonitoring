import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { tickets } from '../api'
import toast from 'react-hot-toast'
import { ArrowLeft, Save, ClipboardPaste, X } from 'lucide-react'

const BRANCHES = ["BACOLOD","CABANATUAN","CAMSUR","CAVITE","CDO","CEBU","DAVAO","GENSAN","ILO-ILO","ISABELA","MANILA","PAGADIAN","PALAWAN","PANGSINAN","TACLOBAN","ZAMBOANGA"]
const SUPPORT_LEVELS = ["L1 PHONE SUPPORT","L2 REMOTE SUPPORT","L3 ONSITE SUPPORT"]
const STATUSES = ["ONGOING","FOR SCHEDULE","DONE","PENDING"]

const EMPTY = {
  CLIENT_NAME: '', MACHINE_MODEL: '', MACHINE_CONCERN: '',
  date_done: '', FSE_NAME: '', BRANCH: '', SUPPORT_LEVEL: '', status: 'ONGOING', NOTE: '',
  TIME_RECEIVED: '', RECEIVED_BY: '', ASSISTED_BY: '', STATUS_L1L2L3: '',
  TIME_START: '', TIME_COMPLETED: '', LOCATION: '', CLIENT_CONTACT_NAME: '',
  CONTACT_NUMBER: '', ACUMATICA: '', NETSUITE: '', SR_NUMBER: '',
  SERVICE_REPAIR_HOURS: '', TIME_DISPATCH: '', TIME_STARTED: '', TIME_ENDED: '',
  RECEIVE_THRU: '', NOT_TEXTED: '', TEXTED: '', SURRENDERED_SR: '',
  REMARKS: '', FEEDBACK_CHANNEL: ''
}

// Map common "For L1/L2/L3" text to support level values
const SUPPORT_LEVEL_MAP = {
  'L1': 'L1 PHONE SUPPORT',
  'L2': 'L2 REMOTE SUPPORT',
  'L3': 'L3 ONSITE SUPPORT',
}

/**
 * Parse a pasted support ticket block (Globe Support format) into form fields.
 * Returns partial form object with only the fields that were found.
 */
function parseTicketText(text) {
  const get = (pattern) => {
    const m = text.match(pattern)
    return m ? m[1].trim() : ''
  }

  // Helper: get value between two labels
  const getBetween = (label, nextLabels) => {
    const labelPattern = new RegExp(label + '\\s*:?\\s*', 'i')
    const match = text.match(labelPattern)
    if (!match) return ''
    const start = match.index + match[0].length
    // Find the next label
    let end = text.length
    for (const next of nextLabels) {
      const nextPattern = new RegExp(next + '\\s*:', 'i')
      const nextMatch = text.substring(start).match(nextPattern)
      if (nextMatch) {
        end = Math.min(end, start + nextMatch.index)
      }
    }
    return text.substring(start, end).trim()
  }

  const parsed = {}

  // Company / Client Name
  const company = get(/Company:\s*(.+)/i)
  if (company) parsed.CLIENT_NAME = company

  // Machine Model
  const model = get(/Machine Model:\s*(.+)/i)
  if (model) parsed.MACHINE_MODEL = model

  // Concern → Machine Concern
  const concern = get(/Concern:\s*(.+)/i)
  if (concern) parsed.MACHINE_CONCERN = concern

  // Branch
  const branch = get(/Branch:\s*(.+)/i)
  if (branch) {
    const upper = branch.toUpperCase()
    const matched = BRANCHES.find(b => upper.includes(b))
    if (matched) parsed.BRANCH = matched
  }

  // FSE Name — stop at next known label
  const fse = getBetween('Assisted by FSE', ['Company', 'Location', 'Branch', 'Contact', 'Machine', 'Concern', 'Status', 'Note'])
  if (fse) parsed.FSE_NAME = fse

  // Location
  const location = get(/Location:\s*(.+)/i)
  if (location) parsed.LOCATION = location

  // Contact Person
  const contact = get(/Contact Person:\s*(.+)/i)
  if (contact) parsed.CLIENT_CONTACT_NAME = contact

  // Contact Number
  const contactNum = get(/Contact number:\s*(.+)/i) || get(/Contact #:\s*(.+)/i)
  if (contactNum) parsed.CONTACT_NUMBER = contactNum

  // Time Received
  const timeReceived = get(/Time Call Received:\s*(.+)/i)
  if (timeReceived) parsed.TIME_RECEIVED = timeReceived

  // Time Start
  const timeStart = get(/Time Start:\s*(.+)/i)
  if (timeStart) parsed.TIME_START = timeStart

  // Time Done/Completed
  const timeDone = get(/Time Done:\s*(.+)/i)
  if (timeDone) parsed.TIME_COMPLETED = timeDone

  // Received by
  const receivedBy = get(/Received by:\s*(.+)/i)
  if (receivedBy) parsed.RECEIVED_BY = receivedBy

  // Netsuite — use getBetween to stop at next label
  const netsuite = getBetween('Netsuite', ['Note', 'Action', 'Status', 'FOR QUOTATION', 'Email', 'Parts'])
  if (netsuite && !/^(note|action|for|email|parts)/i.test(netsuite)) parsed.NETSUITE = netsuite

  // Support Level — look for "L1 Done", "For L1", "L2", "L3" in Status line
  const statusLine = get(/Status:\s*(.+)/i)
  if (statusLine) {
    const lvlMatch = statusLine.match(/(L[123])/i)
    if (lvlMatch) {
      const key = lvlMatch[1].toUpperCase()
      if (SUPPORT_LEVEL_MAP[key]) parsed.SUPPORT_LEVEL = SUPPORT_LEVEL_MAP[key]
    }
    // Check if status says "Done"
    if (/done/i.test(statusLine)) parsed.status = 'DONE'
  }

  // Date → service date (date_done). Parse "Date: 6-18-26" or "Date: 1/2/2026" etc.
  const dateStr = getBetween('Date', ['Time', 'Received', 'Company', 'Branch', 'Location', 'Contact', 'Machine', 'Concern', 'Status', 'Note', 'Assisted'])
  if (dateStr) {
    // Try manual parse for formats like "6-18-26" or "1/2/2026"
    const parts = dateStr.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/)
    if (parts) {
      let year = parseInt(parts[3])
      if (year < 100) year += 2000
      const month = parts[1].padStart(2, '0')
      const day = parts[2].padStart(2, '0')
      parsed.date_done = `${year}-${month}-${day}`
    } else {
      const d = new Date(dateStr)
      if (!isNaN(d)) {
        parsed.date_done = d.toISOString().slice(0, 10)
      }
    }
  }

  // Note field — the text from Viber often has no line breaks
  // Look for "Note:" and capture until "FOR QUOTATION" or "Email Address:" or end
  let noteText = ''
  const noteStart = text.match(/Note:\s*/i)
  if (noteStart) {
    const startIdx = noteStart.index + noteStart[0].length
    let remaining = text.substring(startIdx)
    // Find where note ends
    const endPatterns = [/Email Address:/i, /Parts Code/i, /Inclusion:/i]
    let endIdx = remaining.length
    for (const p of endPatterns) {
      const m = remaining.match(p)
      if (m) endIdx = Math.min(endIdx, m.index)
    }
    noteText = remaining.substring(0, endIdx).trim()
    // Remove trailing "FOR QUOTATION" if at the end
    noteText = noteText.replace(/FOR QUOTATION\s*$/i, '').trim()
  }

  // If note has "Action Done:" followed by items separated by dashes, format them
  if (noteText) {
    noteText = noteText.replace(/(?:Action Done:?\s*)/i, 'Action Done:\n')
    noteText = noteText.replace(/-(?=[A-Za-z])/g, '\n- ')
    parsed.NOTE = noteText.trim()
  }

  return parsed
}

export default function TicketFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { user } = useAuth()

  const [form, setForm] = useState(EMPTY)
  const [loading, setLoading] = useState(false)
  const [fetching, setFetching] = useState(isEdit)
  const [pasteText, setPasteText] = useState('')
  const [showPaste, setShowPaste] = useState(false)

  const handleSmartPaste = () => {
    if (!pasteText.trim()) return
    const parsed = parseTicketText(pasteText)
    if (Object.keys(parsed).length === 0) {
      toast.error('Could not extract any fields. Check the format and try again.')
      return
    }
    setForm(f => {
      const merged = { ...f, ...parsed }
      // Auto-calc service hours if time start and completed are present
      if (merged.TIME_STARTED && merged.TIME_ENDED && !merged.SERVICE_REPAIR_HOURS) {
        const hours = calcHours(merged.TIME_STARTED, merged.TIME_ENDED)
        if (hours) merged.SERVICE_REPAIR_HOURS = hours
      }
      // Also try TIME_START and TIME_COMPLETED
      if (merged.TIME_START && merged.TIME_COMPLETED && !merged.SERVICE_REPAIR_HOURS) {
        const hours = calcHours(merged.TIME_START, merged.TIME_COMPLETED)
        if (hours) merged.SERVICE_REPAIR_HOURS = hours
      }
      return merged
    })
    setShowPaste(false)
    setPasteText('')
    toast.success(`Auto-filled ${Object.keys(parsed).length} field(s) from pasted text!`)
  }

  useEffect(() => {
    if (!isEdit) return
    setFetching(true)
    tickets.list({ search: '', page: 1 })
      .then(() => {
        // Fetch single ticket via notes endpoint to get ticket data
        import('../api').then(({ reports }) => {
          reports.get(id).then(r => {
            const t = r.data.ticket
            setForm({
              CLIENT_NAME:    t.CLIENT_NAME    || '',
              MACHINE_MODEL:  t.MACHINE_MODEL  || '',
              MACHINE_CONCERN:t.MACHINE_CONCERN|| '',
              date_done:      t.date_done      || '',
              FSE_NAME:       t.FSE_NAME       || '',
              BRANCH:         t.BRANCH         || '',
              SUPPORT_LEVEL:  t.SUPPORT_LEVEL  || '',
              status:         t.status         || 'ONGOING',
              NOTE:           t.NOTE           || '',
              TIME_RECEIVED:       t.TIME_RECEIVED       || '',
              RECEIVED_BY:         t.RECEIVED_BY         || '',
              ASSISTED_BY:         t.ASSISTED_BY         || '',
              STATUS_L1L2L3:       t.STATUS_L1L2L3       || '',
              TIME_START:          t.TIME_START          || '',
              TIME_COMPLETED:      t.TIME_COMPLETED      || '',
              LOCATION:            t.LOCATION            || '',
              CLIENT_CONTACT_NAME: t.CLIENT_CONTACT_NAME || '',
              CONTACT_NUMBER:      t.CONTACT_NUMBER      || '',
              ACUMATICA:           t.ACUMATICA           || '',
              NETSUITE:            t.NETSUITE            || '',
              SR_NUMBER:           t.SR_NUMBER           || '',
              SERVICE_REPAIR_HOURS:t.SERVICE_REPAIR_HOURS|| '',
              TIME_DISPATCH:       t.TIME_DISPATCH       || '',
              TIME_STARTED:        t.TIME_STARTED        || '',
              TIME_ENDED:          t.TIME_ENDED          || '',
              RECEIVE_THRU:        t.RECEIVE_THRU        || '',
              NOT_TEXTED:          t.NOT_TEXTED          || '',
              TEXTED:              t.TEXTED              || '',
              SURRENDERED_SR:      t.SURRENDERED_SR      || '',
              REMARKS:             t.REMARKS             || '',
              FEEDBACK_CHANNEL:    t.FEEDBACK_CHANNEL    || '',
            })
          })
        })
      })
      .finally(() => setFetching(false))
  }, [id, isEdit])

  const set = (field) => (e) => {
    const val = e.target.value
    setForm(f => {
      const updated = { ...f, [field]: val }
      // Auto-calculate Service Repair Hours when Time Started or Time Ended changes
      if (field === 'TIME_STARTED' || field === 'TIME_ENDED') {
        const start = field === 'TIME_STARTED' ? val : f.TIME_STARTED
        const end = field === 'TIME_ENDED' ? val : f.TIME_ENDED
        if (start && end) {
          const hours = calcHours(start, end)
          if (hours) updated.SERVICE_REPAIR_HOURS = hours
        }
      }
      return updated
    })
  }

  // Helper: calculate hours between two time strings like "9:32 AM" and "1:14 PM"
  function calcHours(startStr, endStr) {
    const parseTime = (str) => {
      const m = str.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i)
      if (!m) return null
      let h = parseInt(m[1])
      const min = parseInt(m[2])
      const period = (m[3] || '').toUpperCase()
      if (period === 'PM' && h !== 12) h += 12
      if (period === 'AM' && h === 12) h = 0
      return h * 60 + min
    }
    const s = parseTime(startStr)
    const e = parseTime(endStr)
    if (s == null || e == null) return ''
    let diff = e - s
    if (diff < 0) diff += 24 * 60 // next day
    const hours = Math.round(diff / 60)
    return hours > 0 ? `${hours}HRS` : ''
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      if (isEdit) {
        await tickets.update({ ...form, id: parseInt(id) })
        toast.success('Ticket updated!')
      } else {
        await tickets.create(form)
        toast.success('Ticket created!')
      }
      navigate('/')
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to save ticket')
    } finally {
      setLoading(false)
    }
  }

  if (fetching) return <div className="loading-center"><div className="spinner" /></div>

  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <button className="btn btn-ghost btn-icon" onClick={() => navigate('/')}>
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--gray-900)' }}>
            {isEdit ? `Edit Ticket #${id}` : 'Create New Ticket'}
          </h1>
          <p style={{ fontSize: 13, color: 'var(--gray-400)', marginTop: 2 }}>
            {isEdit ? 'Update ticket information' : 'Fill in the details below'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        {/* Smart Paste Panel */}
        <div className="card" style={{ marginBottom: 16, borderColor: showPaste ? 'var(--primary)' : undefined }}>
          <div
            className="card-header"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
            onClick={() => setShowPaste(o => !o)}
          >
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ClipboardPaste size={16} style={{ color: 'var(--primary)' }} />
              Smart Paste
              <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--gray-400)', marginLeft: 4 }}>
                — paste a support ticket block to auto-fill
              </span>
            </h2>
            <button type="button" className="btn btn-ghost btn-icon" tabIndex={-1}>
              {showPaste ? <X size={15} /> : <ClipboardPaste size={15} />}
            </button>
          </div>
          {showPaste && (
            <div className="card-body">
              <textarea
                className="form-control"
                rows={8}
                placeholder={`Paste the full ticket text here, e.g.\n\nDate: 6-18-26\nCompany: EAST ASIA LABORATORIES\nBranch: MANILA\nMachine Model: MYJET KM14PL-4H\nConcern: Color Output Problem\nStatus: L1 Done\n...`}
                value={pasteText}
                onChange={e => setPasteText(e.target.value)}
                style={{ fontFamily: 'monospace', fontSize: 12 }}
                autoFocus
              />
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSmartPaste}
                  disabled={!pasteText.trim()}
                >
                  <ClipboardPaste size={14} /> Auto-fill Fields
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => { setPasteText(''); setShowPaste(false) }}
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
        {/* Client & Machine */}
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header"><h2>Client & Machine Info</h2></div>
          <div className="card-body">
            <div className="form-row cols-2">
              <div className="form-group">
                <label className="form-label">Client Name *</label>
                <input className="form-control" value={form.CLIENT_NAME} onChange={set('CLIENT_NAME')} required placeholder="Company or client name" />
              </div>
              <div className="form-group">
                <label className="form-label">Machine Model *</label>
                <input className="form-control" value={form.MACHINE_MODEL} onChange={set('MACHINE_MODEL')} required placeholder="e.g. CREONS PLUS DX5" />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Machine Concern *</label>
              <textarea className="form-control" value={form.MACHINE_CONCERN} onChange={set('MACHINE_CONCERN')} required placeholder="Describe the issue" rows={2} />
            </div>
          </div>
        </div>

        {/* Assignment */}
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header"><h2>Assignment</h2></div>
          <div className="card-body">
            <div className="form-row cols-3">
              <div className="form-group">
                <label className="form-label">FSE Name</label>
                <input className="form-control" value={form.FSE_NAME} onChange={set('FSE_NAME')} placeholder="Field Service Engineer" />
              </div>
              <div className="form-group">
                <label className="form-label">Branch *</label>
                <select className="form-control" value={form.BRANCH} onChange={set('BRANCH')} required>
                  <option value="">Select Branch</option>
                  {BRANCHES.map(b => <option key={b}>{b}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Support Level *</label>
                <select className="form-control" value={form.SUPPORT_LEVEL} onChange={set('SUPPORT_LEVEL')} required>
                  <option value="">Select Level</option>
                  {SUPPORT_LEVELS.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Status & Schedule */}
        {isEdit && (
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="card-header"><h2>Status & Schedule</h2></div>
            <div className="card-body">
              <div className="form-row cols-2">
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select className="form-control" value={form.status} onChange={set('status')}>
                    {STATUSES.map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Service Date</label>
                  <input className="form-control" type="date" value={form.date_done} onChange={set('date_done')} />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Additional Details */}
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header"><h2>Additional Details</h2></div>
          <div className="card-body">
            <div className="form-row cols-3">
              <div className="form-group">
                <label className="form-label">Time Received</label>
                <input className="form-control" value={form.TIME_RECEIVED} onChange={set('TIME_RECEIVED')} placeholder="e.g. 9:00 AM" />
              </div>
              <div className="form-group">
                <label className="form-label">Received By</label>
                <input className="form-control" value={form.RECEIVED_BY} onChange={set('RECEIVED_BY')} />
              </div>
              <div className="form-group">
                <label className="form-label">Assisted By</label>
                <input className="form-control" value={form.ASSISTED_BY} onChange={set('ASSISTED_BY')} />
              </div>
            </div>
            <div className="form-row cols-3">
              <div className="form-group">
                <label className="form-label">L1/L2/L3 Status</label>
                <input className="form-control" value={form.STATUS_L1L2L3} onChange={set('STATUS_L1L2L3')} />
              </div>
              <div className="form-group">
                <label className="form-label">Time Start</label>
                <input className="form-control" value={form.TIME_START} onChange={set('TIME_START')} placeholder="e.g. 9:15 AM" />
              </div>
              <div className="form-group">
                <label className="form-label">Time Completed</label>
                <input className="form-control" value={form.TIME_COMPLETED} onChange={set('TIME_COMPLETED')} placeholder="e.g. 10:30 AM" />
              </div>
            </div>
            <div className="form-row cols-2">
              <div className="form-group">
                <label className="form-label">Location</label>
                <input className="form-control" value={form.LOCATION} onChange={set('LOCATION')} />
              </div>
              <div className="form-group">
                <label className="form-label">Client Contact Name</label>
                <input className="form-control" value={form.CLIENT_CONTACT_NAME} onChange={set('CLIENT_CONTACT_NAME')} />
              </div>
            </div>
            <div className="form-row cols-3">
              <div className="form-group">
                <label className="form-label">Contact #</label>
                <input className="form-control" value={form.CONTACT_NUMBER} onChange={set('CONTACT_NUMBER')} />
              </div>
              <div className="form-group">
                <label className="form-label">Acumatica</label>
                <input className="form-control" value={form.ACUMATICA} onChange={set('ACUMATICA')} />
              </div>
              <div className="form-group">
                <label className="form-label">Netsuite</label>
                <input className="form-control" value={form.NETSUITE} onChange={set('NETSUITE')} />
              </div>
            </div>
            <div className="form-row cols-3">
              <div className="form-group">
                <label className="form-label">SR #</label>
                <input className="form-control" value={form.SR_NUMBER} onChange={set('SR_NUMBER')} />
              </div>
              <div className="form-group">
                <label className="form-label">Service Repair Hours</label>
                <input className="form-control" value={form.SERVICE_REPAIR_HOURS} onChange={set('SERVICE_REPAIR_HOURS')} />
              </div>
              <div className="form-group">
                <label className="form-label">Time Dispatch</label>
                <input className="form-control" value={form.TIME_DISPATCH} onChange={set('TIME_DISPATCH')} />
              </div>
            </div>
            <div className="form-row cols-3">
              <div className="form-group">
                <label className="form-label">Time Started</label>
                <input className="form-control" value={form.TIME_STARTED} onChange={set('TIME_STARTED')} />
              </div>
              <div className="form-group">
                <label className="form-label">Time Ended</label>
                <input className="form-control" value={form.TIME_ENDED} onChange={set('TIME_ENDED')} />
              </div>
              <div className="form-group">
                <label className="form-label">Receive Thru</label>
                <input className="form-control" value={form.RECEIVE_THRU} onChange={set('RECEIVE_THRU')} />
              </div>
            </div>
            <div className="form-row cols-2">
              <div className="form-group">
                <label className="form-label">Not Texted/Viber/Call</label>
                <input className="form-control" value={form.NOT_TEXTED} onChange={set('NOT_TEXTED')} />
              </div>
              <div className="form-group">
                <label className="form-label">Texted/Viber/Call</label>
                <input className="form-control" value={form.TEXTED} onChange={set('TEXTED')} />
              </div>
            </div>
            <div className="form-row cols-2">
              <div className="form-group">
                <label className="form-label">Surrendered SR</label>
                <input className="form-control" value={form.SURRENDERED_SR} onChange={set('SURRENDERED_SR')} />
              </div>
              <div className="form-group">
                <label className="form-label">Feedback Channel</label>
                <input className="form-control" value={form.FEEDBACK_CHANNEL} onChange={set('FEEDBACK_CHANNEL')} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Remarks</label>
              <textarea className="form-control" value={form.REMARKS} onChange={set('REMARKS')} rows={2} placeholder="Additional remarks..." />
            </div>
          </div>
        </div>

        {/* Notes */}
        <div className="card" style={{ marginBottom: 24 }}>
          <div className="card-header"><h2>Notes / Report</h2></div>
          <div className="card-body">
            <textarea className="form-control" value={form.NOTE} onChange={set('NOTE')} rows={4} placeholder="Additional notes or L1 report details…" />
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-outline" onClick={() => navigate('/')}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? <span className="spinner" /> : <><Save size={15} /> {isEdit ? 'Save Changes' : 'Create Ticket'}</>}
          </button>
        </div>
      </form>
    </div>
  )
}
