import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Badge, Button, EmptyState, PageHeader, Spinner } from '../components/ui'
import { fileColor, formatDate, formatSize, statusLabel, type Category, type DocumentItem } from '../lib/types'
import { useApi } from '../lib/useApi'

const PAGE_SIZE = 12

export default function Documents() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const sort = params.get('sort') ?? 'recent'
  const docId = params.get('doc')
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [search, setSearch] = useState(q)
  useEffect(() => setSearch(q), [q])

  const query = new URLSearchParams({ ...(q && { q }), ...(category && { category }), sort, page: String(page), limit: String(PAGE_SIZE) })
  const docs = useApi<{ documents: DocumentItem[]; total: number }>(`/documents?${query}`)
  const categories = useApi<{ categories: Category[] }>('/categories')
  const preview = useApi<DocumentItem>(docId ? `/documents/${docId}` : null)

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) v ? next.set(k, v) : next.delete(k)
    if (!('page' in patch)) next.delete('page')
    setParams(next)
  }

  function submitSearch(e: FormEvent) { e.preventDefault(); update({ q: search.trim() || null }) }
  const askAbout = (d: DocumentItem) => navigate('/chat', { state: { prompt: `สรุปเนื้อหาสำคัญของเอกสาร “${d.title}”` } })
  const fileUrl = (d: DocumentItem, download = false) => `/api/documents/${d.id}/file${download ? '?download=1' : ''}`
  const total = docs.state === 'ready' ? docs.data.total : 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="page">
      <PageHeader eyebrow="KNOWLEDGE LIBRARY" title="คลังเอกสาร" desc="ค้นหาและเข้าถึงความรู้ภายในองค์กรได้จากที่เดียว"
        action={<Button icon="sparkle" onClick={() => navigate('/chat')}>ถาม AI จากเอกสาร</Button>} />

      <form className="library-toolbar" onSubmit={submitSearch} role="search">
        <div className="library-search">
          <Icon name="search" />
          <input placeholder="ค้นหาจากชื่อเอกสาร คำอธิบาย หรือหมวดหมู่..." value={search} onChange={e => setSearch(e.target.value)} maxLength={200} aria-label="ค้นหาเอกสาร" />
          {q && <button type="button" className="clear-btn" onClick={() => { setSearch(''); update({ q: null }) }} aria-label="ล้างคำค้น"><Icon name="close" size={16} /></button>}
        </div>
        <Button type="submit" variant="secondary" icon="search">ค้นหา</Button>
      </form>

      <div className="filter-row">
        <button className={!category ? 'active' : ''} onClick={() => update({ category: null })}>ทั้งหมด</button>
        {categories.state === 'ready' && categories.data.categories.map(c => (
          <button key={c.name} className={category === c.name ? 'active' : ''} onClick={() => update({ category: c.name })}>{c.name}<span>{c.count}</span></button>
        ))}
      </div>

      <div className="results-meta">
        <span>{docs.state === 'ready' ? <>พบเอกสาร <strong>{total.toLocaleString('th-TH')}</strong> รายการ{q && <> สำหรับ “{q}”</>}</> : ' '}</span>
        <label className="sort-select">
          <Icon name="calendar" size={16} />
          <select value={sort} onChange={e => update({ sort: e.target.value })} aria-label="เรียงลำดับ">
            <option value="recent">อัปเดตล่าสุด</option>
            <option value="title">ชื่อเอกสาร (ก–ฮ)</option>
          </select>
        </label>
      </div>

      {docs.state === 'loading' && <div className="card card-loading"><Spinner /> กำลังโหลดเอกสาร...</div>}
      {docs.state === 'error' && (
        <section className="card"><EmptyState icon="alert" title="โหลดรายการเอกสารไม่สำเร็จ" desc={docs.message}
          action={<Button variant="secondary" onClick={docs.reload}>ลองอีกครั้ง</Button>} /></section>
      )}
      {docs.state === 'ready' && docs.data.documents.length === 0 && (
        <section className="card"><EmptyState icon="search" title={q || category ? 'ไม่พบเอกสารที่ตรงกับเงื่อนไข' : 'ยังไม่มีเอกสารในคลัง'}
          desc={q || category ? 'ลองเปลี่ยนคำค้นหรือหมวดหมู่' : 'เมื่อผู้ดูแลระบบอัปโหลดเอกสาร จะแสดงที่นี่'} /></section>
      )}
      {docs.state === 'ready' && docs.data.documents.length > 0 && (
        <>
          <div className="document-grid">
            {docs.data.documents.map(d => (
              <article className="document-card" key={d.id}>
                <div className="document-card-top">
                  <span className={`file-type ${fileColor(d.fileType)}`}><Icon name="file" size={25} /><b>{d.fileType}</b></span>
                  {d.status !== 'ready' && <Badge tone={d.status === 'failed' ? 'neutral' : 'amber'}>{statusLabel[d.status]}</Badge>}
                </div>
                <Badge tone="cream">{d.category}</Badge>
                <h3>{d.title}</h3>
                <p>{d.description || 'ไม่มีคำอธิบาย'}</p>
                <div className="document-meta"><span>อัปเดต {formatDate(d.updatedAt)}</span><span>·</span><span>{formatSize(d.size)}</span></div>
                <div className="document-actions">
                  <Button variant="secondary" icon="eye" onClick={() => update({ doc: String(d.id) })}>ดูรายละเอียด</Button>
                  <a className="button button-icon" href={fileUrl(d, true)} title="ดาวน์โหลด" aria-label={`ดาวน์โหลด ${d.title}`}><Icon name="download" size={18} /></a>
                  <button className="ask-doc" onClick={() => askAbout(d)}><Icon name="sparkle" size={16} /> ถาม AI เกี่ยวกับเอกสารนี้</button>
                </div>
              </article>
            ))}
          </div>
          {pages > 1 && (
            <div className="pagination plain">
              <span>หน้า {page} จาก {pages}</span>
              <div>
                <button disabled={page <= 1} onClick={() => update({ page: String(page - 1) })} aria-label="หน้าก่อนหน้า">‹</button>
                <button disabled={page >= pages} onClick={() => update({ page: String(page + 1) })} aria-label="หน้าถัดไป">›</button>
              </div>
            </div>
          )}
        </>
      )}

      {docId && (
        <div className="overlay" onMouseDown={e => e.target === e.currentTarget && update({ doc: null })}>
          <div className="preview-drawer" role="dialog" aria-modal="true" aria-label="รายละเอียดเอกสาร">
            {preview.state === 'loading' && <div className="card-loading"><Spinner /> กำลังโหลด...</div>}
            {preview.state === 'error' && (
              <>
                <div className="preview-head"><div><strong>ไม่พบเอกสาร</strong></div><button onClick={() => update({ doc: null })} aria-label="ปิด"><Icon name="close" /></button></div>
                <EmptyState icon="alert" title="เปิดเอกสารไม่สำเร็จ" desc={preview.message} />
              </>
            )}
            {preview.state === 'ready' && (() => {
              const d = preview.data
              return (
                <>
                  <div className="preview-head">
                    <div><span className="pdf-mini">{d.fileType}</span><div><strong>{d.title}</strong><p>{d.category} · อัปเดต {formatDate(d.updatedAt)}</p></div></div>
                    <button onClick={() => update({ doc: null })} aria-label="ปิด"><Icon name="close" /></button>
                  </div>
                  <div className="preview-body">
                    {d.fileType === 'PDF'
                      ? <iframe className="pdf-frame" src={fileUrl(d)} title={d.title} />
                      : (
                        <div className="doc-details">
                          <h3>รายละเอียด</h3>
                          <p>{d.description || 'ไม่มีคำอธิบาย'}</p>
                          <dl>
                            <dt>ชื่อไฟล์</dt><dd>{d.fileName}</dd>
                            <dt>หมวดหมู่</dt><dd>{d.category}</dd>
                            <dt>สถานะ</dt><dd>{statusLabel[d.status]}</dd>
                            {d.uploader && <><dt>ผู้อัปโหลด</dt><dd>{d.uploader.name}</dd></>}
                          </dl>
                          <p className="muted-note">ไฟล์ประเภท {d.fileType} แสดงตัวอย่างในเบราว์เซอร์ไม่ได้ กรุณาดาวน์โหลดเพื่อเปิดดู</p>
                        </div>
                      )}
                  </div>
                  <div className="preview-footer">
                    <div><span>ขนาดไฟล์</span><strong>{formatSize(d.size)}</strong></div>
                    <Button variant="secondary" icon="sparkle" onClick={() => askAbout(d)}>ถาม AI</Button>
                    <a className="button button-primary" href={fileUrl(d, true)}><Icon name="download" size={18} /> ดาวน์โหลด</a>
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}
    </div>
  )
}
