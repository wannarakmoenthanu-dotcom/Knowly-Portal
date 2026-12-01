import { useRef, useState, type DragEvent, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Field } from '../../components/fields'
import { Icon } from '../../components/Icon'
import { useToast } from '../../components/overlays'
import { Alert, Badge, Button, EmptyState, PageHeader, Spinner } from '../../components/ui'
import { uploadWithProgress, ApiError } from '../../lib/api'
import { fileColor, formatDate, formatSize, statusLabel, type Category, type DocumentItem } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { required } from '../../lib/validate'

const MAX_BYTES = 10 * 1024 * 1024
const ALLOWED = ['pdf', 'docx', 'txt', 'md']
const DESC_MAX = 300

function checkFile(f: File | null): string | null {
  if (!f) return 'กรุณาเลือกไฟล์เอกสาร'
  const ext = f.name.split('.').pop()?.toLowerCase() ?? ''
  if (!ALLOWED.includes(ext)) return 'รองรับเฉพาะไฟล์ PDF, DOCX, TXT และ Markdown (.md)'
  if (f.size === 0) return 'ไฟล์นี้ว่างเปล่า'
  if (f.size > MAX_BYTES) return 'ไฟล์ต้องมีขนาดไม่เกิน 10 MB'
  return null
}

type Errors = Partial<Record<'title' | 'category' | 'description' | 'file', string | null>>

