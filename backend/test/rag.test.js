'use strict';

// ทดสอบระบบ RAG ทั้งเส้นทาง: อัปโหลด → ประมวลผล → ค้นหา → ตอบพร้อมแหล่งอ้างอิง
// ใช้ Gemini จำลอง (ไม่เรียก API จริง ไม่เสียโควตา)

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'knowly-rag-'));
process.env.DB_PATH = path.join(tmp, 'test.db');
process.env.UPLOAD_DIR = path.join(tmp, 'uploads');
process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = 'test-key';

// ---------- Gemini จำลอง ----------
const { tokenize } = require('../src/ai/search');
function fakeVector(text) {
    const v = new Array(768).fill(0);
    for (const t of tokenize(text)) {
        let h = 0;
        for (const ch of t) h = (h * 31 + ch.codePointAt(0)) >>> 0;
        v[h % 768] += 1;
    }
    return v;
}
const calls = { embed: 0, generate: 0, lastPrompt: '' };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return realFetch(url, init);
    assert.equal(init.headers['x-goog-api-key'], 'test-key');
    const body = JSON.parse(init.body);
    const json = (obj) => new Response(JSON.stringify(obj), { status: 200, headers: { 'content-type': 'application/json' } });
    if (String(url).endsWith(':batchEmbedContents')) {
        calls.embed++;
        return json({ embeddings: body.requests.map((r) => ({ values: fakeVector(r.content.parts[0].text) })) });
    }
    calls.generate++;
    const prompt = body.contents.at(-1).parts[0].text;
    calls.lastPrompt = prompt;
    assert.match(body.systemInstruction.parts[0].text, /NO_ANSWER/);
    const text = /ลาพักร้อน/.test(prompt) && /ลาพักร้อน/.test(prompt.split('คำถาม:')[1] ?? '')
        ? 'พนักงานลาพักร้อนได้ปีละ 10 วัน [1] และต้องแจ้งล่วงหน้า 3 วัน [1][9]'
        : 'NO_ANSWER';
    return json({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] });
};

const app = require('../src/server');
const processor = require('../src/ai/processor');
const { resolveCitations } = require('../src/ai/rag');
const { chunkPages } = require('../src/ai/chunk');

