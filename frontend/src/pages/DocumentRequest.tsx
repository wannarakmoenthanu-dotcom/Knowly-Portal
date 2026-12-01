import { useState, type ReactNode } from 'react'
import { Icon } from '../components/Icon'
import { Badge, Button, Logo } from '../components/ui'
import { useAuth } from '../lib/auth'

// แบบฟอร์มคำร้องขอเอกสาร (HR-FRM-01) สำหรับพิมพ์ — ทำงานฝั่งเบราว์เซอร์ทั้งหมด ไม่ส่งข้อมูลไปที่เซิร์ฟเวอร์

function PaperSection({ number, title, note, children }: { number: string; title: string; note?: string; children: ReactNode }) {
  return <section className="paper-section"><div className="paper-section-title"><span>{number}</span><strong>{title}</strong>{note && <small>({note})</small>}</div>{children}</section>
}
function PaperCheck({ label, english }: { label: string; english?: string }) {
  return <div><span className="print-checkbox" /><span>{label}{english && <small> ({english})</small>}</span></div>
}
function SignatureBox({ title, hr = false }: { title: string; hr?: boolean }) {
  return (
    <div className="signature-box">
      <strong>{title}</strong><p>ลงชื่อ <span /></p>
      {hr ? <p className="approval-status">สถานะ: <i className="print-checkbox" /> อนุมัติ <i className="print-checkbox" /> ไม่อนุมัติ</p> : <p>(<span />)</p>}
      <p>วันที่ ____ / ____ / ______</p>
    </div>
  )
}

