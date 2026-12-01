import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Field } from '../../components/fields'
import { Icon } from '../../components/Icon'
import { ConfirmDialog, Modal, useToast } from '../../components/overlays'
import { Alert, Badge, Button, EmptyState, PageHeader, Spinner } from '../../components/ui'
import { api } from '../../lib/api'
import { fileColor, formatDate, formatSize, statusLabel, type Category, type DocumentItem, type DocumentStatus } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { required } from '../../lib/validate'

const PAGE_SIZE = 10
const statusTone = (s: DocumentStatus) => (s === 'ready' ? 'green' : s === 'processing' ? 'amber' : 'neutral') as 'green' | 'amber' | 'neutral'

export default function AdminDocuments() {
  const navigate = useNavigate()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<DocumentItem | null>(null)
  const [toDelete, setToDelete] = useState<DocumentItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => { const t = window.setTimeout(() => { setQ(search.trim()); setPage(1) }, 300); return () => window.clearTimeout(t) }, [search])

  const query = new URLSearchParams({ scope: 'admin', page: String(page), limit: String(PAGE_SIZE), sort: 'recent', ...(q && { q }), ...(status && { status }), ...(category && { category }) })
  const docs = useApi<{ documents: DocumentItem[]; total: number; counts?: Record<DocumentStatus, number> }>(`/documents?${query}`)
  const categories = useApi<{ categories: Category[] }>('/categories')
  const total = docs.state === 'ready' ? docs.data.total : 0
  const counts = docs.state === 'ready' ? docs.data.counts : undefined
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  async function reprocess(d: DocumentItem) {
    try {
      await api(`/documents/${d.id}/reprocess`, { method: 'POST' })
      toast(`เริ่มประมวลผล “${d.title}” ใหม่แล้ว`, 'info')
      docs.reload()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'สั่งประมวลผลใหม่ไม่สำเร็จ', 'error')
    }
  }

  // รีเฟรชอัตโนมัติทุก 3 วินาทีขณะมีเอกสารกำลังประมวลผล
  const hasProcessing = docs.state === 'ready' && docs.data.documents.some(d => d.status === 'processing')
  useEffect(() => {
    if (!hasProcessing) return
    const t = window.setInterval(docs.reload, 3000)
    return () => window.clearInterval(t)
  }, [hasProcessing, docs.reload])

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    try {
      await api(`/documents/${toDelete.id}`, { method: 'DELETE' })
      toast('ลบเอกสารแล้ว')
      setToDelete(null)
      docs.reload()
      categories.reload()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'ลบไม่สำเร็จ', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const n = (v?: number) => (v === undefined ? '—' : v.toLocaleString('th-TH'))

  return (
    <div className="page history-page">
      <PageHeader eyebrow="DOCUMENT MANAGEMENT" title="จัดการเอกสาร" desc="ติดตามสถานะและจัดการเอกสารในคลังความรู้"
        action={<Button icon="upload" onClick={() => navigate('/admin/upload')}>อัปโหลดเอกสารใหม่</Button>} />

      <div className="history-stats">
        <div><span className="stat-icon cream"><Icon name="file" /></span><p><span>เอกสารทั้งหมด</span><strong>{counts ? n(counts.ready + counts.processing + counts.failed) : '—'}</strong></p></div>
        <div><span className="stat-icon green"><Icon name="check" /></span><p><span>พร้อมใช้งาน</span><strong>{n(counts?.ready)}</strong></p></div>
        <div><span className="stat-icon amber"><Icon name="history" /></span><p><span>กำลังประมวลผล / ไม่สำเร็จ</span><strong>{counts ? `${n(counts.processing)} / ${n(counts.failed)}` : '—'}</strong></p></div>
      </div>

      <section className="table-card">
        <div className="table-toolbar">
          <div className="table-search"><Icon name="search" /><input placeholder="ค้นหาชื่อเอกสาร..." value={search} onChange={e => setSearch(e.target.value)} maxLength={200} aria-label="ค้นหาเอกสาร" /></div>
          <label className="toolbar-select"><Icon name="filter" size={17} />
            <select value={status} onChange={e => { setStatus(e.target.value); setPage(1) }} aria-label="กรองสถานะ">
              <option value="">สถานะทั้งหมด</option><option value="ready">พร้อมใช้งาน</option><option value="processing">กำลังประมวลผล</option><option value="failed">ประมวลผลไม่สำเร็จ</option>
            </select>
          </label>
          <label className="toolbar-select">
            <select value={category} onChange={e => { setCategory(e.target.value); setPage(1) }} aria-label="กรองหมวดหมู่">
              <option value="">หมวดหมู่ทั้งหมด</option>
              {categories.state === 'ready' && categories.data.categories.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          </label>
        </div>

        {docs.state === 'loading' && <div className="card-loading"><Spinner /> กำลังโหลด...</div>}
        {docs.state === 'error' && <EmptyState icon="alert" title="โหลดรายการเอกสารไม่สำเร็จ" desc={docs.message} action={<Button variant="secondary" onClick={docs.reload}>ลองอีกครั้ง</Button>} />}
        {docs.state === 'ready' && docs.data.documents.length === 0 && (
          <EmptyState icon="folder" title={q || status || category ? 'ไม่พบเอกสารที่ตรงกับเงื่อนไข' : 'ยังไม่มีเอกสาร'}
            action={!q && !status && !category ? <Button icon="upload" onClick={() => navigate('/admin/upload')}>อัปโหลดเอกสารแรก</Button> : undefined} />
        )}
        {docs.state === 'ready' && docs.data.documents.length > 0 && (
          <>
            <div className="table-scroll">
              <table>
                <thead><tr><th>ชื่อเอกสาร</th><th>หมวดหมู่</th><th>ผู้อัปโหลด</th><th>วันที่อัปเดต</th><th>สถานะ AI Indexing</th><th>จัดการ</th></tr></thead>
                <tbody>
                  {docs.data.documents.map(d => (
                    <tr key={d.id}>
                      <td><div className="table-doc"><span className={`file-icon ${fileColor(d.fileType)}`}><Icon name="file" /></span><div><strong>{d.title}</strong><small>{d.fileType} · {formatSize(d.size)}</small></div></div></td>
                      <td><Badge tone="cream">{d.category}</Badge></td>
                      <td>{d.uploader?.name ?? '—'}</td>
                      <td>{formatDate(d.updatedAt)}</td>
                      <td>
                        <Badge tone={statusTone(d.status)}>{d.status === 'processing' ? <span className="spin" /> : d.status === 'ready' ? <Icon name="check" size={13} /> : <Icon name="alert" size={13} />} {statusLabel[d.status]}</Badge>
                        {d.error && <small className={`status-note ${d.status === 'failed' ? 'danger' : ''}`} title={d.error}>{d.error}</small>}
                      </td>
                      <td><div className="row-actions">
                        <button title="แก้ไข" onClick={() => setEditing(d)} aria-label={`แก้ไข ${d.title}`}><Icon name="edit" size={17} /></button>
                        <button title="ประมวลผลใหม่" onClick={() => reprocess(d)} disabled={d.status === 'processing'} aria-label={`ประมวลผลใหม่ ${d.title}`}><Icon name="history" size={17} /></button>
                        <a title="ดาวน์โหลด" href={`/api/documents/${d.id}/file?download=1`} aria-label={`ดาวน์โหลด ${d.title}`}><Icon name="download" size={17} /></a>
                        <button className="delete" title="ลบ" onClick={() => setToDelete(d)} aria-label={`ลบ ${d.title}`}><Icon name="trash" size={17} /></button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <span>แสดง {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} จาก {n(total)} รายการ</span>
              <div>
                <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} aria-label="หน้าก่อนหน้า">‹</button>
                <span className="page-now">{page} / {pages}</span>
                <button disabled={page >= pages} onClick={() => setPage(p => p + 1)} aria-label="หน้าถัดไป">›</button>
              </div>
            </div>
          </>
        )}
      </section>

      {editing && <EditDocument doc={editing} categories={categories.state === 'ready' ? categories.data.categories : []}
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast('บันทึกการแก้ไขแล้ว'); docs.reload(); categories.reload() }} />}
      {toDelete && (
        <ConfirmDialog title="ยืนยันการลบเอกสาร?" confirmLabel="ลบเอกสาร" loading={deleting} onConfirm={confirmDelete} onCancel={() => setToDelete(null)}>
          คุณกำลังจะลบเอกสาร <strong>“{toDelete.title}”</strong> การดำเนินการนี้ไม่สามารถย้อนกลับได้ และ AI จะไม่สามารถใช้อ้างอิงได้อีก
        </ConfirmDialog>
      )}
    </div>
  )
}

function EditDocument({ doc, categories, onClose, onSaved }: { doc: DocumentItem; categories: Category[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ title: doc.title, category: doc.category, description: doc.description ?? '' })
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string | null>>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const set = (k: keyof typeof form) => (v: string) => { setForm(f => ({ ...f, [k]: v })); setErrors(e => ({ ...e, [k]: null })) }

  async function save(e?: FormEvent) {
    e?.preventDefault()
    const next = {
      title: required(form.title, 'ชื่อเอกสาร', 150),
      category: required(form.category, 'หมวดหมู่', 60),
      description: form.description.length > 300 ? 'คำอธิบายต้องไม่เกิน 300 ตัวอักษร' : null,
    }
    setErrors(next)
    if (Object.values(next).some(Boolean)) return
    setSaving(true)
    setError(null)
    try {
      await api(`/documents/${doc.id}`, { method: 'PATCH', body: { title: form.title.trim(), category: form.category.trim(), description: form.description.trim() } })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="แก้ไขข้อมูลเอกสาร" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose} disabled={saving}>ยกเลิก</Button><Button icon="check" loading={saving} onClick={() => save()}>บันทึก</Button></>}>
      {error && <Alert onClose={() => setError(null)}>{error}</Alert>}
      <form className="form-grid one" onSubmit={save} noValidate>
        <Field id="e-title" label="ชื่อเอกสาร" required error={errors.title} full>
          <input id="e-title" value={form.title} maxLength={150} onChange={e => set('title')(e.target.value)} />
        </Field>
        <Field id="e-category" label="หมวดหมู่" required error={errors.category} full>
          <input id="e-category" list="edit-category-options" value={form.category} maxLength={60} onChange={e => set('category')(e.target.value)} />
          <datalist id="edit-category-options">{categories.map(c => <option key={c.name} value={c.name} />)}</datalist>
        </Field>
        <Field id="e-desc" label="คำอธิบาย" error={errors.description} hint={`${form.description.length} / 300`} full>
          <textarea id="e-desc" value={form.description} maxLength={300} onChange={e => set('description')(e.target.value)} />
        </Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
