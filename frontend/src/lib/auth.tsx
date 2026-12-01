import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { api, UNAUTHORIZED_EVENT } from './api'
import { Spinner } from '../components/ui'

// สถานะการเข้าสู่ระบบ: ใช้ session cookie (HttpOnly) ที่ Backend ตั้งให้
// หน้าเว็บไม่เก็บรหัสผ่านหรือ token เอง

export type Role = 'user' | 'admin'
export type User = { id: number; name: string; email: string; role: Role }

type AuthState = {
  user: User | null
  ready: boolean
  setUser: (u: User | null) => void
  login: (email: string, password: string, remember: boolean) => Promise<User>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)

  // เปิดเว็บครั้งแรก: ตรวจว่ายังมี session อยู่หรือไม่
  useEffect(() => {
    api<{ user: User }>('/auth/me')
      .then(r => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setReady(true))
  }, [])

  // session หมดอายุระหว่างใช้งาน → กลับไปหน้าเข้าสู่ระบบ
  useEffect(() => {
    const onUnauthorized = () => setUser(null)
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [])

  const login = useCallback(async (email: string, password: string, remember: boolean) => {
    const res = await api<{ user: User }>('/auth/login', { method: 'POST', body: { email: email.trim(), password, remember } })
    setUser(res.user)
    return res.user
  }, [])

  const logout = useCallback(async () => {
    try { await api('/auth/logout', { method: 'POST' }) } catch { /* ออกจากระบบฝั่งหน้าเว็บต่อไปแม้ API ล้มเหลว */ }
    setUser(null)
  }, [])

  return <AuthContext.Provider value={{ user, ready, setUser, login, logout }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth ต้องใช้ภายใน <AuthProvider>')
  return ctx
}

export const roleLabel = (role?: Role) => (role === 'admin' ? 'ผู้ดูแลระบบ' : 'พนักงาน')

function FullPageLoading() {
  return <div className="full-loading"><Spinner /> กำลังโหลด...</div>
}

// หน้าที่ต้องเข้าสู่ระบบก่อน
export function RequireAuth() {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return <FullPageLoading />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <Outlet />
}

// หน้าเฉพาะผู้ดูแลระบบ
export function RequireAdmin() {
  const { user } = useAuth()
  if (user?.role !== 'admin') return <Navigate to="/" replace />
  return <Outlet />
}

// หน้า Login/Register: ถ้าเข้าสู่ระบบแล้วให้ไปหน้าหลัก
export function GuestOnly() {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return <FullPageLoading />
  if (user) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from.startsWith('/') && !from.startsWith('//') ? from : '/'} replace />
  }
  return <Outlet />
}
