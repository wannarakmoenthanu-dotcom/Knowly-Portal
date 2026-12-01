import { useNavigate } from 'react-router-dom'
import { Button, EmptyState, PageHeader } from '../components/ui'
import type { IconName } from '../components/Icon'

// หน้าชั่วคราวสำหรับเมนูที่ยังไม่ได้พัฒนา เพื่อให้ Navigation ใช้งานได้ครบตั้งแต่ตอนนี้
export default function ComingSoon({ title, eyebrow, icon = 'file', phase }: { title: string; eyebrow?: string; icon?: IconName; phase: string }) {
  const navigate = useNavigate()
  return (
    <div className="page">
      <PageHeader eyebrow={eyebrow} title={title} />
      <section className="card">
        <EmptyState icon={icon} title="หน้านี้กำลังพัฒนา" desc={`จะเปิดใช้งานใน ${phase}`}
          action={<Button variant="secondary" icon="home" onClick={() => navigate('/')}>กลับหน้าหลัก</Button>} />
      </section>
    </div>
  )
}
