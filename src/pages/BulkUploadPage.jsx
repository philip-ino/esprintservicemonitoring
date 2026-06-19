import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { tickets } from '../api'
import toast from 'react-hot-toast'
import { ArrowLeft, Upload, FileSpreadsheet, CheckCircle, XCircle, AlertCircle, Download, Trash2 } from 'lucide-react'
import * as XLSX from 'xlsx'

// Required fields the backend expects
const REQUIRED = ['CLIENT_NAME', 'MACHINE_MODEL', 'MACHINE_CONCERN', 'BRANCH', 'SUPPORT_LEVEL']

const BRANCHES = ["BACOLOD","CABANATUAN","CAMSUR","CAVITE","CDO","CEBU","DAVAO","GENSAN","ILO-ILO","ISABELA","MANILA","PAGADIAN","PALAWAN","PANGSINAN","TACLOBAN","ZAMBOANGA"]

const SUPPORT_LEVEL_ALIASES = {
  'L1': 'L1 PHONE SUPPORT',
  'L1 PHONE': 'L1 PHONE SUPPORT',
  'L1 PHONE SUPPORT': 'L1 PHONE SUPPORT',
  'L2': 'L2 REMOTE SUPPORT',
  'L2 REMOTE': 'L2 REMOTE SUPPORT',
  'L2 REMOTE SUPPORT': 'L2 REMOTE SUPPORT',
  'L3': 'L3 ONSITE SUPPORT',
  'L3 ONSITE': 'L3 ONSITE SUPPORT',
  'L3 ONSITE SUPPORT': 'L3 ONSITE SUPPORT',
}

// ── CSV parser (handles quoted fields with commas inside) ──────────
function parseCSV(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
  const result = []
  for (const line of lines) {
    if (!line.trim()) continue
    const row = []
    let cur = ''
    let inQuote = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuote && line[i + 1] === '"') { cur += '"'; i++ }
        else inQuote = !inQuote
      } else if (ch === ',' && !inQuote) {
        row.push(cur.trim())
        cur = ''
      } else {
        cur += ch
      }
    }
    row.push(cur.trim())
    result.push(row)
  }
  return result
}

// ── Normalise a header string to a known field key ─────────────────
const HEADER_MAP = {
  // Core fields
  'client_name': 'CLIENT_NAME', 'company': 'CLIENT_NAME', 'company name': 'CLIENT_NAME',
  'machine_model': 'MACHINE_MODEL', 'machine model': 'MACHINE_MODEL', 'model': 'MACHINE_MODEL', 'machine': 'MACHINE_MODEL',
  'machine_concern': 'MACHINE_CONCERN', 'machine concern': 'MACHINE_CONCERN', 'concern': 'MACHINE_CONCERN', 'issue': 'MACHINE_CONCERN', 'macine issue/ concern': 'MACHINE_CONCERN', 'macine issue/concern': 'MACHINE_CONCERN', 'machine issue/ concern': 'MACHINE_CONCERN', 'machine issue/concern': 'MACHINE_CONCERN',
  'fse_name': 'FSE_NAME', 'fse name': 'FSE_NAME', 'fse': 'FSE_NAME',
  'branch': 'BRANCH', 'branch ': 'BRANCH',
  'support_level': 'SUPPORT_LEVEL', 'support level': 'SUPPORT_LEVEL', 'level of support': 'SUPPORT_LEVEL', 'level': 'SUPPORT_LEVEL',
  'note': 'NOTE', 'notes': 'NOTE',
  'status': 'status',
  // Date fields
  'date': 'DATE_RECEIVED', 'date received': 'DATE_RECEIVED',
  'date of done / onsite': 'date_done', 'date of done/ onsite': 'date_done', 'date of done /onsite': 'date_done', 'date of done/onsite': 'date_done', 'date done': 'date_done', 'date_done': 'date_done',
  // Extended fields
  'time received': 'TIME_RECEIVED', 'time_received': 'TIME_RECEIVED',
  'reiceived by:': 'RECEIVED_BY', 'received by:': 'RECEIVED_BY', 'received by': 'RECEIVED_BY', 'reiceived by': 'RECEIVED_BY',
  'assissted by:': 'ASSISTED_BY', 'assisted by:': 'ASSISTED_BY', 'assisted by': 'ASSISTED_BY', 'assissted by': 'ASSISTED_BY',
  'l1 / l2 / l3 time start': 'TIME_START', 'l1 / l2 / l3\ntime start': 'TIME_START', 'l1/l2/l3 time start': 'TIME_START',
  'l1 / l2 / l3        time completed': 'TIME_COMPLETED', 'l1 / l2 / l3 time completed': 'TIME_COMPLETED', 'l1/l2/l3 time completed': 'TIME_COMPLETED',
  'location': 'LOCATION', 'location ': 'LOCATION',
  'client name': 'CLIENT_CONTACT_NAME',
  'contact #': 'CONTACT_NUMBER', 'contact number': 'CONTACT_NUMBER',
  'acumatica': 'ACUMATICA',
  'netsuite': 'NETSUITE',
  'jt #': 'JT', 'jt': 'JT',
  'sr #': 'SR_NUMBER', 'sr': 'SR_NUMBER',
  'service repair hours': 'SERVICE_REPAIR_HOURS', 'service repair\nhours': 'SERVICE_REPAIR_HOURS',
  'time dispatch': 'TIME_DISPATCH',
  'time started': 'TIME_STARTED',
  'time ended': 'TIME_ENDED',
  'receive thru': 'RECEIVE_THRU', 'receive thru ': 'RECEIVE_THRU',
  'not texted/viber/call': 'NOT_TEXTED', ' not texted/viber/call': 'NOT_TEXTED',
  'texted/viber/call': 'TEXTED',
  'surrendered sr': 'SURRENDERED_SR',
  'remarks': 'REMARKS',
  'feed back channel': 'FEEDBACK_CHANNEL', 'feedback channel': 'FEEDBACK_CHANNEL',
}

