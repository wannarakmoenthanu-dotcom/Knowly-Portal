import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ConfirmDialog, useToast } from '../components/overlays'
import { Button, EmptyState, PageHeader, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { formatDateTime, type ConversationSummary } from '../lib/types'
import { useApi } from '../lib/useApi'

export default function ChatHistory() {
  const navigate = useNavigate()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [toDelete, setToDelete] = useState<ConversationSummary | null>(null)
  const [deleting, setDeleting] = useState(false)

  // ค้นหาอัตโนมัติหลังหยุดพิมพ์ 300ms
  useEffect(() => { const t = window.setTimeout(() => setQ(search.trim()), 300); return () => window.clearTimeout(t) }, [search])
  const list = useApi<{ conversations: ConversationSummary[] }>(`/conversations${q ? `?q=${encodeURIComponent(q)}` : ''}`)

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    try {
      await api(`/conversations/${toDelete.id}`, { method: 'DELETE' })
      toast('ลบบทสนทนาแล้ว')
      setToDelete(null)
      list.reload()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'ลบไม่สำเร็จ', 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="page">
      <PageHeader eyebrow="CHAT HISTORY" title="ประวัติการสนทนา" desc="ค้นหาและเปิดดูบทสนทนาที่เคยถาม AI"
        action={<Button icon="edit" onClick={() => navigate('/chat')}>เริ่มบทสนทนาใหม่</Button>} />
      <section className="table-card">
        <div className="table-toolbar single">
          <div className="table-search"><Icon name="search" /><input placeholder="ค้นหาจากหัวข้อหรือข้อความ..." value={search} onChange={e => setSearch(e.target.value)} maxLength={200} aria-label="ค้นหาประวัติ" /></div>
        </div>
        {list.state === 'loading' && <div className="card-loading"><Spinner /> กำลังโหลด...</div>}
        {list.state === 'error' && <EmptyState icon="alert" title="โหลดประวัติไม่สำเร็จ" desc={list.message} action={<Button variant="secondary" onClick={list.reload}>ลองอีกครั้ง</Button>} />}
        {list.state === 'ready' && list.data.conversations.length === 0 && (
          <EmptyState icon="history" title={q ? 'ไม่พบบทสนทนาที่ค้นหา' : 'ยังไม่มีประวัติการสนทนา'} desc={q ? 'ลองใช้คำค้นอื่น' : 'เมื่อคุณถามคำถามกับ AI บทสนทนาจะถูกบันทึกไว้ที่นี่'}
            action={!q ? <Button icon="sparkle" onClick={() => navigate('/chat')}>ถามคำถามแรก</Button> : undefined} />
        )}
        {list.state === 'ready' && list.data.conversations.length > 0 && (
          <ul className="conv-list">
            {list.data.conversations.map(c => (
              <li key={c.id}>
                <button className="conv-open" onClick={() => navigate(`/chat?c=${c.id}`)}>
                  <span className="stat-icon cream"><Icon name="sparkle" size={18} /></span>
                  <div><strong>{c.title}</strong><small>{formatDateTime(c.updatedAt)} · {c.messageCount} ข้อความ</small></div>
                </button>
                <div className="row-actions">
                  <button title="เปิด" onClick={() => navigate(`/chat?c=${c.id}`)} aria-label={`เปิด ${c.title}`}><Icon name="arrow" size={17} /></button>
                  <button className="delete" title="ลบ" onClick={() => setToDelete(c)} aria-label={`ลบ ${c.title}`}><Icon name="trash" size={17} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {toDelete && (
        <ConfirmDialog title="ลบบทสนทนานี้?" confirmLabel="ลบบทสนทนา" loading={deleting} onConfirm={confirmDelete} onCancel={() => setToDelete(null)}>
          คุณกำลังจะลบ <strong>“{toDelete.title}”</strong> การดำเนินการนี้ไม่สามารถย้อนกลับได้
        </ConfirmDialog>
      )}
    </div>
  )
}
