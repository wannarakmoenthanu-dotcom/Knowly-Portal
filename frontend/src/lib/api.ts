// ตัวช่วยเรียก API ของ Backend ทั้งหมดผ่านที่เดียว

export class ApiError extends Error {
  status: number
  code?: string
  fields?: Record<string, string>
  constructor(message: string, status: number, code?: string, fields?: Record<string, string>) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields
  }
}

export const UNAUTHORIZED_EVENT = 'knowly:unauthorized'

async function parse(res: Response, path: string) {
  let data: any = null
  try { data = await res.json() } catch { /* ไม่มี body หรือไม่ใช่ JSON */ }
  // session หมดอายุระหว่างใช้งาน (ยกเว้นตอนเช็ก/ล็อกอินเอง)
  if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
  if (!res.ok) throw new ApiError(data?.message || `เกิดข้อผิดพลาด (${res.status})`, res.status, data?.code, data?.fields)
  return data
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: 'include',
    })
  } catch {
    throw new ApiError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบว่า Backend ทำงานอยู่', 0, 'NETWORK')
  }
  return parse(res, path) as Promise<T>
}

// อัปโหลดไฟล์พร้อมรายงานความคืบหน้า (fetch ยังรายงาน progress ของการอัปโหลดไม่ได้ จึงใช้ XHR)
// ไฟล์ส่งเป็น body ตรง ๆ ส่วนข้อมูลอื่น (ชื่อ หมวดหมู่ ฯลฯ) ส่งทาง query string
export function uploadWithProgress<T>(path: string, file: File, fields: Record<string, string>, onProgress: (percent: number) => void): { promise: Promise<T>; abort: () => void } {
  const xhr = new XMLHttpRequest()
  const query = new URLSearchParams({ ...fields, filename: file.name })
  const promise = new Promise<T>((resolve, reject) => {
    xhr.open('POST', `/api${path}?${query}`)
    xhr.withCredentials = true
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)) }
    xhr.onload = () => {
      let data: any = null
      try { data = JSON.parse(xhr.responseText) } catch { /* ignore */ }
      if (xhr.status === 401) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as T)
      else reject(new ApiError(data?.message || `อัปโหลดไม่สำเร็จ (${xhr.status})`, xhr.status, data?.code, data?.fields))
    }
    xhr.onerror = () => reject(new ApiError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้', 0, 'NETWORK'))
    xhr.onabort = () => reject(new ApiError('ยกเลิกการอัปโหลดแล้ว', 0, 'ABORTED'))
    xhr.send(file)
  })
  return { promise, abort: () => xhr.abort() }
}