function normaliseHeader(h) {
  const cleaned = h.toLowerCase().trim().replace(/\s+/g, ' ')
  if (HEADER_MAP[cleaned]) return HEADER_MAP[cleaned]
  // Try fuzzy match for common variations
  for (const [key, val] of Object.entries(HEADER_MAP)) {
    if (cleaned.includes(key) || key.includes(cleaned)) return val
  }
  return null
}

// ── Validate and clean one row object ─────────────────────────────
function validateRow(row, index) {
  const errors = []

  for (const f of REQUIRED) {
    if (!row[f] || !row[f].toString().trim()) {
      errors.push(`${f} is required`)
    }
  }

  // Normalise BRANCH
  if (row.BRANCH) {
    const upper = row.BRANCH.toUpperCase().trim()
    const matched = BRANCHES.find(b => b === upper || upper.includes(b))
    if (matched) row.BRANCH = matched
    else errors.push(`BRANCH "${row.BRANCH}" not recognised`)
  }

  // Normalise SUPPORT_LEVEL
  if (row.SUPPORT_LEVEL) {
    const key = row.SUPPORT_LEVEL.toUpperCase().trim()
    const mapped = SUPPORT_LEVEL_ALIASES[key]
    if (mapped) row.SUPPORT_LEVEL = mapped
    // Don't error — accept as-is if not in alias map
  }

  // Normalise STATUS
  if (row.status) {
    const upper = row.status.toUpperCase().trim()
    const validStatuses = ['ONGOING', 'FOR SCHEDULE', 'DONE', 'PENDING', 'CANCELLED', 'NO UPDATE', 'HOLD']
    const matched = validStatuses.find(s => upper === s || upper.includes(s))
    if (matched) row.status = matched
  }

  return errors
}

// ── Download a sample CSV ──────────────────────────────────────────
function downloadSample() {
  const headers = 'DATE,TIME RECEIVED,BRANCH,LEVEL OF SUPPORT,REICEIVED BY:,ASSISSTED BY:,STATUS,L1 / L2 / L3 TIME START,L1 / L2 / L3 TIME COMPLETED,COMPANY NAME,MACHINE,MACINE ISSUE/ CONCERN,LOCATION,CLIENT NAME,CONTACT #,ACUMATICA,NETSUITE,DATE OF DONE / ONSITE,JT #,SR #,FSE,SERVICE REPAIR HOURS,TIME DISPATCH,TIME STARTED,TIME ENDED,RECEIVE THRU,NOT TEXTED/VIBER/CALL,TEXTED/VIBER/CALL,SURRENDERED SR,REMARKS,FEED BACK CHANNEL'
  const sample  = '1/2/2026,8:11 AM,MANILA,L3 ONSITE,LIMWEL,LIMWEL,DONE,8:11 AM,8:11 AM,ADSTELLAR ADVERTISING SERVICES,CREONS IPLUS I3200,MAINTENANCE MACHINE,CAINTA RIZAL,PAUL RHEYNEL SANCHEZ,639478110662,,417,1/7/2026,33550,54587,ADRIAN,3HRS,6:10 AM,8:44 AM,1:07 PM,CALLS,1,,TRUE,,VIBER'
  const blob    = new Blob([headers + '\n' + sample], { type: 'text/csv' })
  const url     = URL.createObjectURL(blob)
  const a       = document.createElement('a')
  a.href = url; a.download = 'tickets_template.csv'; a.click()
  URL.revokeObjectURL(url)
}

