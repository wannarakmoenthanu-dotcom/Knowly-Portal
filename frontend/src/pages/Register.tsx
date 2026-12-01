import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import { IconInput } from '../components/fields'
import { Icon } from '../components/Icon'
import { Alert, Button } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { validateEmail, validateName, validatePassword } from '../lib/validate'

type Errors = Partial<Record<'name' | 'email' | 'password' | 'confirm', string | null>>

export default function Register() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const set = (key: keyof typeof form) => (v: string) => { setForm(f => ({ ...f, [key]: v })); setErrors(e => ({ ...e, [key]: null })) }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: Errors = {
      name: validateName(form.name),
      email: validateEmail(form.email),
      password: validatePassword(form.password),
      confirm: !form.confirm ? 'กรุณายืนยันรหัสผ่าน' : form.confirm !== form.password ? 'รหัสผ่านทั้งสองช่องไม่ตรงกัน' : null,
    }
    setErrors(next)
    setFormError(null)
    if (Object.values(next).some(Boolean)) return
    setLoading(true)
    try {
      await api('/auth/register', { method: 'POST', body: { name: form.name.trim(), email: form.email.trim(), password: form.password } })
      navigate('/login', { state: { registered: true } })
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields)
      setFormError(err instanceof Error ? err.message : 'สมัครสมาชิกไม่สำเร็จ')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout chip="เริ่มต้นใช้งาน" title="สมัครสมาชิก" desc="สร้างบัญชีเพื่อเข้าใช้งานคลังความรู้ขององค์กร">
      {formError && <Alert onClose={() => setFormError(null)}>{formError}</Alert>}
      <form onSubmit={submit} noValidate>
        <IconInput id="reg-name" label="ชื่อ-นามสกุล" icon="user" autoComplete="name" placeholder="เช่น สมชาย ใจดี" maxLength={100}
          value={form.name} error={errors.name} onChange={set('name')} />
        <IconInput id="reg-email" label="อีเมล" icon="mail" type="email" autoComplete="email" placeholder="name@company.com"
          value={form.email} error={errors.email} onChange={set('email')} />
        <IconInput id="reg-password" label="รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)" icon="lock" type="password" autoComplete="new-password"
          value={form.password} error={errors.password} onChange={set('password')} />
        <IconInput id="reg-confirm" label="ยืนยันรหัสผ่าน" icon="lock" type="password" autoComplete="new-password"
          value={form.confirm} error={errors.confirm} onChange={set('confirm')} />
        <Button type="submit" className="login-submit" loading={loading}>
          {loading ? 'กำลังสมัครสมาชิก...' : <>สมัครสมาชิก <Icon name="arrow" size={18} /></>}
        </Button>
      </form>
      <p className="login-help">มีบัญชีอยู่แล้ว? <Link to="/login">เข้าสู่ระบบ</Link></p>
    </AuthLayout>
  )
}
