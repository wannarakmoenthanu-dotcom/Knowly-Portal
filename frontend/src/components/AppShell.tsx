import { useEffect, useRef, useState, type FormEvent } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon, type IconName } from './Icon'
import { Avatar, Badge, Button, EmptyState, Logo, Robot } from './ui'
import { roleLabel, useAuth } from '../lib/auth'

type NavEntry = { to: string; label: string; icon: IconName; end?: boolean; badge?: string }

const mainNav: NavEntry[] = [
  { to: '/', label: 'หน้าหลัก', icon: 'home', end: true },
  { to: '/chat', label: 'ถามกับ AI', icon: 'sparkle', badge: 'AI' },
]
const documentSub = [
  { to: '/documents', label: 'คลังเอกสาร', end: true },
  { to: '/documents/request', label: 'แบบฟอร์มขอเอกสาร' },
]
const adminNav: NavEntry[] = [
  { to: '/admin', label: 'Admin Dashboard', icon: 'chart', end: true },
  { to: '/admin/upload', label: 'อัปโหลดเอกสาร', icon: 'upload' },
  { to: '/admin/documents', label: 'จัดการเอกสาร', icon: 'folder' },
  { to: '/admin/users', label: 'จัดการผู้ใช้งาน', icon: 'users' },
]

// ปิด dropdown เมื่อคลิกนอกกรอบ
function useClickOutside(onOutside: () => void, active: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!active) return
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onOutside() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onOutside() }
    document.addEventListener('mousedown', handler)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', handler); document.removeEventListener('keydown', esc) }
  }, [active, onOutside])
  return ref
}

export default function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [panel, setPanel] = useState<'none' | 'notifications' | 'profile'>('none')
  const [query, setQuery] = useState('')
  const closePanel = () => setPanel('none')
  const notifRef = useClickOutside(closePanel, panel === 'notifications')
  const profileRef = useClickOutside(closePanel, panel === 'profile')
  const searchRef = useRef<HTMLInputElement>(null)

  // ปิดเมนูมือถือ/dropdown เมื่อเปลี่ยนหน้า
  useEffect(() => { setMenuOpen(false); setPanel('none') }, [location.pathname])

  // ⌘K / Ctrl+K เพื่อโฟกัสช่องค้นหา
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function submitSearch(e: FormEvent) {
    e.preventDefault()
    const q = query.trim()
    if (q) navigate(`/documents?q=${encodeURIComponent(q)}`)
  }

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  // เมนูการจัดการแสดงเฉพาะผู้ดูแลระบบ (Backend ตรวจสิทธิ์ซ้ำทุกคำขอ)
  const showAdmin = user?.role === 'admin'
  const displayName = user?.name ?? ''
  const docsActive = location.pathname.startsWith('/documents')

  return (
    <div className={`app-shell ${menuOpen ? 'menu-open' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label="เปิดเมนู" aria-expanded={menuOpen}><Icon name="menu" /></button>
          <Logo />
          <div><strong>Knowly</strong><span>AI Knowledge Portal</span></div>
        </div>
        <form className="global-search" onSubmit={submitSearch} role="search">
          <Icon name="search" />
          <input ref={searchRef} aria-label="ค้นหา" placeholder="ค้นหาเอกสาร คำถาม หรือหัวข้อที่ต้องการ..." value={query} onChange={e => setQuery(e.target.value)} maxLength={200} />
          <kbd>⌘ K</kbd>
        </form>
        <div className="header-actions">
          <div className="dropdown-wrap" ref={notifRef}>
            <Button variant="icon" icon="bell" title="การแจ้งเตือน" onClick={() => setPanel(panel === 'notifications' ? 'none' : 'notifications')} />
            {panel === 'notifications' && (
              <div className="dropdown notification-panel">
                <div className="dropdown-head"><strong>การแจ้งเตือน</strong><button onClick={closePanel} aria-label="ปิด"><Icon name="close" size={17} /></button></div>
                <EmptyState icon="bell" title="ยังไม่มีการแจ้งเตือน" desc="เมื่อมีเอกสารใหม่หรือมีการอัปเดตจากระบบ จะแสดงที่นี่" />
              </div>
            )}
          </div>
          <div className="header-divider" />
          <div className="dropdown-wrap" ref={profileRef}>
            <button className="user-trigger" onClick={() => setPanel(panel === 'profile' ? 'none' : 'profile')} aria-expanded={panel === 'profile'}>
              <Avatar name={user?.name} />
              <span><strong>{displayName}</strong><small>{roleLabel(user?.role)}</small></span>
              <Icon name="chevron" size={16} />
            </button>
            {panel === 'profile' && (
              <div className="dropdown profile-panel">
                <div className="profile-summary">
                  <Avatar name={user?.name} size="lg" />
                  <div><strong>{displayName}</strong><p>{user?.email}</p><Badge tone="green">{roleLabel(user?.role)}</Badge></div>
                </div>
                <div className="dropdown-links">
                  <button onClick={() => navigate('/profile')}><Icon name="user" size={18} />บัญชีของฉัน</button>
                  <button onClick={() => navigate('/history')}><Icon name="history" size={18} />ประวัติการสนทนา</button>
                </div>
                <button className="logout-link" onClick={handleLogout}><Icon name="logout" size={18} />ออกจากระบบ</button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
      <aside className="sidebar" aria-label="เมนูหลัก">
        <nav>
          <span className="nav-label">เมนูหลัก</span>
          {mainNav.map(item => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Icon name={item.icon} /><span>{item.label}</span>{item.badge && <Badge tone="cream">{item.badge}</Badge>}
            </NavLink>
          ))}
          <div className="nav-group">
            <NavLink to="/documents" end className={`nav-item ${docsActive ? 'parent-active' : ''}`}>
              <Icon name="file" /><span>เอกสาร</span><Icon name="chevron" size={16} />
            </NavLink>
            <div className="document-subnav">
              {documentSub.map(s => (
                <NavLink key={s.to} to={s.to} end={s.end} className={({ isActive }) => `nav-sub ${isActive ? 'active' : ''}`}><span />{s.label}</NavLink>
              ))}
            </div>
          </div>
          <NavLink to="/history" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <Icon name="history" /><span>ประวัติการสนทนา</span>
          </NavLink>

          {showAdmin && <>
            <span className="nav-label nav-section">การจัดการ</span>
            {adminNav.map(item => (
              <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <Icon name={item.icon} /><span>{item.label}</span>
              </NavLink>
            ))}
          </>}
        </nav>
        <div className="side-help">
          <div className="mini-bot"><Robot compact /></div>
          <strong>ต้องการความช่วยเหลือ?</strong>
          <p>ลองถาม AI เกี่ยวกับนโยบายหรือขั้นตอนการทำงานได้เลย</p>
          <button onClick={() => navigate('/chat')}>ไปที่หน้าถาม AI <Icon name="arrow" size={14} /></button>
        </div>
        <button className="side-profile" onClick={() => navigate('/profile')}>
          <Avatar name={user?.name} />
          <span><strong>{displayName}</strong><small>{roleLabel(user?.role)}</small></span>
          <Icon name="more" size={18} />
        </button>
      </aside>

      <main className="main-content"><Outlet /></main>
    </div>
  )
}