export default function BulkUploadPage() {
  const navigate   = useNavigate()
  const fileRef    = useRef()
  const [rows, setRows]       = useState([])        // { data, errors, status }
  const [uploading, setUploading] = useState(false)
  const [done, setDone]       = useState(false)
  const [fileName, setFileName] = useState('')

  // ── Parse file ────────────────────────────────────────────────────
  const handleFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const ext = file.name.split('.').pop().toLowerCase()
    if (!['csv', 'xlsx', 'xls'].includes(ext)) {
      toast.error('Only CSV or Excel (.xlsx/.xls) files are accepted.')
      return
    }
    setFileName(file.name)
    setDone(false)
    const reader = new FileReader()
    reader.onload = (ev) => {
      let parsed
      if (ext === 'csv') {
        parsed = parseCSV(ev.target.result)
      } else {
        // Excel file
        const data = new Uint8Array(ev.target.result)
        const workbook = XLSX.read(data, { type: 'array', cellDates: true })
        const sheetName = workbook.SheetNames[0]
        const sheet = workbook.Sheets[sheetName]

        // Helper: convert Excel cell value to string, handling time decimals and dates
        const cellToString = (val) => {
          if (val == null || val === '') return ''
          // If it's a Date object (cellDates: true converts them)
          if (val instanceof Date) {
            // Check if it's a time-only value (year 1899/1900 means time-only in Excel)
            if (val.getFullYear() === 1899 || val.getFullYear() === 1900) {
              // Format as time: "9:32 AM"
              return val.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
            }
            // Otherwise it's a date, format as M/D/YYYY
            return `${val.getMonth() + 1}/${val.getDate()}/${val.getFullYear()}`
          }
          // If it's a number between 0 and 1, it's likely a time fraction
          if (typeof val === 'number' && val > 0 && val < 1) {
            const totalMinutes = Math.round(val * 24 * 60)
            const hours = Math.floor(totalMinutes / 60)
            const minutes = totalMinutes % 60
            const period = hours >= 12 ? 'PM' : 'AM'
            const h12 = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours
            return `${h12}:${String(minutes).padStart(2, '0')} ${period}`
          }
          return String(val)
        }

        // Find the header row (look for row containing "COMPANY NAME" or "MACHINE")
        const rawData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true })
        let headerRowIdx = 0
        for (let i = 0; i < Math.min(rawData.length, 10); i++) {
          const rowStr = rawData[i].map(c => String(c).toLowerCase()).join(' ')
          if (rowStr.includes('company name') || rowStr.includes('machine') || rowStr.includes('branch')) {
            headerRowIdx = i
            break
          }
        }
        parsed = [rawData[headerRowIdx].map(String), ...rawData.slice(headerRowIdx + 1).map(r => r.map(cellToString))]
      }
      if (parsed.length < 2) {
        toast.error('CSV must have a header row and at least one data row.')
        return
      }

      const headers = parsed[0].map(normaliseHeader)
      const unknownCount = headers.filter(h => h === null).length
      if (unknownCount === parsed[0].length) {
        toast.error('No recognisable column headers found. Download the sample template.')
        return
      }

      const mapped = parsed.slice(1).map((cols, i) => {
        const obj = {}
        headers.forEach((key, idx) => {
          if (key) obj[key] = cols[idx] || ''
        })
        // Handle DATE_RECEIVED → this becomes the ticket's DATE column on the server
        // The API auto-sets DATE to current date, so we pass it separately if present
        if (obj.DATE_RECEIVED) {
          obj._date_received = obj.DATE_RECEIVED
          delete obj.DATE_RECEIVED
        }
        // If CLIENT_CONTACT_NAME was mapped but CLIENT_NAME wasn't, swap them
        if (obj.CLIENT_CONTACT_NAME && !obj.CLIENT_NAME) {
          obj.CLIENT_NAME = obj.CLIENT_CONTACT_NAME
          delete obj.CLIENT_CONTACT_NAME
        }
        const errors = validateRow(obj, i)
        return { data: obj, errors, status: errors.length ? 'error' : 'ready' }
      })

      // Filter out empty rows (all fields empty)
      const filtered = mapped.filter(r => {
        const vals = Object.values(r.data)
        return vals.some(v => v && v.toString().trim())
      })

      setRows(filtered)
    }
    if (ext === 'csv') {
      reader.readAsText(file)
    } else {
      reader.readAsArrayBuffer(file)
    }
    // reset so same file can be re-selected
    e.target.value = ''
  }

  // ── Drag & drop ───────────────────────────────────────────────────
  const handleDrop = (e) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file) {
      // Fake a change event
      const dt = new DataTransfer()
      dt.items.add(file)
      fileRef.current.files = dt.files
      handleFile({ target: { files: dt.files, value: '' } })
    }
  }

  // ── Upload valid rows ─────────────────────────────────────────────
  const handleUpload = async () => {
    const valid = rows.filter(r => r.status === 'ready')
    if (!valid.length) return
    setUploading(true)

    let success = 0
    let fail = 0

    const updated = [...rows]

    for (let i = 0; i < updated.length; i++) {
      if (updated[i].status !== 'ready') continue
      try {
        await tickets.create(updated[i].data)
        updated[i] = { ...updated[i], status: 'success' }
        success++
      } catch (err) {
        updated[i] = { ...updated[i], status: 'failed', errors: [err?.response?.data?.error || 'Server error'] }
        fail++
      }
      setRows([...updated])
    }

    setUploading(false)
    setDone(true)
    if (fail === 0) toast.success(`All ${success} ticket(s) created!`)
    else toast.error(`${success} created, ${fail} failed. Check the table for details.`)
  }

  const validCount   = rows.filter(r => r.status === 'ready').length
  const errorCount   = rows.filter(r => r.status === 'error').length
  const successCount = rows.filter(r => r.status === 'success').length
  const failedCount  = rows.filter(r => r.status === 'failed').length

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <button className="btn btn-ghost btn-icon" onClick={() => navigate('/')}>
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--gray-900)' }}>Bulk Upload Tickets</h1>
          <p style={{ fontSize: 13, color: 'var(--gray-400)', marginTop: 2 }}>Upload a CSV file to create multiple tickets at once</p>
        </div>
      </div>

      {/* Drop zone */}
      {!rows.length && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-body">
            <div
              onDragOver={e => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileRef.current.click()}
              style={{
                border: '2px dashed var(--gray-200)',
                borderRadius: 10,
                padding: '48px 24px',
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'border-color .2s',
              }}
              onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary)'}
              onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--gray-200)'}
            >
              <FileSpreadsheet size={40} style={{ color: 'var(--primary)', margin: '0 auto 12px' }} />
              <p style={{ fontWeight: 600, color: 'var(--gray-700)', marginBottom: 4 }}>
                Drop your CSV or Excel file here or click to browse
              </p>
              <p style={{ fontSize: 12, color: 'var(--gray-400)' }}>Accepts .csv, .xlsx, .xls files</p>
              <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }} onChange={handleFile} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
              <button className="btn btn-outline" style={{ fontSize: 13 }} onClick={downloadSample}>
                <Download size={14} /> Download Sample Template
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview table */}
      {rows.length > 0 && (
        <>
          {/* Summary bar */}
          <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--gray-500)', marginRight: 4 }}>
              <strong style={{ color: 'var(--gray-800)' }}>{fileName}</strong> — {rows.length} row(s) detected
            </span>
            {validCount > 0 && (
              <span style={{ fontSize: 12, background: '#dcfce7', color: '#166534', padding: '2px 10px', borderRadius: 20 }}>
                {validCount} ready
              </span>
            )}
            {errorCount > 0 && (
              <span style={{ fontSize: 12, background: '#fef9c3', color: '#854d0e', padding: '2px 10px', borderRadius: 20 }}>
                {errorCount} with errors
              </span>
            )}
            {successCount > 0 && (
              <span style={{ fontSize: 12, background: '#dbeafe', color: '#1e40af', padding: '2px 10px', borderRadius: 20 }}>
                {successCount} uploaded
              </span>
            )}
            {failedCount > 0 && (
              <span style={{ fontSize: 12, background: '#fee2e2', color: '#991b1b', padding: '2px 10px', borderRadius: 20 }}>
                {failedCount} failed
              </span>
            )}
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
              <button className="btn btn-outline" style={{ fontSize: 12 }} onClick={() => { setRows([]); setFileName(''); setDone(false) }}>
                <Trash2 size={13} /> Clear
              </button>
              <button className="btn btn-outline" style={{ fontSize: 12 }} onClick={downloadSample}>
                <Download size={13} /> Template
              </button>
              {!done && validCount > 0 && (
                <button className="btn btn-primary" style={{ fontSize: 13 }} onClick={handleUpload} disabled={uploading}>
                  {uploading ? <span className="spinner" /> : <><Upload size={14} /> Upload {validCount} Ticket(s)</>}
                </button>
              )}
              {done && (
                <button className="btn btn-primary" style={{ fontSize: 13 }} onClick={() => navigate('/')}>
                  View Dashboard
                </button>
              )}
            </div>
          </div>

          <div className="card">
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: 'var(--gray-50)', borderBottom: '1px solid var(--gray-200)' }}>
                    <th style={th}>#</th>
                    <th style={th}>Status</th>
                    <th style={th}>Client Name</th>
                    <th style={th}>Machine Model</th>
                    <th style={th}>Concern</th>
                    <th style={th}>Branch</th>
                    <th style={th}>Support Level</th>
                    <th style={th}>FSE</th>
                    <th style={th}>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr
                      key={i}
                      style={{
                        borderBottom: '1px solid var(--gray-100)',
                        background: row.status === 'success' ? '#f0fdf4'
                          : row.status === 'error' || row.status === 'failed' ? '#fff7ed'
                          : undefined
                      }}
                    >
                      <td style={td}>{i + 1}</td>
                      <td style={td}>
                        {row.status === 'ready'   && <span title="Ready to upload"  style={badge('green')}><CheckCircle size={13} /> Ready</span>}
                        {row.status === 'error'   && <span title={row.errors.join(', ')} style={badge('yellow')}><AlertCircle size={13} /> Error</span>}
                        {row.status === 'success' && <span style={badge('blue')}><CheckCircle size={13} /> Uploaded</span>}
                        {row.status === 'failed'  && <span title={row.errors.join(', ')} style={badge('red')}><XCircle size={13} /> Failed</span>}
                        {(row.status === 'error' || row.status === 'failed') && (
                          <div style={{ fontSize: 11, color: '#b45309', marginTop: 2 }}>
                            {row.errors.join(' · ')}
                          </div>
                        )}
                      </td>
                      <td style={td}>{row.data.CLIENT_NAME || <em style={{ color: 'var(--gray-300)' }}>—</em>}</td>
                      <td style={td}>{row.data.MACHINE_MODEL || <em style={{ color: 'var(--gray-300)' }}>—</em>}</td>
                      <td style={{ ...td, maxWidth: 180, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {row.data.MACHINE_CONCERN || <em style={{ color: 'var(--gray-300)' }}>—</em>}
                      </td>
                      <td style={td}>{row.data.BRANCH || <em style={{ color: 'var(--gray-300)' }}>—</em>}</td>
                      <td style={td}>{row.data.SUPPORT_LEVEL || <em style={{ color: 'var(--gray-300)' }}>—</em>}</td>
                      <td style={td}>{row.data.FSE_NAME || <em style={{ color: 'var(--gray-300)' }}>—</em>}</td>
                      <td style={{ ...td, maxWidth: 160, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {row.data.NOTE || <em style={{ color: 'var(--gray-300)' }}>—</em>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const th = {
  padding: '10px 14px',
  textAlign: 'left',
  fontWeight: 600,
  color: 'var(--gray-600)',
  fontSize: 12,
  whiteSpace: 'nowrap',
}

const td = {
  padding: '9px 14px',
  color: 'var(--gray-700)',
  verticalAlign: 'top',
}

const badge = (color) => {
  const map = {
    green:  { background: '#dcfce7', color: '#15803d' },
    yellow: { background: '#fef9c3', color: '#854d0e' },
    blue:   { background: '#dbeafe', color: '#1d4ed8' },
    red:    { background: '#fee2e2', color: '#b91c1c' },
  }
  return {
    display: 'inline-flex', alignItems: 'center', gap: 4,
    fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20,
    ...map[color],
  }
}
