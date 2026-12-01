'use strict';

// ค้นหาส่วนของเอกสารที่เกี่ยวข้องกับคำถาม แบบผสม (Hybrid)
//  - ความหมาย (semantic): เทียบ embedding ด้วย cosine similarity
//  - คำสำคัญ (keyword): BM25 โดยตัดคำภาษาไทยด้วย Intl.Segmenter
// ถ้ายังไม่มี embedding (เช่น ยังไม่ได้ตั้งค่า API key) จะใช้แบบคำสำคัญอย่างเดียว

const { db } = require('../db');

const segmenter = new Intl.Segmenter(['th', 'en'], { granularity: 'word' });
const STOPWORDS = new Set([
    'the', 'a', 'an', 'is', 'are', 'of', 'to', 'in', 'and', 'or', 'for', 'on', 'how', 'what', 'do', 'does',
    'ที่', 'และ', 'หรือ', 'ของ', 'ใน', 'การ', 'ความ', 'ได้', 'ให้', 'เป็น', 'มี', 'ไหม', 'อะไร', 'อย่างไร',
    'ยังไง', 'บ้าง', 'กี่', 'คือ', 'จะ', 'ต้อง', 'กับ', 'จาก', 'แล้ว', 'ไม่', 'นี้', 'นั้น', 'ครับ', 'ค่ะ',
    'คะ', 'ฉัน', 'ผม', 'เรา', 'ที่ไหน', 'เท่าไหร่', 'เท่าไร', 'ไหน', 'ใคร', 'เมื่อไร', 'เมื่อไหร่', 'ล่ะ',
]);

function tokenize(text) {
    const out = [];
    for (const s of segmenter.segment(String(text).toLowerCase())) {
        if (!s.isWordLike) continue;
        const w = s.segment.trim();
        if (w && !STOPWORDS.has(w)) out.push(w);
    }
    return out;
}

// ---------- แคชข้อมูล chunk ในหน่วยความจำ (โหลดใหม่เมื่อเอกสารเปลี่ยน) ----------
let cache = null;
function invalidate() { cache = null; }

function load() {
    if (cache) return cache;
    const rows = db.prepare(`
        SELECT c.id, c.document_id, c.page, c.content, c.embedding,
               d.title, d.category, d.file_type
        FROM document_chunks c JOIN documents d ON d.id = c.document_id
        WHERE d.status = 'ready'
    `).all();
    const df = new Map();
    let totalLen = 0;
    const chunks = rows.map((r) => {
        const tokens = tokenize(`${r.title}\n${r.content}`);
        const tf = new Map();
        for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
        for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
        totalLen += tokens.length;
        const emb = r.embedding ? new Float32Array(Uint8Array.from(r.embedding).buffer) : null; // คัดลอกเพื่อให้ตำแหน่งหน่วยความจำตรงแนว
        return {
            id: r.id, documentId: r.document_id, page: r.page, content: r.content,
            title: r.title, category: r.category, fileType: r.file_type,
            tf, len: tokens.length, embedding: emb,
        };
    });
    cache = { chunks, df, avgLen: chunks.length ? totalLen / chunks.length : 1 };
    return cache;
}

function bm25(chunk, terms, df, n, avgLen, k1 = 1.2, b = 0.75) {
    let score = 0;
    let matched = 0;
    for (const t of terms) {
        const f = chunk.tf.get(t);
        if (!f) continue;
        matched++;
        const idf = Math.log(1 + (n - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * chunk.len) / avgLen)));
    }
    return { score, coverage: terms.length ? matched / terms.length : 0 };
}

function cosine(a, b) {
    if (!a || !b || a.length !== b.length) return null;
    let dot = 0;
    for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
    return dot; // เวกเตอร์ถูก normalize แล้ว
}

/**
 * @param {string} query
 * @param {{ queryEmbedding?: Float32Array|null, category?: string, limit?: number, minSimilarity?: number }} opts
 * @returns {{ chunk, score, similarity, keyword }[]}  เรียงจากเกี่ยวข้องมากไปน้อย (ว่าง = ไม่พบข้อมูลที่เกี่ยวข้อง)
 */
function search(query, { queryEmbedding = null, category, limit = 6, minSimilarity = 0.55 } = {}) {
    const { chunks, df, avgLen } = load();
    const pool = category ? chunks.filter((c) => c.category === category) : chunks;
    if (!pool.length) return [];

    const terms = [...new Set(tokenize(query))];
    const scored = pool.map((chunk) => {
        const kw = bm25(chunk, terms, df, chunks.length, avgLen);
        return { chunk, kwScore: kw.score, coverage: kw.coverage, similarity: cosine(queryEmbedding, chunk.embedding) };
    });
    const maxKw = Math.max(0, ...scored.map((s) => s.kwScore)) || 1;

    const results = [];
    for (const s of scored) {
        const keyword = s.kwScore / maxKw;
        let score;
        let relevant;
        if (s.similarity !== null) {
            score = 0.7 * s.similarity + 0.3 * keyword;
            relevant = s.similarity >= minSimilarity || (keyword >= 0.6 && s.coverage >= 0.5);
        } else {
            score = keyword;
            relevant = s.kwScore > 0 && s.coverage >= 0.4;
        }
        if (relevant) results.push({ chunk: s.chunk, score, similarity: s.similarity, keyword });
    }
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, limit);
}

module.exports = { search, tokenize, invalidate };