export default function AdminUpload() {
  const navigate = useNavigate()
  const toast = useToast()
  const fileInput = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState({ title: '', category: '', description: '' })
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const abortRef = useRef<() => void>(() => {})
  const categories = useApi<{ categories: Category[] }>('/categories')
  const recent = useApi<{ documents: DocumentItem[] }>('/documents?limit=4&sort=recent&scope=admin')

  const set = (k: keyof typeof form) => (v: string) => { setForm(f => ({ ...f, [k]: v })); setErrors(e => ({ ...e, [k]: null })) }

  // ชื่อเอกสารที่ระบบเติมให้จากชื่อไฟล์ (ถ้าผู้ใช้ยังไม่ได้พิมพ์เอง จะเปลี่ยนตามไฟล์ที่เลือกใหม่)
  const autoTitle = useRef('')
  function pick(f: File | null) {
    setFile(f)
    const err = f ? checkFile(f) : null
    setErrors(e => ({ ...e, file: err }))
    const untouched = !form.title.trim() || form.title === autoTitle.current
    if (!untouched) return
    const title = f && !err ? f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 150) : ''
    autoTitle.current = title
    setForm(prev => ({ ...prev, title }))
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    if (e.dataTransfer.files.length > 1) { setErrors(x => ({ ...x, file: 'อัปโหลดได้ครั้งละ 1 ไฟล์' })); return }
    pick(e.dataTransfer.files[0] ?? null)
  }

  function reset() {
    autoTitle.current = ''
    setForm({ title: '', category: '', description: '' })
    setFile(null)
    setErrors({})
    setFormError(null)
    setProgress(null)
    if (fileInput.current) fileInput.current.value = ''
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: Errors = {
      title: required(form.title, 'ชื่อเอกสาร', 150),
      category: required(form.category, 'หมวดหมู่', 60),
      description: form.description.length > DESC_MAX ? `คำอธิบายต้องไม่เกิน ${DESC_MAX} ตัวอักษร` : null,
      file: checkFile(file),
    }
    setErrors(next)
    setFormError(null)
    if (Object.values(next).some(Boolean) || !file) return

    setProgress(0)
    const { promise, abort } = uploadWithProgress<{ document: DocumentItem }>('/documents', file,
      { title: form.title.trim(), category: form.category.trim(), description: form.description.trim() }, setProgress)
    abortRef.current = abort
    try {
      await promise
      toast('อัปโหลดเอกสารแล้ว ระบบกำลังอ่านเอกสารให้ AI ใช้งานได้ (ดูสถานะที่หน้าจัดการเอกสาร)')
      reset()
      recent.reload()
      categories.reload()
    } catch (err) {
      setProgress(null)
      if (err instanceof ApiError && err.code === 'ABORTED') return
      if (err instanceof ApiError && err.fields) setErrors(err.fields)
      setFormError(err instanceof Error ? err.message : 'อัปโหลดไม่สำเร็จ')
    }
  }

  const uploading = progress !== null

  return (
    <div className="page upload-page">
      <PageHeader eyebrow="DOCUMENT MANAGEMENT" title="เพิ่มเอกสารความรู้" desc="อัปโหลดเอกสารเพื่อเพิ่มข้อมูลเข้าสู่คลังความรู้ขององค์กร" />
      <div className="tabs">
        <button className="active"><Icon name="upload" size={18} /> เพิ่มเอกสารความรู้</button>
        <button onClick={() => navigate('/admin/documents')}><Icon name="file" size={18} /> รายการเอกสาร</button>
      </div>
      <div className="upload-layout">
        <form className="card form-card" onSubmit={submit} noValidate>
          {formError && <Alert onClose={() => setFormError(null)}>{formError}</Alert>}
          <div className="section-title"><span>1</span><div><h2>ข้อมูลเอกสาร</h2><p>กรอกรายละเอียดเพื่อให้ค้นหาเอกสารได้ง่ายขึ้น</p></div></div>
          <div className="form-grid">
            <Field id="u-title" label="ชื่อเอกสาร" required error={errors.title} full>
              <input id="u-title" value={form.title} maxLength={150} placeholder="ระบุชื่อเอกสาร" onChange={e => set('title')(e.target.value)} disabled={uploading} aria-invalid={!!errors.title} />
            </Field>
            <Field id="u-category" label="หมวดหมู่" required error={errors.category} hint="เลือกจากรายการ หรือพิมพ์หมวดหมู่ใหม่" full>
              <input id="u-category" list="category-options" value={form.category} maxLength={60} placeholder="เช่น HR & การลา" onChange={e => set('category')(e.target.value)} disabled={uploading} aria-invalid={!!errors.category} />
              <datalist id="category-options">
                {categories.state === 'ready' && categories.data.categories.map(c => <option key={c.name} value={c.name} />)}
              </datalist>
            </Field>
            <Field id="u-desc" label="คำอธิบาย" error={errors.description} hint={`${form.description.length} / ${DESC_MAX} ตัวอักษร`} full>
              <textarea id="u-desc" value={form.description} maxLength={DESC_MAX} placeholder="อธิบายเนื้อหาโดยย่อ เพื่อช่วยให้ผู้ใช้ค้นหาได้ง่าย..." onChange={e => set('description')(e.target.value)} disabled={uploading} />
            </Field>
          </div>
          <div className="section-separator" />
          <div className="section-title"><span>2</span><div><h2>ไฟล์เอกสาร</h2><p>รองรับไฟล์ PDF, DOCX, TXT และ Markdown</p></div></div>
          <div className={`dropzone ${dragging ? 'dragging' : ''} ${errors.file ? 'invalid' : ''}`} role="button" tabIndex={0}
            onClick={() => !uploading && fileInput.current?.click()}
            onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && !uploading && fileInput.current?.click()}
            onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
            <span className="drop-icon"><Icon name="upload" /></span>
            <strong>ลากและวางไฟล์ที่นี่ หรือ <u>เลือกไฟล์จากเครื่อง</u></strong>
            <p>ขนาดไฟล์สูงสุด 10 MB · อัปโหลดได้ครั้งละ 1 ไฟล์</p>
            <input ref={fileInput} type="file" hidden accept=".pdf,.docx,.txt,.md" onChange={e => pick(e.target.files?.[0] ?? null)} />
          </div>
          {errors.file && <small className="field-error block">{errors.file}</small>}
          {file && (
            <div className="upload-progress">
              <span className={`file-icon ${fileColor(file.name.split('.').pop())}`}><Icon name="file" /></span>
              <div>
                <div><strong>{file.name}</strong><span>{formatSize(file.size)}</span></div>
                {uploading && <div className="progress-track"><i style={{ width: `${progress}%` }} /></div>}
                <small>{uploading ? (progress! < 100 ? `กำลังอัปโหลด ${progress}%` : 'อัปโหลดเสร็จ กำลังบันทึก...') : 'พร้อมอัปโหลด'}</small>
              </div>
              <button type="button" onClick={() => (uploading ? abortRef.current() : pick(null))} aria-label={uploading ? 'ยกเลิกการอัปโหลด' : 'นำไฟล์ออก'}>
                <Icon name={uploading ? 'close' : 'trash'} size={18} />
              </button>
            </div>
          )}
          <div className="form-actions">
            <Button variant="secondary" onClick={reset} disabled={uploading}>ล้างฟอร์ม</Button>
            <Button type="submit" icon="check" loading={uploading}>{uploading ? 'กำลังอัปโหลด...' : 'บันทึกเอกสาร'}</Button>
          </div>
        </form>

        <aside className="card recent-card">
          <div className="card-head"><div><h2>อัปโหลดล่าสุด</h2><p>เอกสารที่เพิ่มเข้ามาล่าสุด</p></div></div>
          {recent.state === 'loading' && <div className="card-loading"><Spinner /> กำลังโหลด...</div>}
          {(recent.state === 'error' || (recent.state === 'ready' && recent.data.documents.length === 0)) && <EmptyState title="ยังไม่มีเอกสาร" />}
          {recent.state === 'ready' && recent.data.documents.map(d => (
            <div className="recent-item" key={d.id}>
              <span className={`file-icon ${fileColor(d.fileType)}`}><Icon name="file" /></span>
              <div>
                <strong>{d.title}</strong>
                <p>{formatDate(d.updatedAt)}{d.uploader ? ` · ${d.uploader.name}` : ''}</p>
                <Badge tone={d.status === 'ready' ? 'green' : d.status === 'processing' ? 'amber' : 'neutral'}>{statusLabel[d.status]}</Badge>
              </div>
            </div>
          ))}
          <button className="view-history" onClick={() => navigate('/admin/documents')}>ดูเอกสารทั้งหมด <Icon name="arrow" size={15} /></button>
          <div className="upload-tip"><Icon name="sparkle" /><div><strong>เคล็ดลับ</strong><p>ตั้งชื่อและเลือกหมวดหมู่ให้ชัดเจน เพื่อให้ AI ค้นหาและตอบคำถามได้แม่นยำขึ้น</p></div></div>
        </aside>
      </div>
    </div>
  )
}
