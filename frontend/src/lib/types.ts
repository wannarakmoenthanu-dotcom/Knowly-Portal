// รูปแบบข้อมูลที่ Frontend คาดหวังจาก Backend (สัญญา API ที่จะพัฒนาใน Phase 3–5)

export type DocumentStatus = 'processing' | 'ready' | 'failed'

export type DocumentItem = {
  id: number
  title: string
  description: string
  category: string
  fileType: string // PDF | DOCX | TXT | MD
  fileName: string
  size: number // bytes
  status: DocumentStatus
  error?: string | null
  updatedAt: string
  uploader?: { id: number; name: string }
}

export type Category = { name: string; count: number }

export type Citation = {
  documentId: number
  title: string
  category: string
  fileType: string
  page?: number | null
  snippet: string
}

export type ChatMessage = {
  id: number
  role: 'user' | 'assistant'
  content: string
  citations?: Citation[]
  feedback?: 'up' | 'down' | null
  createdAt: string
}

export type ConversationSummary = { id: number; title: string; updatedAt: string; messageCount: number }
export type Conversation = { id: number; title: string; messages: ChatMessage[] }

export type AdminUser = {
  id: number
  name: string
  email: string
  role: 'user' | 'admin'
  active: boolean
  createdAt: string
  lastLoginAt?: string | null
}

export type Activity = { id: number; type: string; text: string; user?: string; createdAt: string }

export type AdminStats = {
  users: number
  documents: number
  questions: number
  feedback: { up: number; down: number }
  questionsByDay: { date: string; count: number }[]
  recentActivity: Activity[]
}

export const fileColor = (t = '') => (/pdf/i.test(t) ? 'red' : /docx?/i.test(t) ? 'blue' : /md|txt/i.test(t) ? 'green' : 'neutral')

export function formatSize(bytes: number) {
  if (!bytes) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export const statusLabel: Record<DocumentStatus, string> = { processing: 'กำลังประมวลผล', ready: 'พร้อมใช้งาน', failed: 'ประมวลผลไม่สำเร็จ' }
