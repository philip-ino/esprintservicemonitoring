import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import toast from 'react-hot-toast'
import {
  LayoutDashboard, TicketPlus, Users, LogOut,
  Activity, Menu, X, Upload
} from 'lucide-react'
import { useState } from 'react'

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const handleLogout = async () => {
    await logout()
    toast.success('Logged out')
    navigate('/login')
  }

  const initials = (user?.fullname || user?.username || 'U')
    .split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

  const navItems = [
    { to: '/', icon: <LayoutDashboard size={16} />, label: 'Dashboard', end: true },
    ...(user?.role === 'ADMIN' ? [
      { to: '/tickets/new', icon: <TicketPlus size={16} />, label: 'Create Ticket' },
      { to: '/tickets/bulk-upload', icon: <Upload size={16} />, label: 'Bulk Upload' },
      { to: '/branch-managers', icon: <Users size={16} />, label: 'Branch Managers' },
    ] : []),
  ]

  return (
    <div className="layout">
      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 99 }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-logo">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 34, height: 34, background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
              borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0
            }}>
              <Activity size={18} color="white" />
            </div>
            <div>
              <h1>Service Monitoring</h1>
              <p>Support Management</p>
            </div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Navigation</div>
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-user-avatar">{initials}</div>
            <div className="sidebar-user-info">
              <div className="sidebar-user-name">{user?.fullname || user?.username}</div>
              <div className="sidebar-user-role">{user?.role}</div>
            </div>
          </div>
          <button
            className="nav-link"
            style={{ marginTop: 8, color: '#fca5a5' }}
            onClick={handleLogout}
          >
            <LogOut size={15} /> Logout
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="main-wrapper">
        <header className="topbar">
          <button
            className="btn btn-ghost btn-icon"
            style={{ display: 'none' }}
            id="menu-toggle"
            onClick={() => setSidebarOpen(o => !o)}
          >
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <div className="topbar-title">
            {user?.role === 'BRANCH_MANAGER'
              ? `${user.branch} Branch`
              : 'All Branches'}
          </div>

          <div className="topbar-actions">
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              fontSize: 13, color: 'var(--gray-500)'
            }}>
              <span style={{
                width: 8, height: 8, borderRadius: '50%',
                background: 'var(--success)', display: 'inline-block'
              }} />
              Online
            </span>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>

      <style>{`
        @media (max-width: 768px) {
          #menu-toggle { display: flex !important; }
        }
      `}</style>
    </div>
  )
}
