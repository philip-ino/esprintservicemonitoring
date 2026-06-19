import { useState, useEffect } from 'react'
import { branchManagers } from '../api'
import toast from 'react-hot-toast'
import { Plus, Users, X, Building2, User, KeyRound } from 'lucide-react'

const BRANCHES = ["BACOLOD","CABANATUAN","CAMSUR","CAVITE","CDO","CEBU","DAVAO","GENSAN","ILO-ILO","ISABELA","MANILA","PAGADIAN","PALAWAN","PANGSINAN","TACLOBAN","ZAMBOANGA"]

const EMPTY = { branch: '', username: '', fullname: '', password: '' }

export default function BranchManagerPage() {
  const [managers, setManagers] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)

  const fetch = () => {
    setLoading(true)
    branchManagers.list()
      .then(r => setManagers(r.data))
      .catch(() => toast.error('Failed to load managers'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetch() }, [])

  const set = (field) => (e) => setForm(f => ({ ...f, [field]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await branchManagers.create(form)
      toast.success('Branch manager created!')
      setShowModal(false)
      setForm(EMPTY)
      fetch()
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to create manager')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700 }}>Branch Managers</h1>
          <p style={{ fontSize: 13, color: 'var(--gray-400)', marginTop: 2 }}>Manage branch manager accounts</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={15} /> Add Manager
        </button>
      </div>

      {loading ? (
        <div className="loading-center"><div className="spinner" /></div>
      ) : managers.length === 0 ? (
        <div className="empty-state">
          <Users size={40} />
          <p>No branch managers yet</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {managers.map(m => (
            <div key={m.id} className="card">
              <div className="card-body">
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <div style={{
                    width: 44, height: 44, borderRadius: 10,
                    background: 'var(--primary-light)', color: 'var(--primary)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 700, fontSize: 16, flexShrink: 0
                  }}>
                    {m.fullname.charAt(0)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, color: 'var(--gray-900)' }}>{m.fullname}</div>
                    <div style={{ fontSize: 12, color: 'var(--gray-400)', marginTop: 2 }}>@{m.username}</div>
                    <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
                      <span style={{
                        background: 'var(--primary-light)', color: 'var(--primary-dark)',
                        borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 600,
                        display: 'inline-flex', alignItems: 'center', gap: 4
                      }}>
                        <Building2 size={10} /> {m.branch}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--gray-400)', marginTop: 6 }}>
                      Created: {new Date(m.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowModal(false)}>
          <div className="modal">
            <div className="modal-header">
              <h3>Add Branch Manager</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label"><Building2 size={12} style={{ display: 'inline', marginRight: 5 }} />Branch *</label>
                  <select className="form-control" value={form.branch} onChange={set('branch')} required>
                    <option value="">Select Branch</option>
                    {BRANCHES.map(b => <option key={b}>{b}</option>)}
                  </select>
                </div>

                <div className="form-row cols-2">
                  <div className="form-group">
                    <label className="form-label"><User size={12} style={{ display: 'inline', marginRight: 5 }} />Username *</label>
                    <input className="form-control" value={form.username} onChange={set('username')} required placeholder="Login username" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Full Name *</label>
                    <input className="form-control" value={form.fullname} onChange={set('fullname')} required placeholder="Display name" />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label"><KeyRound size={12} style={{ display: 'inline', marginRight: 5 }} />Password *</label>
                  <input className="form-control" type="password" value={form.password} onChange={set('password')} required placeholder="Set a strong password" />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-success" disabled={saving}>
                  {saving ? <span className="spinner" /> : <><Plus size={14} /> Create Manager</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
