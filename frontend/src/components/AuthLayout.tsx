import type { ReactNode } from 'react'
import { Logo, Robot } from './ui'

// โครงหน้าสำหรับ Login / Register / Forgot Password (แผงซ้ายตามแบบ Figma)
export default function AuthLayout({ chip, title, desc, children }: { chip: string; title: string; desc: string; children: ReactNode }) {
  return (
    <div className="login-page">
      <div className="login-card">
        <section className="login-brand-panel">
          <div className="login-brand"><Logo /><div><strong>Knowly</strong><span>AI Knowledge Portal</span></div></div>
          <div className="login-art"><span className="login-orbit o1" /><span className="login-orbit o2" /><Robot /></div>
          <div className="login-message">
            <span className="eyebrow">KNOWLEDGE, SIMPLIFIED</span>
            <h1>ทุกคำตอบขององค์กร<br />อยู่ใกล้กว่าที่เคย</h1>
            <p>ค้นหาความรู้ ถามคำถาม และเข้าถึงข้อมูลสำคัญได้อย่างรวดเร็วด้วย AI ที่ตอบจากเอกสารภายในองค์กรของคุณ พร้อมแหล่งอ้างอิง</p>
          </div>
          <div className="login-quote">“ให้ทุกวันทำงานง่ายขึ้น ด้วยความรู้ที่เข้าถึงได้”</div>
        </section>
        <section className="login-form-panel">
          <div className="mobile-logo"><Logo /><strong>Knowly</strong></div>
          <div className="login-form-wrap">
            <span className="welcome-chip">{chip}</span>
            <h2>{title}</h2>
            <p>{desc}</p>
            {children}
          </div>
          <footer>© {new Date().getFullYear()} Knowly · AI Knowledge Support Portal</footer>
        </section>
      </div>
    </div>
  )
}
