import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Icon, type IconName } from '../components/Icon'
import { useToast } from '../components/overlays'
import { Alert, Avatar, Badge, Button, Robot, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Category, ChatMessage, Citation, Conversation } from '../lib/types'
import { useApi } from '../lib/useApi'

const MAX_LEN = 2000

const starters: [IconName, string, string][] = [
  ['calendar', 'สิทธิ์การลา', 'ปีนี้ฉันมีวันลาพักร้อนกี่วัน?'],
  ['file', 'สวัสดิการ', 'เบิกค่ารักษาพยาบาลได้เท่าไหร่?'],
  ['lock', 'IT & ระบบ', 'วิธีเชื่อมต่อ VPN จากที่บ้าน'],
  ['folder', 'HR', 'ขอหนังสือรับรองเงินเดือนอย่างไร?'],
]

// แสดงเลขอ้างอิง [1] ในคำตอบเป็นป้ายเล็ก ๆ (ข้อความทั้งหมดแสดงเป็น text ไม่ตีความเป็น HTML)
function AnswerText({ text }: { text: string }) {
  const parts = text.split(/(\[\d+\])/g)
  return <p className="pre">{parts.map((part, i) => /^\[\d+\]$/.test(part) ? <sup key={i} className="cite-ref">{part.slice(1, -1)}</sup> : part)}</p>
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })

