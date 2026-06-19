import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from './AuthContext'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import TicketFormPage from './pages/TicketFormPage'
import TicketNotePage from './pages/TicketNotePage'
import BranchManagerPage from './pages/BranchManagerPage'
import BulkUploadPage from './pages/BulkUploadPage'

function PrivateRoute({ children, adminOnly = false }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (!user) return <Navigate to="/login" replace />
  if (adminOnly && user.role !== 'ADMIN') return <Navigate to="/" replace />
  return children
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (user) return <Navigate to="/" replace />
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{ duration: 3000 }} />
        <Routes>
          <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
          <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
            <Route index element={<DashboardPage />} />
            <Route path="tickets/new" element={<PrivateRoute adminOnly><TicketFormPage /></PrivateRoute>} />
            <Route path="tickets/:id/edit" element={<TicketFormPage />} />
            <Route path="tickets/:id/notes" element={<TicketNotePage />} />
            <Route path="branch-managers" element={<PrivateRoute adminOnly><BranchManagerPage /></PrivateRoute>} />
            <Route path="tickets/bulk-upload" element={<PrivateRoute adminOnly><BulkUploadPage /></PrivateRoute>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
