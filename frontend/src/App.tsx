import { Navigate, Route, Routes } from 'react-router-dom'
import AppShell from './components/AppShell'
import { ToastProvider } from './components/overlays'
import { AuthProvider, GuestOnly, RequireAdmin, RequireAuth } from './lib/auth'
import Chat from './pages/Chat'
import ChatHistory from './pages/ChatHistory'
import DocumentRequest from './pages/DocumentRequest'
import Documents from './pages/Documents'
import ForgotPassword from './pages/ForgotPassword'
import Home from './pages/Home'
import Login from './pages/Login'
import Profile from './pages/Profile'
import Register from './pages/Register'
import ResetPassword from './pages/ResetPassword'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminDocuments from './pages/admin/AdminDocuments'
import AdminUpload from './pages/admin/AdminUpload'
import AdminUsers from './pages/admin/AdminUsers'

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          {/* หน้าสำหรับผู้ที่ยังไม่ได้เข้าสู่ระบบ */}
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
          </Route>
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* หน้าภายในระบบ: ต้องเข้าสู่ระบบ */}
          <Route element={<RequireAuth />}>
            <Route element={<AppShell />}>
              <Route index element={<Home />} />
              <Route path="chat" element={<Chat />} />
              <Route path="documents" element={<Documents />} />
              <Route path="documents/request" element={<DocumentRequest />} />
              <Route path="history" element={<ChatHistory />} />
              <Route path="profile" element={<Profile />} />

              {/* เฉพาะผู้ดูแลระบบ */}
              <Route element={<RequireAdmin />}>
                <Route path="admin" element={<AdminDashboard />} />
                <Route path="admin/upload" element={<AdminUpload />} />
                <Route path="admin/documents" element={<AdminDocuments />} />
                <Route path="admin/users" element={<AdminUsers />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  )
}
