import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import { IconInput } from '../components/fields'
import { Icon } from '../components/Icon'
import { Alert, Button } from '../components/ui'
import { api } from '../lib/api'
import { validateEmail } from '../lib/validate'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const err = validateEmail(email)
    setError(err)
    setFormError(null)
    if (err) return
    setLoading(true)
    try {
      await api('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } })
      setSent(true)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ส่งคำขอไม่สำเร็จ')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout chip="กู้คืนบัญชี" title="ลืมรหัสผ่าน" desc="กรอกอีเมลที่ใช้สมัคร ระบบจะส่งขั้นตอนการตั้งรหัสผ่านใหม่ให้คุณ">
      {sent ? (
        <>
          {/* ข้อความเดียวกันเสมอ ไม่บอกว่าอีเมลนี้มีในระบบหรือไม่ เพื่อความปลอดภัย */}
          <Alert tone="success">หากอีเมลนี้มีอยู่ในระบบ คุณจะได้รับขั้นตอนการตั้งรหัสผ่านใหม่ทางอีเมล</Alert>
          <Link to="/login" className="button button-secondary login-submit">กลับไปหน้าเข้าสู่ระบบ</Link>
        </>
      ) : (
        <>
          {formError && <Alert onClose={() => setFormError(null)}>{formError}</Alert>}
          <form onSubmit={submit} noValidate>
            <IconInput id="forgot-email" label="อีเมล" icon="mail" type="email" autoComplete="email" placeholder="name@company.com"
              value={email} error={error} onChange={v => { setEmail(v); setError(null) }} />
            <Button type="submit" className="login-submit" loading={loading}>
              {loading ? 'กำลังส่ง...' : <>ส่งลิงก์ตั้งรหัสผ่านใหม่ <Icon name="send" size={17} /></>}
            </Button>
          </form>
          <p className="login-help">จำรหัสผ่านได้แล้ว? <Link to="/login">เข้าสู่ระบบ</Link></p>
        </>
      )}
    </AuthLayout>
  )
}
