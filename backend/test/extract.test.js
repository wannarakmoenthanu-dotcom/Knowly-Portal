'use strict';

// ทดสอบการอ่านข้อความจากไฟล์จริง (ไฟล์ตัวอย่างใน test/fixtures — ไม่ใช่ข้อมูลจริง)

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { extractText, ExtractError } = require('../src/ai/extract');

const fixture = (name) => path.join(__dirname, 'fixtures', name);

test('PDF ภาษาไทย: อ่านได้และแยกเลขหน้า', async () => {
    const pages = await extractText(fixture('sample-th.pdf'), 'pdf');
    assert.equal(pages.length, 2);
    assert.equal(pages[1].page, 2);
    assert.match(pages[1].text, /ลาพักร้อนได้ปีละ 10 วัน/);
    assert.match(pages[1].text, /two-factor/);
});

test('DOCX: อ่านได้', async () => {
    const pages = await extractText(fixture('sample.docx'), 'docx');
    assert.equal(pages[0].page, null);
    assert.match(pages[0].text, /ภายใน 30 วัน/);
});

test('ย่อเส้นจุดในแบบฟอร์ม', () => {
    const { cleanText } = require('../src/ai/extract');
    assert.equal(cleanText('ชื่อ ............ ตำแหน่ง ____ วันที่ . . . . .'), 'ชื่อ … ตำแหน่ง … วันที่ …');
    assert.equal(cleanText('ราคา 1.50 บาท...'), 'ราคา 1.50 บาท...'); // จุดสั้น ๆ ไม่ถูกแตะ
});

test('ไฟล์ว่างหรือ PDF เสีย: แจ้งเหตุผลที่เข้าใจได้', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'knowly-ex-'));
    const empty = path.join(tmp, 'empty.txt');
    const broken = path.join(tmp, 'broken.pdf');
    fs.writeFileSync(empty, '   \n ');
    fs.writeFileSync(broken, '%PDF-1.4 broken');
    await assert.rejects(extractText(empty, 'txt'), ExtractError);
    await assert.rejects(extractText(broken, 'pdf'), ExtractError);
    fs.rmSync(tmp, { recursive: true, force: true });
});
