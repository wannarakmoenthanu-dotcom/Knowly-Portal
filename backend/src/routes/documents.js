'use strict';

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { db, logActivity } = require('../db');
const { requireAdmin } = require('../auth');
const processor = require('../ai/processor');
const { invalidate } = require('../ai/search');
const { HttpError, badRequest, notFound, str, check, requiredText, intParam, idParam, likePattern } = require('../http');

const router = express.Router();
fs.mkdirSync(config.uploadDir, { recursive: true });

const TYPES = {
    pdf: { label: 'PDF', mime: 'application/pdf' },
    docx: { label: 'DOCX', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
    txt: { label: 'TXT', mime: 'text/plain; charset=utf-8' },
    md: { label: 'MD', mime: 'text/plain; charset=utf-8' },
};

// แปลงแถวในฐานข้อมูลเป็นรูปแบบที่ Frontend ใช้
function toDocument(row) {
    return {
        id: row.id,
        title: row.title,
        description: row.description,
        category: row.category,
        fileType: row.file_type,
        fileName: row.file_name,
        size: row.size,
        status: row.status,
        error: row.error ?? null,
        updatedAt: row.updated_at,
        uploader: row.uploader_id ? { id: row.uploader_id, name: row.uploader_name ?? '—' } : undefined,
    };
}

const SELECT = `SELECT d.*, u.name AS uploader_name FROM documents d LEFT JOIN users u ON u.id = d.uploader_id`;

// ตรวจว่าเนื้อไฟล์ตรงกับนามสกุลจริง ไม่ใช่แค่เปลี่ยนชื่อไฟล์
function checkContent(ext, buf) {
    if (ext === 'pdf') return buf.subarray(0, 5).toString('latin1') === '%PDF-';
    if (ext === 'docx') return buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
    try {
        new TextDecoder('utf-8', { fatal: true }).decode(buf);
        return !buf.includes(0);
    } catch {
        return false;
    }
}

// ---------- หมวดหมู่ ----------
router.get('/categories', (req, res) => {
    const rows = db.prepare(`SELECT category AS name, COUNT(*) AS count FROM documents WHERE status <> 'failed' GROUP BY category ORDER BY category`).all();
    res.json({ categories: rows });
});

// ---------- รายการเอกสาร ----------
// ?q= &category= &status= (admin) &sort=recent|title &page= &limit= &scope=admin
router.get('/documents', (req, res) => {
    const admin = req.query.scope === 'admin';
    if (admin && req.user.role !== 'admin') throw new HttpError(403, 'เฉพาะผู้ดูแลระบบเท่านั้น', 'FORBIDDEN');

    const where = [];
    const params = [];
    if (!admin) where.push(`d.status <> 'failed'`);
    const q = str(req.query.q).slice(0, 200);
    if (q) {
        where.push(`(d.title LIKE ? ESCAPE '\\' OR d.description LIKE ? ESCAPE '\\' OR d.category LIKE ? ESCAPE '\\')`);
        params.push(likePattern(q), likePattern(q), likePattern(q));
    }
    const category = str(req.query.category);
    if (category) { where.push('d.category = ?'); params.push(category); }
    const status = str(req.query.status);
    if (admin && ['ready', 'processing', 'failed'].includes(status)) { where.push('d.status = ?'); params.push(status); }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const order = req.query.sort === 'title' ? 'd.title COLLATE NOCASE ASC' : 'd.updated_at DESC, d.id DESC';
    const limit = intParam(req.query.limit, { min: 1, max: 50, fallback: 12 });
    const page = intParam(req.query.page, { min: 1, fallback: 1 });

    const total = db.prepare(`SELECT COUNT(*) AS n FROM documents d ${whereSql}`).get(...params).n;
    const rows = db.prepare(`${SELECT} ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...params, limit, (page - 1) * limit);

    const body = { documents: rows.map(toDocument), total, page, limit };
    if (admin) {
        const counts = { ready: 0, processing: 0, failed: 0 };
        for (const r of db.prepare('SELECT status, COUNT(*) AS n FROM documents GROUP BY status').all()) counts[r.status] = r.n;
        body.counts = counts;
    }
    res.json(body);
});

function findDocument(id, user) {
    const row = db.prepare(`${SELECT} WHERE d.id = ?`).get(idParam(id));
    if (!row || (row.status === 'failed' && user.role !== 'admin')) throw notFound('ไม่พบเอกสาร');
    return row;
}

router.get('/documents/:id', (req, res) => {
    res.json(toDocument(findDocument(req.params.id, req.user)));
});

// เปิดดู / ดาวน์โหลดไฟล์ (ต้องเข้าสู่ระบบ)
router.get('/documents/:id/file', (req, res) => {
    const row = findDocument(req.params.id, req.user);
    const filePath = path.join(config.uploadDir, row.stored_name);
    if (!fs.existsSync(filePath)) throw notFound('ไม่พบไฟล์ของเอกสารนี้');
    const ext = path.extname(row.stored_name).slice(1);
    const download = req.query.download === '1' || ext === 'docx';
    const encoded = encodeURIComponent(row.file_name);
    res.setHeader('Content-Type', TYPES[ext]?.mime ?? 'application/octet-stream');
    res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="document.${ext}"; filename*=UTF-8''${encoded}`);
    res.setHeader('Cache-Control', 'private, no-store');
    fs.createReadStream(filePath).pipe(res);
});

// ---------- อัปโหลด (Admin) ----------
// ไฟล์ส่งมาเป็น body ตรง ๆ (application/octet-stream) ข้อมูลอื่นส่งทาง query string
router.post(
    '/documents',
    requireAdmin,
    express.raw({ type: 'application/octet-stream', limit: config.maxUploadBytes }),
    (req, res) => {
        const { title, category, description, filename } = req.query;
        const fileName = path.basename(str(filename)).slice(0, 200);
        const ext = path.extname(fileName).slice(1).toLowerCase();
        check({
            title: requiredText(title, 'ชื่อเอกสาร', 150),
            category: requiredText(category, 'หมวดหมู่', 60),
            description: str(description).length > 300 ? 'คำอธิบายต้องไม่เกิน 300 ตัวอักษร' : null,
            file: !fileName ? 'กรุณาเลือกไฟล์เอกสาร' : !TYPES[ext] ? 'รองรับเฉพาะไฟล์ PDF, DOCX, TXT และ Markdown (.md)' : null,
        });
        const buf = req.body;
        if (!Buffer.isBuffer(buf) || buf.length === 0) throw badRequest('ไม่พบข้อมูลไฟล์ หรือไฟล์ว่างเปล่า', { file: 'ไม่พบข้อมูลไฟล์ หรือไฟล์ว่างเปล่า' });
        if (!checkContent(ext, buf)) throw badRequest('เนื้อไฟล์ไม่ตรงกับนามสกุลไฟล์', { file: 'เนื้อไฟล์ไม่ตรงกับนามสกุลไฟล์ หรือไฟล์เสียหาย' });

        const storedName = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
        fs.writeFileSync(path.join(config.uploadDir, storedName), buf, { flag: 'wx' });
        let id;
        try {
            id = db.prepare(`
                INSERT INTO documents (title, description, category, file_type, file_name, stored_name, size, uploader_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).run(str(title), str(description), str(category), TYPES[ext].label, fileName, storedName, buf.length, req.user.id).lastInsertRowid;
        } catch (err) {
            fs.rmSync(path.join(config.uploadDir, storedName), { force: true });
            throw err;
        }
        logActivity('upload', `อัปโหลดเอกสาร “${str(title)}”`, req.user.id);
        processor.enqueue(Number(id)); // อ่านข้อความ → แบ่ง chunk → สร้าง embedding ในเบื้องหลัง
        res.status(201).json({ status: 'ok', document: toDocument(db.prepare(`${SELECT} WHERE d.id = ?`).get(id)) });
    }
);

// ---------- แก้ไข / ลบ (Admin) ----------
router.patch('/documents/:id', requireAdmin, (req, res) => {
    const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(idParam(req.params.id));
    if (!row) throw notFound('ไม่พบเอกสาร');
    const { title, category, description } = req.body ?? {};
    check({
        title: requiredText(title, 'ชื่อเอกสาร', 150),
        category: requiredText(category, 'หมวดหมู่', 60),
        description: str(description).length > 300 ? 'คำอธิบายต้องไม่เกิน 300 ตัวอักษร' : null,
    });
    db.prepare('UPDATE documents SET title = ?, category = ?, description = ?, updated_at = ? WHERE id = ?')
        .run(str(title), str(category), str(description), new Date().toISOString(), row.id);
    invalidate();
    logActivity('edit', `แก้ไขข้อมูลเอกสาร “${str(title)}”`, req.user.id);
    res.json({ status: 'ok', document: toDocument(db.prepare(`${SELECT} WHERE d.id = ?`).get(row.id)) });
});

router.delete('/documents/:id', requireAdmin, (req, res) => {
    const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(idParam(req.params.id));
    if (!row) throw notFound('ไม่พบเอกสาร');
    db.prepare('DELETE FROM documents WHERE id = ?').run(row.id); // ลบ chunk ด้วย (ON DELETE CASCADE)
    fs.rmSync(path.join(config.uploadDir, row.stored_name), { force: true });
    invalidate();
    logActivity('delete', `ลบเอกสาร “${row.title}”`, req.user.id);
    res.json({ status: 'ok' });
});

// ประมวลผลใหม่ (เช่น หลังตั้งค่า GEMINI_API_KEY หรือแก้ปัญหาไฟล์)
router.post('/documents/:id/reprocess', requireAdmin, (req, res) => {
    const row = db.prepare('SELECT id, title FROM documents WHERE id = ?').get(idParam(req.params.id));
    if (!row) throw notFound('ไม่พบเอกสาร');
    db.prepare(`UPDATE documents SET status = 'processing', error = NULL WHERE id = ?`).run(row.id);
    invalidate();
    processor.enqueue(row.id);
    res.json({ status: 'ok' });
});

module.exports = router;