export default function DocumentRequest() {
  const { user } = useAuth()
  const [mode, setMode] = useState<'blank' | 'prefill'>('blank')
  const [name, setName] = useState(user?.name ?? '')
  const [employeeId, setEmployeeId] = useState('')
  const [department, setDepartment] = useState('')
  const [quantity, setQuantity] = useState('1')
  const filled = mode === 'prefill'
  const line = (value?: string) => (filled && value ? value : '')
  const qtyValid = /^\d{1,2}$/.test(quantity) && Number(quantity) >= 1

  return (
    <div className="request-page">
      <div className="request-page-head">
        <div>
          <div className="request-breadcrumb"><span>เอกสาร</span><Icon name="chevron" size={13} /><strong>แบบฟอร์มขอเอกสาร</strong></div>
          <h1>แบบฟอร์มขอเอกสาร</h1>
          <p>ตั้งค่าข้อมูลและพิมพ์แบบฟอร์มมาตรฐานขององค์กร</p>
        </div>
        <Badge tone="green"><Icon name="check" size={13} /> HR-FRM-01</Badge>
      </div>
      <div className="request-workspace">
        <aside className="request-controls card">
          <div className="control-title">
            <span className="control-title-icon"><Icon name="file" /></span>
            <div><h2>แบบฟอร์มคำร้องขอเอกสาร<br />และตั้งค่าการพิมพ์</h2><p>ข้อมูลจะแสดงในตัวอย่างทันที</p></div>
          </div>
          <div className="mode-block">
            <span>รูปแบบการกรอก</span>
            <div className="mode-toggle">
              <button className={mode === 'blank' ? 'active' : ''} onClick={() => setMode('blank')}><Icon name="print" size={15} /><span>แบบฟอร์มเปล่า<small>สำหรับพิมพ์เขียน</small></span></button>
              <button className={mode === 'prefill' ? 'active' : ''} onClick={() => setMode('prefill')}><Icon name="edit" size={15} /><span>กรอกข้อมูลล่วงหน้า<small>กรอกแบบดิจิทัล</small></span></button>
            </div>
          </div>
          <div className={`quick-fill ${mode === 'blank' ? 'dimmed' : ''}`}>
            <div className="quick-fill-head">
              <div><strong>ข้อมูลสำหรับกรอกล่วงหน้า</strong><small>{mode === 'blank' ? 'เปิดโหมด “กรอกข้อมูลล่วงหน้า” เพื่อใช้งาน' : 'ข้อมูลจะแสดงบนเอกสารตัวอย่าง'}</small></div>
              <Badge tone={mode === 'blank' ? 'neutral' : 'green'}>{mode === 'blank' ? 'ไม่บังคับ' : 'กำลังใช้งาน'}</Badge>
            </div>
            <label className="request-field"><span>ชื่อ-นามสกุล</span><input disabled={!filled} value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
            <div className="quick-row">
              <label className="request-field"><span>รหัสพนักงาน</span><input disabled={!filled} value={employeeId} maxLength={20} onChange={e => setEmployeeId(e.target.value)} /></label>
              <label className="request-field quantity"><span>จำนวนชุด</span><input type="number" min="1" max="99" disabled={!filled} value={quantity} onChange={e => setQuantity(e.target.value)} aria-invalid={!qtyValid} /></label>
            </div>
            {filled && !qtyValid && <small className="field-error">จำนวนชุดต้องเป็นตัวเลข 1–99</small>}
            <label className="request-field"><span>แผนก / ฝ่าย</span><input disabled={!filled} value={department} maxLength={80} onChange={e => setDepartment(e.target.value)} /></label>
          </div>
          <div className="request-tip"><Icon name="help" size={18} /><p><strong>ก่อนพิมพ์</strong> ตั้งค่ากระดาษเป็น A4 และเลือกขนาดจริง 100% · ต้องการไฟล์ PDF ให้เลือกปลายทาง “บันทึกเป็น PDF” ในหน้าพิมพ์</p></div>
          <div className="request-actions">
            <Button icon="print" onClick={() => window.print()} disabled={filled && !qtyValid}>สั่งพิมพ์ / บันทึกเป็น PDF</Button>
          </div>
        </aside>
        <section className="a4-preview-area">
          <div className="preview-toolbar">
            <div className="page-indicator"><Icon name="file" size={15} /> หน้า 1 / 1 <i /> ขนาด A4</div>
            <Badge tone="green"><Icon name="check" size={13} /> พร้อมสำหรับพิมพ์</Badge>
          </div>
          <div className="a4-scroll">
            <article className="a4-sheet" id="printable-request-form">
              <header className="form-paper-header">
                <div className="paper-company"><Logo /><div><strong>Knowly Corporation</strong><span>People & Culture Department</span></div></div>
                <div className="paper-document-title"><h2>แบบฟอร์มคำร้องขอเอกสาร<br />ภายในองค์กร</h2><span>INTERNAL DOCUMENT REQUEST FORM</span></div>
                <div className="paper-metadata"><p><strong>รหัสเอกสาร:</strong> HR-FRM-01</p><p><strong>วันที่:</strong> ____ / ____ / ______</p><p><strong>เลขที่รับ:</strong> ______________</p></div>
              </header>
              <div className="paper-intro">โปรดกรอกข้อมูลให้ครบถ้วนและชัดเจน เพื่อความรวดเร็วในการดำเนินการ</div>
              <PaperSection number="1" title="ข้อมูลผู้ยื่นคำร้อง">
                <div className="paper-fields">
                  <div className="paper-field wide"><span>ชื่อ-นามสกุล:</span><b>{line(name)}</b></div><div className="paper-field"><span>รหัสพนักงาน:</span><b>{line(employeeId)}</b></div>
                  <div className="paper-field wide"><span>ตำแหน่ง:</span><b /></div><div className="paper-field"><span>แผนก/ฝ่าย:</span><b>{line(department)}</b></div>
                  <div className="paper-field wide"><span>เบอร์โทรติดต่อ:</span><b /></div><div className="paper-field"><span>อีเมลองค์กร:</span><b /></div>
                </div>
              </PaperSection>
              <PaperSection number="2" title="เอกสารที่ต้องการขอ" note="โปรดทำเครื่องหมาย ✓ ในช่อง">
                <div className="paper-check-list">
                  <PaperCheck label="หนังสือรับรองเงินเดือน" english="Salary Certificate" />
                  <PaperCheck label="หนังสือรับรองการทำงาน" english="Employment Certificate" />
                  <PaperCheck label="สำเนาเอกสารสัญญาจ้าง / ทะเบียนประวัติพนักงาน" />
                  <PaperCheck label="แบบฟอร์มใบลา / เอกสารประกอบการลา" />
                  <div className="paper-other"><span className="print-checkbox" /> อื่นๆ (โปรดระบุ): <b /></div>
                </div>
                <div className="paper-options">
                  <div>ภาษา: <span className="print-checkbox" /> ไทย <span className="print-checkbox" /> อังกฤษ</div><i />
                  <div>จำนวน: <b>{filled && qtyValid ? quantity : ''}</b> ชุด</div><i />
                  <div>รับเอกสารแบบ: <span className="print-checkbox" /> ฉบับจริง (กระดาษ) <span className="print-checkbox" /> ไฟล์ PDF</div>
                </div>
              </PaperSection>
              <PaperSection number="3" title="วัตถุประสงค์ / รายละเอียดเพิ่มเติม"><div className="writing-lines"><span /><span /><span /></div></PaperSection>
              <PaperSection number="4" title="ช่องลงนามและอนุมัติ">
                <div className="signature-grid"><SignatureBox title="ผู้ยื่นคำร้อง" /><SignatureBox title="หัวหน้างาน / ผู้รับรอง" /><SignatureBox title="เจ้าหน้าที่ HR / ผู้ดำเนินการ" hr /></div>
              </PaperSection>
              <footer className="paper-footer"><span>เอกสารฉบับนี้พิมพ์จากระบบ Knowly AI Knowledge Support Portal — สำหรับใช้ภายในองค์กรเท่านั้น</span><strong>HR-FRM-01</strong></footer>
            </article>
          </div>
        </section>
      </div>
    </div>
  )
}
