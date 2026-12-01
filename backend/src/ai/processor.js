'use strict';

// คิวประมวลผลเอกสาร: อ่านข้อความ → แบ่ง chunk → สร้าง embedding → บันทึก → สถานะ ready
// ทำทีละเอกสารในเบื้องหลัง ผู้ใช้ไม่ต้องรอหลังกดอัปโหลด

const path = require('path');
const config = require('../config');
const { db, transaction, logActivity } = require('../db');
const { extractText, ExtractError } = require('./extract');
const { chunkPages } = require('./chunk');
const gemini = require('./gemini');
const { invalidate } = require('./search');

const queue = [];
let running = false;
let idle = Promise.resolve();
let resolveIdle = null;

function enqueue(documentId) {
    if (!queue.includes(documentId)) queue.push(documentId);
    if (!running) {
        idle = new Promise((r) => { resolveIdle = r; });
        run();
    }
}

async function run() {
    running = true;
    while (queue.length) {
        const id = queue.shift();
        try {
            await processDocument(id);
        } catch (err) {
            console.error(`[ประมวลผลเอกสาร ${id}]`, err);
        }
    }
    running = false;
    resolveIdle?.();
}

const setStatus = (id, status, error = null) =>
    db.prepare('UPDATE documents SET status = ?, error = ?, updated_at = ? WHERE id = ?').run(status, error, new Date().toISOString(), id);

async function processDocument(id) {
    const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
    if (!doc) return; // ถูกลบไปก่อนถึงคิว
    setStatus(id, 'processing');
    invalidate();

    let pages;
    try {
        pages = await extractText(path.join(config.uploadDir, doc.stored_name), path.extname(doc.stored_name).slice(1));
    } catch (err) {
        const msg = err instanceof ExtractError ? err.message : 'อ่านข้อความจากไฟล์ไม่สำเร็จ';
        if (!(err instanceof ExtractError)) console.error(err);
        setStatus(id, 'failed', msg);
        logActivity('process', `ประมวลผลเอกสาร “${doc.title}” ไม่สำเร็จ: ${msg}`, null);
        return;
    }

    const chunks = chunkPages(pages);
    let embeddings = null;
    let warning = null;
    if (gemini.isConfigured()) {
        try {
            embeddings = await gemini.embed(chunks.map((c) => `${doc.title}\n${c.content}`));
        } catch (err) {
            warning = `สร้าง embedding ไม่สำเร็จ ค้นหาได้เฉพาะแบบคำสำคัญ: ${err.message}`;
        }
    } else {
        warning = 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY — ค้นหาได้เฉพาะแบบคำสำคัญ (กด "ประมวลผลใหม่" หลังตั้งค่า)';
    }

    // เอกสารอาจถูกลบระหว่างรอ AI
    if (!db.prepare('SELECT 1 FROM documents WHERE id = ?').get(id)) return;

    transaction(() => {
        db.prepare('DELETE FROM document_chunks WHERE document_id = ?').run(id);
        const insert = db.prepare('INSERT INTO document_chunks (document_id, chunk_index, page, content, embedding) VALUES (?, ?, ?, ?, ?)');
        chunks.forEach((c, i) => {
            const emb = embeddings ? new Uint8Array(embeddings[i].buffer, embeddings[i].byteOffset, embeddings[i].byteLength) : null;
            insert.run(id, i, c.page, c.content, emb);
        });
        setStatus(id, 'ready', warning);
    });
    invalidate();
    logActivity('process', `เอกสาร “${doc.title}” พร้อมให้ AI ใช้งาน (${chunks.length} ส่วน)`, null);
}

// เริ่มเซิร์ฟเวอร์ใหม่: ประมวลผลเอกสารที่ค้างอยู่ต่อ
function resumePending() {
    for (const r of db.prepare(`SELECT id FROM documents WHERE status = 'processing' ORDER BY id`).all()) enqueue(r.id);
}

module.exports = { enqueue, resumePending, waitIdle: () => idle };
