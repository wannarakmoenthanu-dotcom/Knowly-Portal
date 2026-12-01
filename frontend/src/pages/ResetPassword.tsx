import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import { IconInput } from '../components/fields'
import { Icon } from '../components/Icon'
import { useToast } from '../components/overlays'
import { Alert, Button } from '../components/ui'
import { api } from '../lib/api'
import { validatePassword } from '../lib/validate'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const toast = useToast()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string | null; confirm?: string | null }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next = { password: validatePassword(password), confirm: !confirm ? 'กรุณายืนยันรหัสผ่าน' : confirm !== password ? 'รหัสผ่านทั้งสองช่องไม่ตรงกัน' : null }
    setErrors(next)
    setFormError(null)
    if (next.password || next.confirm) return
    setLoading(true)
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password } })
      toast('ตั้งรหัสผ่านใหม่แล้ว กรุณาเข้าสู่ระบบ')
      navigate('/login', { replace: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ตั้งรหัสผ่านไม่สำเร็จ')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout chip="กู้คืนบัญชี" title="ตั้งรหัสผ่านใหม่" desc="กำหนดรหัสผ่านใหม่สำหรับบัญชีของคุณ">
      {!token ? (
        <>
          <Alert>ลิงก์ไม่ถูกต้อง กรุณาขอลิงก์ตั้งรหัสผ่านใหม่อีกครั้ง</Alert>
          <Link to="/forgot-password" className="button button-secondary login-submit">ขอลิงก์ใหม่</Link>
        </>
      ) : (
        <>
          {formError && <Alert onClose={() => setFormError(null)}>{formError}</Alert>}
          <form onSubmit={submit} noValidate>
            <IconInput id="rp-password" label="รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)" icon="lock" type="password" autoComplete="new-password"
              value={password} error={errors.password} onChange={v => { setPassword(v); setErrors(e => ({ ...e, password: null })) }} />
            <IconInput id="rp-confirm" label="ยืนยันรหัสผ่านใหม่" icon="lock" type="password" autoComplete="new-password"
              value={confirm} error={errors.confirm} onChange={v => { setConfirm(v); setErrors(e => ({ ...e, confirm: null })) }} />
            <Button type="submit" className="login-submit" loading={loading}>
              {loading ? 'กำลังบันทึก...' : <>บันทึกรหัสผ่านใหม่ <Icon name="check" size={17} /></>}
            </Button>
          </form>
          <p className="login-help"><Link to="/login">กลับไปหน้าเข้าสู่ระบบ</Link></p>
        </>
      )}
    </AuthLayout>
  )
}
