import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Field } from '../components/fields'
import { useToast } from '../components/overlays'
import { Alert, Avatar, Badge, Button, PageHeader } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { roleLabel, useAuth } from '../lib/auth'
import { validateName, validatePassword } from '../lib/validate'

export default function Profile() {
  const { user, setUser } = useAuth()
  const toast = useToast()

  const [name, setName] = useState(user?.name ?? '')
  const [nameError, setNameError] = useState<string | null>(null)
  const [savingName, setSavingName] = useState(false)
  useEffect(() => setName(user?.name ?? ''), [user?.name])

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [pwErrors, setPwErrors] = useState<Partial<Record<keyof typeof pw, string | null>>>({})
  const [pwFormError, setPwFormError] = useState<string | null>(null)
  const [savingPw, setSavingPw] = useState(false)

  async function saveProfile(e: FormEvent) {
    e.preventDefault()
    const err = validateName(name)
    setNameError(err)
    if (err) return
    setSavingName(true)
    try {
      const res = await api<{ user: NonNullable<typeof user> }>('/me', { method: 'PATCH', body: { name: name.trim() } })
      setUser(res.user)
      toast('บันทึกข้อมูลแล้ว')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'error')
    } finally {
      setSavingName(false)
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault()
    const next = {
      current: pw.current ? null : 'กรุณากรอกรหัสผ่านปัจจุบัน',
      next: validatePassword(pw.next) ?? (pw.next === pw.current ? 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม' : null),
      confirm: !pw.confirm ? 'กรุณายืนยันรหัสผ่านใหม่' : pw.confirm !== pw.next ? 'รหัสผ่านทั้งสองช่องไม่ตรงกัน' : null,
    }
    setPwErrors(next)
    setPwFormError(null)
    if (Object.values(next).some(Boolean)) return
    setSavingPw(true)
    try {
      await api('/me/password', { method: 'POST', body: { currentPassword: pw.current, newPassword: pw.next } })
      setPw({ current: '', next: '', confirm: '' })
      toast('เปลี่ยนรหัสผ่านแล้ว')
    } catch (err) {
      if (err instanceof ApiError && err.fields) setPwErrors(err.fields)
      setPwFormError(err instanceof Error ? err.message : 'เปลี่ยนรหัสผ่านไม่สำเร็จ')
    } finally {
      setSavingPw(false)
    }
  }

  const setPwField = (k: keyof typeof pw) => (e: ChangeEvent<HTMLInputElement>) => { setPw(p => ({ ...p, [k]: e.target.value })); setPwErrors(x => ({ ...x, [k]: null })) }

  return (
    <div className="page">
      <PageHeader eyebrow="SETTINGS" title="บัญชีของฉัน" desc="จัดการข้อมูลส่วนตัวและความปลอดภัยของบัญชี" />
      <div className="settings-layout">
        <section className="card profile-card">
          <Avatar name={user?.name} size="lg" />
          <strong>{user?.name ?? '—'}</strong>
          <p>{user?.email ?? '—'}</p>
          {user && <Badge tone="green">{roleLabel(user.role)}</Badge>}
        </section>
        <div className="settings-forms">
          <form className="card form-card" onSubmit={saveProfile} noValidate>
            <div className="section-title"><span>1</span><div><h2>ข้อมูลส่วนตัว</h2><p>ชื่อที่แสดงในระบบ</p></div></div>
            <div className="form-grid">
              <Field id="p-name" label="ชื่อ-นามสกุล" required error={nameError} full>
                <input id="p-name" value={name} maxLength={100} disabled={!user} onChange={e => { setName(e.target.value); setNameError(null) }} aria-invalid={!!nameError} />
              </Field>
              <Field id="p-email" label="อีเมล" hint="อีเมลใช้เข้าสู่ระบบ แก้ไขได้โดยผู้ดูแลระบบ" full>
                <input id="p-email" value={user?.email ?? ''} disabled readOnly />
              </Field>
            </div>
            <div className="form-actions"><Button type="submit" icon="check" loading={savingName} disabled={!user || name.trim() === user?.name}>บันทึกข้อมูล</Button></div>
          </form>

          <form className="card form-card" onSubmit={changePassword} noValidate>
            <div className="section-title"><span>2</span><div><h2>เปลี่ยนรหัสผ่าน</h2><p>อย่างน้อย 8 ตัวอักษร มีทั้งตัวอักษรและตัวเลข</p></div></div>
            {pwFormError && <Alert onClose={() => setPwFormError(null)}>{pwFormError}</Alert>}
            <div className="form-grid">
              <Field id="pw-current" label="รหัสผ่านปัจจุบัน" required error={pwErrors.current} full>
                <input id="pw-current" type="password" autoComplete="current-password" value={pw.current} onChange={setPwField('current')} disabled={!user} />
              </Field>
              <Field id="pw-next" label="รหัสผ่านใหม่" required error={pwErrors.next}>
                <input id="pw-next" type="password" autoComplete="new-password" value={pw.next} onChange={setPwField('next')} disabled={!user} />
              </Field>
              <Field id="pw-confirm" label="ยืนยันรหัสผ่านใหม่" required error={pwErrors.confirm}>
                <input id="pw-confirm" type="password" autoComplete="new-password" value={pw.confirm} onChange={setPwField('confirm')} disabled={!user} />
              </Field>
            </div>
            <div className="form-actions"><Button type="submit" icon="lock" loading={savingPw} disabled={!user}>เปลี่ยนรหัสผ่าน</Button></div>
          </form>
        </div>
      </div>
    </div>
  )
}