export default function Chat() {
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const conversationParam = params.get('c')

  const [conversationId, setConversationId] = useState<number | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState(() => (location.state as { prompt?: string } | null)?.prompt ?? '')
  const [category, setCategory] = useState('')
  const [sending, setSending] = useState(false)
  const [loadingConv, setLoadingConv] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastFailed, setLastFailed] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const categories = useApi<{ categories: Category[] }>('/categories')

  // เปิดบทสนทนาเดิมจาก ?c=<id> (มาจากหน้าประวัติ)
  useEffect(() => {
    if (!conversationParam) { setConversationId(null); setMessages([]); return }
    const id = Number(conversationParam)
    if (id === conversationId) return
    let alive = true
    setLoadingConv(true)
    setError(null)
    api<Conversation>(`/conversations/${id}`)
      .then(c => { if (alive) { setConversationId(c.id); setMessages(c.messages) } })
      .catch(err => alive && setError(`เปิดบทสนทนาไม่สำเร็จ: ${err.message}`))
      .finally(() => alive && setLoadingConv(false))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationParam])

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, sending])

  async function send(text: string) {
    const question = text.trim()
    if (!question || sending) return
    if (question.length > MAX_LEN) { setError(`คำถามยาวเกินไป (ไม่เกิน ${MAX_LEN} ตัวอักษร)`); return }
    setError(null)
    setLastFailed(null)
    setInput('')
    const temp: ChatMessage = { id: -Date.now(), role: 'user', content: question, createdAt: new Date().toISOString() }
    setMessages(m => [...m, temp])
    setSending(true)
    try {
      const res = await api<{ conversationId: number; userMessage: ChatMessage; message: ChatMessage }>('/chat', {
        method: 'POST',
        body: { conversationId, message: question, category: category || undefined },
      })
      setMessages(m => [...m.filter(x => x.id !== temp.id), res.userMessage ?? temp, res.message])
      if (res.conversationId !== conversationId) {
        setConversationId(res.conversationId)
        setParams({ c: String(res.conversationId) }, { replace: true })
      }
    } catch (err) {
      setMessages(m => m.filter(x => x.id !== temp.id))
      setInput(question)
      setLastFailed(question)
      setError(err instanceof Error ? err.message : 'ส่งคำถามไม่สำเร็จ')
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  function submit(e: FormEvent) { e.preventDefault(); send(input) }

  function newChat() {
    setConversationId(null)
    setMessages([])
    setError(null)
    setInput('')
    setParams({}, { replace: true })
    inputRef.current?.focus()
  }

  async function giveFeedback(msg: ChatMessage, rating: 'up' | 'down') {
    const next = msg.feedback === rating ? null : rating
    setMessages(m => m.map(x => (x.id === msg.id ? { ...x, feedback: next } : x)))
    try {
      await api(`/messages/${msg.id}/feedback`, { method: 'POST', body: { rating: next } })
      if (next) toast('ขอบคุณสำหรับความคิดเห็น')
    } catch (err) {
      setMessages(m => m.map(x => (x.id === msg.id ? { ...x, feedback: msg.feedback } : x)))
      toast(err instanceof Error ? err.message : 'บันทึกความคิดเห็นไม่สำเร็จ', 'error')
    }
  }

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text.replace(/\[\d+\]/g, '').replace(/ {2,}/g, ' ')); toast('คัดลอกคำตอบแล้ว') } catch { toast('คัดลอกไม่สำเร็จ', 'error') }
  }

  const openCitation = (c: Citation) => navigate(`/documents?doc=${c.documentId}`)
  const hasConversation = messages.length > 0 || sending || loadingConv
  const firstName = user?.name.split(' ')[0]

  return (
    <div className="chat-page">
      <div className="chat-top">
        <div><Badge tone="green"><span className="live-dot" /> AI ตอบจากคลังเอกสาร</Badge><h1>{hasConversation ? 'ถามกับ AI' : 'ผู้ช่วยความรู้ของคุณ'}</h1></div>
        <Button variant="secondary" icon="edit" onClick={newChat} disabled={sending}>เริ่มแชทใหม่</Button>
      </div>

      {!hasConversation ? (
        <div className="chat-welcome">
          <div className="chat-robot-wrap"><span className="spark s1">✦</span><span className="spark s2">✦</span><Robot /></div>
          <span className="eyebrow">KNOWLY AI ASSISTANT</span>
          <h2>ยินดีต้อนรับ{firstName ? ` คุณ${firstName}` : ''}</h2>
          <p>ถามอะไรก็ได้เกี่ยวกับนโยบาย สวัสดิการ หรือขั้นตอนการทำงาน<br />ฉันจะค้นหาคำตอบจากคลังเอกสารของบริษัท พร้อมบอกแหล่งอ้างอิง</p>
          {error && <div className="chat-alert"><Alert onClose={() => setError(null)}>{error}</Alert></div>}
          <div className="prompt-label"><span>ลองถามคำถามเหล่านี้</span></div>
          <div className="prompt-grid">
            {starters.map(([icon, tag, text]) => (
              <button key={text} onClick={() => send(text)} disabled={sending}>
                <span className="prompt-icon"><Icon name={icon} /></span>
                <div><small>{tag}</small><strong>{text}</strong></div>
                <Icon name="arrow" size={16} />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="conversation">
          {loadingConv && <div className="card-loading"><Spinner /> กำลังเปิดบทสนทนา...</div>}
          {messages.map(m => m.role === 'user' ? (
            <div className="message user-message" key={m.id}>
              <div><p className="pre">{m.content}</p><small>{timeOf(m.createdAt)} น.</small></div>
              <Avatar name={user?.name} />
            </div>
          ) : (
            <div className="message ai-message" key={m.id}>
              <div className="ai-avatar"><Robot compact /></div>
              <div className="ai-content">
                <div className="ai-name">
                  <strong>Knowly AI</strong>
                  {m.citations && m.citations.length > 0
                    ? <Badge tone="cream">อ้างอิงจาก {new Set(m.citations.map(c => c.documentId)).size} เอกสาร</Badge>
                    : <Badge tone="neutral">ไม่พบข้อมูลในคลังเอกสาร</Badge>}
                </div>
                <div className="answer"><AnswerText text={m.content} /></div>
                {m.citations && m.citations.length > 0 && (
                  <div className="citations">
                    <span className="citation-label"><Icon name="file" size={16} /> แหล่งข้อมูลอ้างอิง</span>
                    <div className="citation-grid">
                      {m.citations.map((c, i) => (
                        <button key={`${c.documentId}-${i}`} onClick={() => openCitation(c)} title="เปิดเอกสาร">
                          <span className="cite-num">{i + 1}</span>
                          <span className="pdf-mini">{c.fileType}</span>
                          <div>
                            <strong>{c.title}</strong>
                            <small>{c.category}{c.page ? ` · หน้า ${c.page}` : ''}</small>
                            <p>“{c.snippet}”</p>
                          </div>
                          <Icon name="external" size={16} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="feedback">
                  <span>คำตอบนี้มีประโยชน์ไหม?</span>
                  <button className={m.feedback === 'up' ? 'selected' : ''} onClick={() => giveFeedback(m, 'up')} aria-label="มีประโยชน์" aria-pressed={m.feedback === 'up'}><Icon name="thumb" size={16} /></button>
                  <button className={`dislike ${m.feedback === 'down' ? 'selected' : ''}`} onClick={() => giveFeedback(m, 'down')} aria-label="ไม่มีประโยชน์" aria-pressed={m.feedback === 'down'}><Icon name="thumb" size={16} /></button>
                  <i />
                  <button onClick={() => copy(m.content)}><Icon name="copy" size={16} /> คัดลอก</button>
                </div>
              </div>
            </div>
          ))}
          {sending && (
            <div className="message ai-message thinking">
              <div className="ai-avatar"><Robot compact /></div>
              <div><strong>Knowly AI</strong><p><span className="thinking-dots"><i /><i /><i /></span> AI กำลังค้นหาคำตอบจากคลังเอกสาร...</p></div>
            </div>
          )}
          {error && (
            <Alert onClose={() => setError(null)}>
              {error}{lastFailed && <> · <button className="inline-link" onClick={() => send(lastFailed)}>ลองอีกครั้ง</button></>}
            </Alert>
          )}
          <div ref={endRef} />
        </div>
      )}

      <form className="composer-wrap" onSubmit={submit}>
        <div className="composer">
          <input ref={inputRef} placeholder="พิมพ์คำถามของคุณที่นี่..." value={input} onChange={e => setInput(e.target.value)}
            maxLength={MAX_LEN} aria-label="คำถาม" disabled={sending} />
          <label className="topic-filter">
            <Icon name="filter" size={15} />
            <select value={category} onChange={e => setCategory(e.target.value)} aria-label="จำกัดหัวข้อ">
              <option value="">ทุกหัวข้อ</option>
              {categories.state === 'ready' && categories.data.categories.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          </label>
          <Button variant="icon" icon="send" type="submit" title="ส่งคำถาม" disabled={!input.trim()} loading={sending} />
        </div>
        <small>AI อาจให้คำตอบที่คลาดเคลื่อนได้ โปรดตรวจสอบข้อมูลจากเอกสารอ้างอิงเสมอ</small>
      </form>
    </div>
  )
}
