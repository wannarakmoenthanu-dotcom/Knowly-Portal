import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import { IconInput } from '../components/fields'
import { Icon } from '../components/Icon'
import { Alert, Button } from '../components/ui'
import { useAuth } from '../lib/auth'
import { validateEmail } from '../lib/validate'

export default function Login() {
  const { login } = useAuth()
  const location = useLocation()
  const registered = (location.state as { registered?: boolean } | null)?.registered
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next = { email: validateEmail(email), password: password ? null : 'กรุณากรอกรหัสผ่าน' }
    setErrors(next)
    setFormError(null)
    if (next.email || next.password) return
    setLoading(true)
    try {
      await login(email, password, remember)
      // GuestOnly จะพากลับไปหน้าที่ตั้งใจจะเข้า (หรือหน้าหลัก) เอง
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout chip="ยินดีต้อนรับกลับมา" title="เข้าสู่ระบบ" desc="กรอกข้อมูลบัญชีองค์กรของคุณเพื่อดำเนินการต่อ">
      {registered && !formError && <Alert tone="success">สมัครสมาชิกสำเร็จ กรุณาเข้าสู่ระบบ</Alert>}
      {formError && <Alert onClose={() => setFormError(null)}>{formError}</Alert>}
      <form onSubmit={submit} noValidate>
        <IconInput id="login-email" label="อีเมล" icon="mail" type="email" autoComplete="email" placeholder="name@company.com"
          value={email} error={errors.email} onChange={v => { setEmail(v); setErrors(e => ({ ...e, email: null })) }} />
        <IconInput id="login-password" label="รหัสผ่าน" icon="lock" type="password" autoComplete="current-password" placeholder="••••••••"
          value={password} error={errors.password} onChange={v => { setPassword(v); setErrors(e => ({ ...e, password: null })) }} />
        <div className="login-options">
          <label><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /><span>จดจำฉันไว้ในระบบ</span></label>
          <Link to="/forgot-password">ลืมรหัสผ่าน?</Link>
        </div>
        <Button type="submit" className="login-submit" loading={loading}>
          {loading ? 'กำลังเข้าสู่ระบบ...' : <>เข้าสู่ระบบ <Icon name="arrow" size={18} /></>}
        </Button>
      </form>
      <p className="login-help">ยังไม่มีบัญชี? <Link to="/register">สมัครสมาชิก</Link></p>
    </AuthLayout>
  )
}
