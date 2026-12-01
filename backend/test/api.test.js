'use strict';

// ทดสอบ API ทั้งระบบด้วย node:test (ไม่ต้องติดตั้งอะไรเพิ่ม)
// รัน: npm test -w backend   (ใช้ฐานข้อมูลชั่วคราว ไม่กระทบข้อมูลจริง)

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'knowly-test-'));
process.env.DB_PATH = path.join(tmp, 'test.db');
process.env.UPLOAD_DIR = path.join(tmp, 'uploads');
process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = ''; // ห้ามใช้คีย์จริงจาก backend/.env ในการทดสอบ

const app = require('../src/server');
let server;
let base;

before(async () => {
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

// ผู้ใช้จำลองที่เก็บ cookie ของตัวเอง
function client() {
    let cookie = '';
    return async function call(method, url, body, { raw, headers = {} } = {}) {
        const res = await fetch(base + url, {
            method,
            headers: {
                ...(cookie && { cookie }),
                ...(body !== undefined && !raw && { 'content-type': 'application/json' }),
                ...(raw && { 'content-type': 'application/octet-stream' }),
                ...headers,
            },
            body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
        });
        const set = res.headers.get('set-cookie');
        if (set) cookie = set.split(';')[0];
        const text = await res.text();
        let data; try { data = JSON.parse(text); } catch { data = text; }
        return { status: res.status, data, headers: res.headers };
    };
}

const admin = client();
const staff = client();
const anon = client();

test('health', async () => {
    const r = await anon('GET', '/health');
    assert.equal(r.status, 200);
    assert.equal(r.data.database, 'ok');
});

test('ต้องล็อกอินก่อนใช้ API ภายใน', async () => {
    assert.equal((await anon('GET', '/documents')).status, 401);
    assert.equal((await anon('GET', '/auth/me')).status, 401);
});

test('สมัครสมาชิก: ตรวจข้อมูล', async () => {
    const r = await anon('POST', '/auth/register', { name: 'A', email: 'bad', password: 'short' });
    assert.equal(r.status, 400);
    assert.ok(r.data.fields.name && r.data.fields.email && r.data.fields.password);
});

test('ผู้ใช้คนแรกเป็น admin คนต่อไปเป็น user', async () => {
    const a = await admin('POST', '/auth/register', { name: 'ผู้ดูแล ระบบ', email: 'admin@test.co', password: 'admin1234' });
    assert.equal(a.status, 201);
    assert.equal(a.data.user.role, 'admin');
    const s = await staff('POST', '/auth/register', { name: 'สมชาย ใจดี', email: 'staff@test.co', password: 'staff1234' });
    assert.equal(s.data.user.role, 'user');
    const dup = await anon('POST', '/auth/register', { name: 'ซ้ำ', email: 'STAFF@test.co', password: 'staff1234' });
    assert.equal(dup.status, 409);
});

test('เข้าสู่ระบบ / me / รหัสผิด', async () => {
    assert.equal((await anon('POST', '/auth/login', { email: 'admin@test.co', password: 'wrong1234' })).status, 401);
    const r = await admin('POST', '/auth/login', { email: 'admin@test.co', password: 'admin1234', remember: true });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('set-cookie'), /HttpOnly/i);
    assert.equal((await admin('GET', '/auth/me')).data.user.email, 'admin@test.co');
    assert.equal((await staff('POST', '/auth/login', { email: 'staff@test.co', password: 'staff1234' })).status, 200);
});

test('ผู้ใช้ทั่วไปเข้า API ของ admin ไม่ได้', async () => {
    assert.equal((await staff('GET', '/admin/stats')).status, 403);
    assert.equal((await staff('GET', '/documents?scope=admin')).status, 403);
    assert.equal((await staff('POST', '/documents?title=x&category=y&filename=a.txt', undefined, { raw: Buffer.from('hi') })).status, 403);
});

let docId;
test('อัปโหลดเอกสาร: ตรวจไฟล์ + สำเร็จ', async () => {
    const fake = await admin('POST', '/documents?title=x&category=y&filename=fake.pdf', undefined, { raw: Buffer.from('not a pdf') });
    assert.equal(fake.status, 400);
    const exe = await admin('POST', '/documents?title=x&category=y&filename=run.exe', undefined, { raw: Buffer.from('MZ') });
    assert.equal(exe.status, 400);
    const q = new URLSearchParams({ title: 'คู่มือการลา', category: 'HR & การลา', description: 'ทดสอบ', filename: 'leave-policy.md' });
    const ok = await admin('POST', `/documents?${q}`, undefined, { raw: Buffer.from('# การลา\nลาพักร้อนได้ 10 วันต่อปี') });
    assert.equal(ok.status, 201, JSON.stringify(ok.data));
    assert.equal(ok.data.document.status, 'processing');
    docId = ok.data.document.id;
    await require('../src/ai/processor').waitIdle();
});

test('รายการเอกสาร / ค้นหา / หมวดหมู่ / ไฟล์', async () => {
    const list = await staff('GET', '/documents?q=' + encodeURIComponent('การลา'));
    assert.equal(list.data.total, 1);
    assert.equal(list.data.documents[0].uploader.name, 'ผู้ดูแล ระบบ');
    assert.equal((await staff('GET', '/documents?q=' + encodeURIComponent('100%'))).data.total, 0);
    assert.deepEqual((await staff('GET', '/categories')).data.categories, [{ name: 'HR & การลา', count: 1 }]);
    const file = await staff('GET', `/documents/${docId}/file?download=1`);
    assert.equal(file.status, 200);
    assert.match(file.headers.get('content-disposition'), /attachment/);
    assert.match(file.data, /ลาพักร้อน/);
    const adminList = await admin('GET', '/documents?scope=admin');
    assert.deepEqual(adminList.data.counts, { ready: 1, processing: 0, failed: 0 });
    assert.match(adminList.data.documents[0].error, /GEMINI_API_KEY/); // ไม่มี key: ค้นหาแบบคำสำคัญอย่างเดียว
});

test('แก้ไขและลบเอกสาร', async () => {
    const bad = await admin('PATCH', `/documents/${docId}`, { title: '', category: 'HR' });
    assert.equal(bad.status, 400);
    const ok = await admin('PATCH', `/documents/${docId}`, { title: 'นโยบายการลา', category: 'HR', description: '' });
    assert.equal(ok.data.document.title, 'นโยบายการลา');
    assert.equal((await staff('DELETE', `/documents/${docId}`)).status, 403);
    assert.equal((await admin('DELETE', `/documents/${docId}`)).status, 200);
    assert.equal((await staff('GET', `/documents/${docId}`)).status, 404);
});

test('แชท: ไม่มีเอกสารที่เกี่ยวข้อง → ตอบว่าไม่พบ (ไม่เรียก AI) / ตรวจข้อมูล', async () => {
    assert.equal((await staff('POST', '/chat', { message: '' })).status, 400);
    const r = await staff('POST', '/chat', { message: 'ราคาหุ้นวันนี้' });
    assert.equal(r.status, 200);
    assert.equal(r.data.found, false);
    assert.deepEqual(r.data.message.citations, []);
    assert.equal((await staff('DELETE', `/conversations/${r.data.conversationId}`)).status, 200);
    assert.deepEqual((await staff('GET', '/conversations')).data.conversations, []);
    assert.equal((await staff('GET', '/conversations/999')).status, 404);
});

test('สถิติ admin + dashboard', async () => {
    const s = await admin('GET', '/admin/stats');
    assert.equal(s.data.users, 2);
    assert.equal(s.data.questionsByDay.length, 14);
    assert.ok(s.data.recentActivity.length >= 3);
    const d = await staff('GET', '/dashboard/summary');
    assert.deepEqual(d.data, { documents: 0, categories: 0, questions: 0 });
});

test('จัดการผู้ใช้: เปลี่ยนสิทธิ์ / ปิดบัญชี / กันแก้ตัวเอง', async () => {
    const users = (await admin('GET', '/admin/users')).data.users;
    const staffUser = users.find((u) => u.email === 'staff@test.co');
    const adminUser = users.find((u) => u.email === 'admin@test.co');
    assert.equal((await admin('PATCH', `/admin/users/${adminUser.id}`, { role: 'user' })).status, 400);
    assert.equal((await admin('PATCH', `/admin/users/${staffUser.id}`, { active: false })).status, 200);
    assert.equal((await staff('GET', '/auth/me')).status, 401); // ถูกออกจากระบบทันที
    assert.equal((await staff('POST', '/auth/login', { email: 'staff@test.co', password: 'staff1234' })).status, 403);
    await admin('PATCH', `/admin/users/${staffUser.id}`, { active: true });
});

test('โปรไฟล์ + เปลี่ยนรหัสผ่าน', async () => {
    await staff('POST', '/auth/login', { email: 'staff@test.co', password: 'staff1234' });
    assert.equal((await staff('PATCH', '/me', { name: 'สมชาย ใจดีมาก' })).data.user.name, 'สมชาย ใจดีมาก');
    assert.equal((await staff('POST', '/me/password', { currentPassword: 'nope1234', newPassword: 'newpass123' })).status, 400);
    assert.equal((await staff('POST', '/me/password', { currentPassword: 'staff1234', newPassword: 'newpass123' })).status, 200);
    assert.equal((await staff('GET', '/auth/me')).status, 200); // เครื่องนี้ยังอยู่ในระบบ
    assert.equal((await anon('POST', '/auth/login', { email: 'staff@test.co', password: 'newpass123' })).status, 200);
});

test('ลืมรหัสผ่าน: token ผิดใช้ไม่ได้', async () => {
    assert.equal((await anon('POST', '/auth/forgot-password', { email: 'nobody@test.co' })).status, 200);
    assert.equal((await anon('POST', '/auth/reset-password', { token: 'bad', password: 'abcd12345' })).status, 400);
});

test('CSRF: คำขอจากโดเมนอื่นถูกปฏิเสธ', async () => {
    const r = await admin('POST', '/auth/logout', {}, { headers: { origin: 'https://evil.example' } });
    assert.equal(r.status, 403);
});

// fetch ไม่ยอมให้ตั้ง header "Host" จึงใช้ http.request จำลองคำขอที่ผ่านลิงก์แชร์ (proxy HTTPS)
function viaProxy(method, url, body, extra = {}) {
    const http = require('http');
    const { port } = server.address();
    const data = body !== undefined ? JSON.stringify(body) : undefined;
    return new Promise((resolve, reject) => {
        const req = http.request({
            host: '127.0.0.1', port, path: '/api' + url, method,
            headers: {
                host: 'demo.trycloudflare.com', origin: 'https://demo.trycloudflare.com',
                'x-forwarded-proto': 'https', 'x-forwarded-for': '203.0.113.7',
                ...(data && { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) }),
                ...extra,
            },
        }, (res) => {
            let text = '';
            res.on('data', (c) => (text += c));
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data: text ? JSON.parse(text) : null }));
        });
        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

test('ลิงก์แชร์ (ผ่าน proxy HTTPS): เข้าสู่ระบบได้ และ cookie เป็น Secure', async () => {
    const r = await viaProxy('POST', '/auth/login', { email: 'admin@test.co', password: 'admin1234' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const cookie = r.headers['set-cookie'][0];
    assert.match(cookie, /Secure/i);
    const me = await viaProxy('GET', '/auth/me', undefined, { cookie: cookie.split(';')[0] });
    assert.equal(me.status, 200);
    // เว็บอื่นยังถูกปฏิเสธ
    const evil = await viaProxy('POST', '/auth/logout', {}, { origin: 'https://evil.example' });
    assert.equal(evil.status, 403);
});

test('ออกจากระบบ', async () => {
    assert.equal((await admin('POST', '/auth/logout', {})).status, 200);
    assert.equal((await admin('GET', '/auth/me')).status, 401);
});
