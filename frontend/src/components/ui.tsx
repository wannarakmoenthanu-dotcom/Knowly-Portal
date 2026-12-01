import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

// องค์ประกอบพื้นฐานจากแบบ Figma Make

export function Button({ children, variant = 'primary', icon, className = '', onClick, type = 'button', disabled = false, loading = false, title }: {
  children?: ReactNode
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'icon'
  icon?: IconName
  className?: string
  onClick?: () => void
  type?: 'button' | 'submit'
  disabled?: boolean
  loading?: boolean
  title?: string
}) {
  return (
    <button className={`button button-${variant} ${className}`} onClick={onClick} type={type}
      disabled={disabled || loading} title={title} aria-label={variant === 'icon' ? title : undefined} aria-busy={loading || undefined}>
      {loading ? <Spinner /> : icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'green' | 'amber' | 'cream' | 'blue' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function initials(name?: string | null) {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  return parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : name.trim().slice(0, 2).toUpperCase()
}

export function Avatar({ name, size = 'md' }: { name?: string | null; size?: 'sm' | 'md' | 'lg' }) {
  return <span className={`avatar avatar-${size}`}>{initials(name)}</span>
}

export function Logo() {
  return <div className="brand-mark"><span>k</span><i /></div>
}

export function Robot({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`robot ${compact ? 'robot-compact' : ''}`} role="img" aria-label="มาสคอตหุ่นยนต์ Knowly">
      <div className="sprout"><i /><i /></div>
      <div className="robot-ear left" /><div className="robot-ear right" />
      <div className="robot-face"><span className="robot-eye" /><span className="robot-eye" /><span className="robot-smile" /></div>
      {!compact && <div className="robot-body"><span /></div>}
    </div>
  )
}

export function Spinner({ label }: { label?: string }) {
  return <span className="spinner" role="status" aria-label={label ?? 'กำลังโหลด'} />
}

export function EmptyState({ icon = 'file', title, desc, action }: { icon?: IconName; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name={icon} /></span>
      <strong>{title}</strong>
      {desc && <p>{desc}</p>}
      {action}
    </div>
  )
}

export function Alert({ tone = 'error', children, onClose }: { tone?: 'error' | 'success' | 'info'; children: ReactNode; onClose?: () => void }) {
  return (
    <div className={`alert alert-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name={tone === 'success' ? 'check' : tone === 'info' ? 'help' : 'alert'} size={17} />
      <span>{children}</span>
      {onClose && <button type="button" onClick={onClose} aria-label="ปิด"><Icon name="close" size={14} /></button>}
    </div>
  )
}

export function PageHeader({ eyebrow, title, desc, action }: { eyebrow?: string; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="page-header">
      <div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h1>{title}</h1>{desc && <p>{desc}</p>}</div>
      {action}
    </div>
  )
}