let base;
let server;
let cookie = '';
async function call(method, url, body, raw) {
    const res = await realFetch(base + url, {
        method,
        headers: { ...(cookie && { cookie }), 'content-type': raw ? 'application/octet-stream' : 'application/json' },
        body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, data: await res.json() };
}

before(async () => {
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${server.address().port}/api`;
    await call('POST', '/auth/register', { name: 'แอดมิน ทดสอบ', email: 'a@test.co', password: 'admin1234' });
    await call('POST', '/auth/login', { email: 'a@test.co', password: 'admin1234' });
});
after(() => { server.close(); globalThis.fetch = realFetch; fs.rmSync(tmp, { recursive: true, force: true }); });

test('ตัดคำภาษาไทยได้', () => {
    const t = tokenize('พนักงานลาพักร้อนได้กี่วัน');
    assert.ok(t.includes('พนักงาน'));
    assert.ok(!t.includes('ได้')); // คำทั่วไปถูกตัดทิ้ง
});

test('แบ่ง chunk ไม่เกินขนาดและเก็บเลขหน้า', () => {
    const long = 'ก'.repeat(2500);
    const chunks = chunkPages([{ page: 3, text: `หัวข้อ\n\n${long}` }], { size: 900, overlap: 100 });
    assert.ok(chunks.length >= 3);
    assert.ok(chunks.every((c) => c.page === 3 && c.content.length <= 1100));
});

test('จัดเลขอ้างอิงใหม่และตัดเลขที่ไม่มีจริง', () => {
    const results = [1, 2, 3].map((n) => ({ chunk: { documentId: n, title: `D${n}`, category: 'C', fileType: 'PDF', page: n, content: 'x' } }));
    const { text, citations } = resolveCitations('ก [3] ข [1, 3] ค [7]', results);
    assert.equal(text, 'ก [1] ข [2][1] ค');
    assert.deepEqual(citations.map((c) => c.title), ['D3', 'D1']);
});

test('รายการที่อ้างแหล่งเดียวกันทุกบรรทัด → เหลือเลขอ้างอิงท้ายรายการ', () => {
    const results = [{ chunk: { documentId: 1, title: 'D', category: 'C', fileType: 'DOCX', page: null, content: 'x' } }];
    const { text } = resolveCitations('มี:\n1. ลาป่วย [1]\n2. ลากิจ [1]\n3. ลาพักร้อน [1]', results);
    assert.equal(text, 'มี:\n1. ลาป่วย\n2. ลากิจ\n3. ลาพักร้อน [1]');
});

test('ข้อความในการ์ดอ้างอิงเลือกช่วงที่ตรงกับคำถาม', () => {
    const { snippetOf } = require('../src/ai/rag');
    const content = `${'ส่วนหัวเอกสาร '.repeat(30)} มีความประสงค์ขอลา ลาป่วย ลากิจ ลาพักร้อน ${'ท้าย '.repeat(40)}`;
    const snip = snippetOf(content, ['ลาป่วย', 'ลากิจ']);
    assert.match(snip, /ลาป่วย ลากิจ/);
    assert.ok(snip.startsWith('…') && snip.length <= 190);
    assert.doesNotMatch(snip, /^…(?:วนหัว|่วนหัว)/); // ไม่ตัดกลางคำ
});

let docId;
test('อัปโหลด → ประมวลผล → พร้อมใช้งานพร้อม embedding', async () => {
    const md = [
        '# คู่มือพนักงาน',
        'บทที่ 1 การแต่งกาย พนักงานแต่งกายสุภาพในวันทำงาน',
        'บทที่ 2 การลา พนักงานที่ทำงานครบ 1 ปี มีสิทธิ์ลาพักร้อนได้ปีละ 10 วัน ต้องแจ้งหัวหน้าล่วงหน้าอย่างน้อย 3 วันทำการ',
        'บทที่ 3 การเบิกค่าเดินทาง ให้แนบใบเสร็จภายใน 30 วัน',
    ].join('\n\n');
    const q = new URLSearchParams({ title: 'คู่มือพนักงาน 2569', category: 'HR', filename: 'handbook.md' });
    const r = await call('POST', `/documents?${q}`, undefined, Buffer.from(md));
    assert.equal(r.status, 201);
    docId = r.data.document.id;
    await processor.waitIdle();
    const doc = await call('GET', `/documents/${docId}`);
    assert.equal(doc.data.status, 'ready');
    assert.equal(doc.data.error, null);
    assert.ok(calls.embed >= 1);
});

let convId;
test('ถามคำถามที่มีในเอกสาร → ได้คำตอบพร้อมแหล่งอ้างอิงจริง', async () => {
    const r = await call('POST', '/chat', { message: 'พนักงานลาพักร้อนได้กี่วัน' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.found, true);
    assert.match(r.data.message.content, /10 วัน \[1\]/);
    assert.doesNotMatch(r.data.message.content, /\[9\]/); // เลขอ้างอิงที่ไม่มีจริงถูกตัด
    assert.equal(r.data.message.citations.length, 1);
    assert.equal(r.data.message.citations[0].title, 'คู่มือพนักงาน 2569');
    assert.equal(r.data.message.citations[0].documentId, docId);
    assert.match(calls.lastPrompt, /เอกสารอ้างอิง/);
    convId = r.data.conversationId;
});

test('คำถามที่ไม่เกี่ยวกับเอกสาร → แจ้งว่าไม่พบ ไม่แต่งคำตอบ', async () => {
    const before = calls.generate;
    const r = await call('POST', '/chat', { message: 'สูตรทำต้มยำกุ้งน้ำข้น', conversationId: convId });
    assert.equal(r.status, 200);
    assert.equal(r.data.found, false);
    assert.deepEqual(r.data.message.citations, []);
    assert.ok(calls.generate - before <= 1);
});

test('ประวัติ: บันทึกครบ ค้นหาได้ ให้ feedback ได้', async () => {
    const conv = await call('GET', `/conversations/${convId}`);
    assert.equal(conv.data.messages.length, 4);
    assert.equal(conv.data.title, 'พนักงานลาพักร้อนได้กี่วัน');
    const found = await call('GET', `/conversations?q=${encodeURIComponent('ต้มยำ')}`);
    assert.equal(found.data.conversations.length, 1);
    const ai = conv.data.messages.find((m) => m.role === 'assistant');
    assert.equal((await call('POST', `/messages/${ai.id}/feedback`, { rating: 'up' })).status, 200);
    assert.equal((await call('GET', '/admin/stats')).data.feedback.up, 1);
});

test('ลบเอกสาร → AI ไม่ใช้อ้างอิงอีก', async () => {
    await call('DELETE', `/documents/${docId}`);
    const r = await call('POST', '/chat', { message: 'พนักงานลาพักร้อนได้กี่วัน' });
    assert.equal(r.data.found, false);
});
