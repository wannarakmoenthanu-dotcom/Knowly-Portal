import { useNavigate } from 'react-router-dom'
import { Icon, type IconName } from '../../components/Icon'
import { Button, EmptyState, PageHeader, Spinner } from '../../components/ui'
import { formatDateTime, type AdminStats } from '../../lib/types'
import { useApi } from '../../lib/useApi'

// ภาพรวมระบบสำหรับผู้ดูแล — ตัวเลขทุกตัวมาจาก /api/admin/stats เท่านั้น

export default function AdminDashboard() {
  const navigate = useNavigate()
  const stats = useApi<AdminStats>('/admin/stats')
  const s = stats.state === 'ready' ? stats.data : null
  const n = (v?: number) => (v === undefined ? '—' : v.toLocaleString('th-TH'))
  const totalFeedback = s ? s.feedback.up + s.feedback.down : 0
  const satisfaction = s && totalFeedback > 0 ? `${Math.round((s.feedback.up / totalFeedback) * 100)}%` : '—'

  const cards: { icon: IconName; label: string; value: string; tone: string; sub?: string }[] = [
    { icon: 'users', label: 'ผู้ใช้งานทั้งหมด', value: n(s?.users), tone: 'cream' },
    { icon: 'file', label: 'เอกสารในระบบ', value: n(s?.documents), tone: 'green' },
    { icon: 'sparkle', label: 'คำถามที่ส่งให้ AI', value: n(s?.questions), tone: 'blue' },
    { icon: 'thumb', label: 'ความพึงพอใจคำตอบ', value: satisfaction, tone: 'amber', sub: s ? `จาก ${n(totalFeedback)} ความคิดเห็น` : undefined },
  ]
  const maxDay = s ? Math.max(1, ...s.questionsByDay.map(d => d.count)) : 1

  return (
    <div className="page">
      <PageHeader eyebrow="ADMINISTRATION" title="Admin Dashboard" desc="ภาพรวมการใช้งานระบบและคลังความรู้"
        action={<Button icon="upload" onClick={() => navigate('/admin/upload')}>อัปโหลดเอกสาร</Button>} />

      {stats.state === 'error' && (
        <section className="card mb-15"><EmptyState icon="alert" title="ยังโหลดข้อมูลภาพรวมไม่ได้" desc={stats.message}
          action={<Button variant="secondary" onClick={stats.reload}>ลองอีกครั้ง</Button>} /></section>
      )}

      <div className="stats-grid four">
        {cards.map(c => (
          <div className="stat-card" key={c.label}>
            <span className={`stat-icon ${c.tone}`}><Icon name={c.icon} /></span>
            <div className="stat-main"><span>{c.label}</span><strong>{stats.state === 'loading' ? <Spinner /> : c.value}</strong>{c.sub && <small>{c.sub}</small>}</div>
          </div>
        ))}
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <div className="card-head"><div><h2>จำนวนคำถามรายวัน</h2><p>14 วันล่าสุด</p></div></div>
          {s && s.questionsByDay.length > 0 ? (
            <div className="bar-chart" role="img" aria-label="กราฟจำนวนคำถามรายวัน">
              {s.questionsByDay.map(d => (
                <div className="bar-col" key={d.date} title={`${d.date}: ${d.count} คำถาม`}>
                  <span className="bar-value">{d.count || ''}</span>
                  <div className="bar" style={{ height: `${(d.count / maxDay) * 100}%` }} />
                  <span className="bar-label">{new Date(d.date).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}</span>
                </div>
              ))}
            </div>
          ) : <EmptyState icon="chart" title="ยังไม่มีข้อมูลการใช้งาน" desc="เมื่อผู้ใช้เริ่มถามคำถาม กราฟจะแสดงที่นี่" />}
        </section>

        <section className="card">
          <div className="card-head"><div><h2>กิจกรรมล่าสุด</h2><p>การอัปโหลด การสมัคร และการใช้งานล่าสุด</p></div></div>
          {s && s.recentActivity.length > 0 ? (
            <ul className="activity-list">
              {s.recentActivity.map(a => (
                <li key={a.id}><span className="activity-dot" /><div><strong>{a.text}</strong><small>{a.user ? `${a.user} · ` : ''}{formatDateTime(a.createdAt)}</small></div></li>
              ))}
            </ul>
          ) : <EmptyState icon="history" title="ยังไม่มีกิจกรรม" />}
        </section>
      </div>
    </div>
  )
}
