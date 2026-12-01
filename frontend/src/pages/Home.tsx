import { useNavigate } from 'react-router-dom'
import { Icon, type IconName } from '../components/Icon'
import { Button, EmptyState, Robot, Spinner } from '../components/ui'
import { useAuth } from '../lib/auth'
import { fileColor, formatDate, type DocumentItem } from '../lib/types'
import { useApi } from '../lib/useApi'

// ข้อมูลทั้งหมดบนหน้านี้ดึงจาก Backend เท่านั้น ถ้ายังไม่มีข้อมูลจะแสดง "—" และ Empty state (ไม่ใช้ตัวเลขตัวอย่าง)

type Summary = { documents: number; categories: number; questions: number }

const suggestions = [
  'เบิกค่ารักษาพยาบาลได้อย่างไร?',
  'วันลาพักร้อนคงเหลือดูที่ไหน?',
  'เชื่อมต่อ VPN จากที่บ้านอย่างไร?',
  'ขอหนังสือรับรองเงินเดือนได้ที่ไหน?',
]

export default function Home() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const summary = useApi<Summary>('/dashboard/summary')
  const recent = useApi<{ documents: DocumentItem[] }>('/documents?limit=3&sort=recent')

  const stats: { icon: IconName; key: keyof Summary; unit: string; label: string; tone: string }[] = [
    { icon: 'file', key: 'documents', unit: 'ไฟล์', label: 'เอกสารทั้งหมด', tone: 'cream' },
    { icon: 'folder', key: 'categories', unit: 'หมวด', label: 'หมวดหมู่ความรู้', tone: 'green' },
    { icon: 'sparkle', key: 'questions', unit: 'ครั้ง', label: 'คำถามที่ส่งให้ AI', tone: 'blue' },
  ]

  return (
    <div className="page dashboard">
      <section className="welcome-banner">
        <div className="welcome-copy">
          <span className="eyebrow">ยินดีต้อนรับ</span>
          <h1>สวัสดี{user ? `คุณ${user.name.split(' ')[0]}` : ''} <span>วันนี้มีอะไรให้เราช่วย?</span></h1>
          <p>ค้นหาความรู้ภายในองค์กร หรือถาม AI เพื่อรับคำตอบพร้อมแหล่งอ้างอิงจากเอกสารจริง</p>
          <Button onClick={() => navigate('/chat')} icon="sparkle">เริ่มถามคำถามกับ AI <Icon name="arrow" size={17} /></Button>
        </div>
        <div className="welcome-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><Robot /></div>
      </section>

      <div className="stats-grid">
        {stats.map(s => (
          <div className="stat-card" key={s.key}>
            <span className={`stat-icon ${s.tone}`}><Icon name={s.icon} /></span>
            <div className="stat-main">
              <span>{s.label}</span>
              <strong>
                {summary.state === 'loading' && <Spinner />}
                {summary.state === 'error' && '—'}
                {summary.state === 'ready' && <>{summary.data[s.key].toLocaleString('th-TH')} <small>{s.unit}</small></>}
              </strong>
            </div>
          </div>
        ))}
      </div>
      {summary.state === 'error' && <p className="data-note"><Icon name="help" size={15} /> ยังไม่มีข้อมูลสถิติ — {summary.message}</p>}

      <div className="dashboard-grid">
        <section className="card latest-docs">
          <div className="card-head">
            <div><h2>เอกสารล่าสุด</h2><p>อัปเดตใหม่จากคลังความรู้</p></div>
            <button className="text-link" onClick={() => navigate('/documents')}>ดูทั้งหมด <Icon name="arrow" size={15} /></button>
          </div>
          {recent.state === 'loading' && <div className="card-loading"><Spinner /> กำลังโหลด...</div>}
          {(recent.state === 'error' || (recent.state === 'ready' && recent.data.documents.length === 0)) &&
            <EmptyState title="ยังไม่มีเอกสารในระบบ" desc="เมื่อผู้ดูแลระบบอัปโหลดเอกสาร รายการล่าสุดจะแสดงที่นี่" />}
          {recent.state === 'ready' && recent.data.documents.map(doc => (
            <button className="doc-row" key={doc.id} onClick={() => navigate(`/documents?doc=${doc.id}`)}>
              <span className={`file-icon ${fileColor(doc.fileType)}`}><Icon name="file" /></span>
              <div><strong>{doc.title}</strong><p>{doc.category} · อัปเดต {formatDate(doc.updatedAt)}</p></div>
              <Icon name="arrow" size={16} />
            </button>
          ))}
        </section>

        <section className="card faq-card">
          <div className="card-head"><div><h2>ลองถามคำถามเหล่านี้</h2><p>ตัวอย่างคำถามที่ถาม AI ได้</p></div></div>
          {suggestions.map((q, i) => (
            <button key={q} onClick={() => navigate('/chat', { state: { prompt: q } })}>
              <span>0{i + 1}</span><strong>{q}</strong><Icon name="arrow" size={16} />
            </button>
          ))}
        </section>
      </div>
    </div>
  )
}
