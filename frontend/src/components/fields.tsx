import { useState, type ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

// ช่องกรอกพร้อมไอคอนและข้อความแจ้งข้อผิดพลาด (ใช้ในฟอร์มทั้งระบบ)
export function IconInput({ id, label, icon, type = 'text', value, onChange, error, placeholder, autoComplete, maxLength }: {
  id: string; label: string; icon: IconName; type?: string; value: string; onChange: (v: string) => void
  error?: string | null; placeholder?: string; autoComplete?: string; maxLength?: number
}) {
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <div className={`input-with-icon ${error ? 'invalid' : ''}`}>
        <Icon name={icon} size={18} />
        <input id={id} type={isPassword && show ? 'text' : type} value={value} onChange={e => onChange(e.target.value)}
          placeholder={placeholder} autoComplete={autoComplete} maxLength={maxLength}
          aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} />
        {isPassword && (
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}><Icon name="eye" size={18} /></button>
        )}
      </div>
      {error && <small className="field-error" id={`${id}-err`}>{error}</small>}
    </label>
  )
}

export function Field({ id, label, required, error, hint, children, full }: {
  id: string; label: string; required?: boolean; error?: string | null; hint?: ReactNode; children: ReactNode; full?: boolean
}) {
  return (
    <div className={`field ${full ? 'full' : ''} ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}><span>{label} {required && <b>*</b>}</span></label>
      {children}
      {error ? <small className="field-error" id={`${id}-err`}>{error}</small> : hint && <small>{hint}</small>}
    </div>
  )
}
