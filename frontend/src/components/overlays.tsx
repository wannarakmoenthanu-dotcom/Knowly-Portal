import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Icon } from './Icon'
import { Button } from './ui'

// ---------- Modal ----------
export function Modal({ title, onClose, children, footer, width = 480 }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="overlay dialog-overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={{ width: `min(${width}px, calc(100vw - 32px))` }}>
        <div className="modal-head"><h2>{title}</h2><button onClick={onClose} aria-label="ปิด"><Icon name="close" /></button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  )
}

// ---------- Confirm dialog (ใช้กับการลบ) ----------
export function ConfirmDialog({ title, children, confirmLabel = 'ยืนยัน', danger = true, loading = false, onConfirm, onCancel }: {
  title: string; children: ReactNode; confirmLabel?: string; danger?: boolean; loading?: boolean; onConfirm: () => void; onCancel: () => void
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !loading) onCancel() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onCancel, loading])
  return (
    <div className="overlay dialog-overlay" onMouseDown={e => e.target === e.currentTarget && !loading && onCancel()}>
      <div className="confirm-dialog" role="alertdialog" aria-modal="true" aria-label={title}>
        <span className="danger-icon"><Icon name={danger ? 'trash' : 'help'} /></span>
        <h2>{title}</h2>
        <p>{children}</p>
        <div>
          <Button variant="secondary" onClick={onCancel} disabled={loading}>ยกเลิก</Button>
          <Button variant={danger ? 'danger' : 'primary'} icon={danger ? 'trash' : 'check'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  )
}

// ---------- Toast ----------
type Toast = { id: number; tone: 'success' | 'error' | 'info'; text: string }
const ToastContext = createContext<(text: string, tone?: Toast['tone']) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const show = useCallback((text: string, tone: Toast['tone'] = 'success') => {
    const id = Date.now() + Math.random()
    setToasts(t => [...t, { id, tone, text }])
    window.setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4000)
  }, [])
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            <Icon name={t.tone === 'success' ? 'check' : t.tone === 'error' ? 'alert' : 'help'} size={17} />
            <span>{t.text}</span>
            <button onClick={() => setToasts(all => all.filter(x => x.id !== t.id))} aria-label="ปิด"><Icon name="close" size={14} /></button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
