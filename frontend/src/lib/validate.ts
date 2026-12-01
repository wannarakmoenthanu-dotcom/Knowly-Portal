// กฎตรวจสอบข้อมูลฟอร์มที่ใช้ร่วมกัน (Backend จะตรวจซ้ำอีกชั้นเสมอ)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function validateEmail(value: string): string | null {
  const v = value.trim()
  if (!v) return 'กรุณากรอกอีเมล'
  if (v.length > 254 || !EMAIL_RE.test(v)) return 'รูปแบบอีเมลไม่ถูกต้อง'
  return null
}

export function validatePassword(value: string): string | null {
  if (!value) return 'กรุณากรอกรหัสผ่าน'
  if (value.length < 8) return 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร'
  if (value.length > 128) return 'รหัสผ่านยาวเกินไป'
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'รหัสผ่านต้องมีทั้งตัวอักษรและตัวเลข'
  return null
}

export function validateName(value: string): string | null {
  const v = value.trim()
  if (!v) return 'กรุณากรอกชื่อ'
  if (v.length < 2) return 'ชื่อสั้นเกินไป'
  if (v.length > 100) return 'ชื่อยาวเกินไป (ไม่เกิน 100 ตัวอักษร)'
  return null
}

export function required(value: string, label: string, max?: number): string | null {
  const v = value.trim()
  if (!v) return `กรุณากรอก${label}`
  if (max && v.length > max) return `${label}ต้องไม่เกิน ${max} ตัวอักษร`
  return null
}
