import { useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { ConfirmDialog, useToast } from '../../components/overlays'
import { Avatar, Badge, Button, EmptyState, PageHeader, Spinner } from '../../components/ui'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { formatDate, formatDateTime, type AdminUser } from '../../lib/types'
import { useApi } from '../../lib/useApi'

type Pending = { user: AdminUser; change: { role?: AdminUser['role']; active?: boolean }; text: string }

export default function AdminUsers() {
  const { user: me } = useAuth()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [pending, setPending] = useState<Pending | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => { const t = window.setTimeout(() => setQ(search.trim()), 300); return () => window.clearTimeout(t) }, [search])
  const users = useApi<{ users: AdminUser[] }>(`/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`)

  async function apply() {
    if (!pending) return
    setSaving(true)
    try {
      await api(`/admin/users/${pending.user.id}`, { method: 'PATCH', body: pending.change })
      toast('อัปเดตบัญชีผู้ใช้แล้ว')
      setPending(null)
      users.reload()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'อัปเดตไม่สำเร็จ', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page">
      <PageHeader eyebrow="ADMINISTRATION" title="จัดการผู้ใช้งาน" desc="กำหนดสิทธิ์และเปิด/ปิดการใช้งานบัญชี" />
      <section className="table-card">
        <div className="table-toolbar single">
          <div className="table-search"><Icon name="search" /><input placeholder="ค้นหาชื่อหรืออีเมล..." value={search} onChange={e => setSearch(e.target.value)} maxLength={200} aria-label="ค้นหาผู้ใช้" /></div>
        </div>
        {users.state === 'loading' && <div className="card-loading"><Spinner /> กำลังโหลด...</div>}
        {users.state === 'error' && <EmptyState icon="alert" title="โหลดรายชื่อผู้ใช้ไม่สำเร็จ" desc={users.message} action={<Button variant="secondary" onClick={users.reload}>ลองอีกครั้ง</Button>} />}
        {users.state === 'ready' && users.data.users.length === 0 && <EmptyState icon="users" title={q ? 'ไม่พบผู้ใช้ที่ค้นหา' : 'ยังไม่มีผู้ใช้'} />}
        {users.state === 'ready' && users.data.users.length > 0 && (
          <div className="table-scroll">
            <table>
              <thead><tr><th>ผู้ใช้</th><th>สิทธิ์</th><th>สถานะ</th><th>สมัครเมื่อ</th><th>เข้าใช้ล่าสุด</th><th>จัดการ</th></tr></thead>
              <tbody>
                {users.data.users.map(u => {
                  const self = me?.id === u.id
                  return (
                    <tr key={u.id}>
                      <td><div className="uploader"><Avatar name={u.name} size="sm" /><div className="user-cell"><strong>{u.name}{self && ' (คุณ)'}</strong><small>{u.email}</small></div></div></td>
                      <td>
                        <select className="cell-select" value={u.role} disabled={self} aria-label={`สิทธิ์ของ ${u.name}`}
                          onChange={e => setPending({ user: u, change: { role: e.target.value as AdminUser['role'] }, text: `เปลี่ยนสิทธิ์ของ ${u.name} เป็น ${e.target.value === 'admin' ? 'ผู้ดูแลระบบ' : 'พนักงาน'}` })}>
                          <option value="user">พนักงาน</option><option value="admin">ผู้ดูแลระบบ</option>
                        </select>
                      </td>
                      <td><Badge tone={u.active ? 'green' : 'neutral'}>{u.active ? 'ใช้งานอยู่' : 'ปิดการใช้งาน'}</Badge></td>
                      <td>{formatDate(u.createdAt)}</td>
                      <td>{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : '—'}</td>
                      <td>
                        <Button variant="secondary" className="small" disabled={self}
                          onClick={() => setPending({ user: u, change: { active: !u.active }, text: `${u.active ? 'ปิด' : 'เปิด'}การใช้งานบัญชีของ ${u.name}` })}>
                          {u.active ? 'ปิดการใช้งาน' : 'เปิดการใช้งาน'}
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {pending && (
        <ConfirmDialog title="ยืนยันการเปลี่ยนแปลง?" danger={pending.change.active === false} confirmLabel="ยืนยัน" loading={saving} onConfirm={apply} onCancel={() => setPending(null)}>
          {pending.text}
        </ConfirmDialog>
      )}
    </div>
  )
}
