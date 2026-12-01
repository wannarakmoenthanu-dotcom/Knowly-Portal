'use strict';

// อ่านข้อความจากไฟล์เอกสาร → [{ page, text }]
// PDF แยกตามหน้า (เพื่อบอกเลขหน้าในแหล่งอ้างอิง) ส่วน DOCX/TXT/MD ไม่มีเลขหน้า

const fs = require('fs/promises');

class ExtractError extends Error {}

// pdfjs ต้องใช้ DOMMatrix ตอนโหลด ถ้าเครื่อง (เช่นเซิร์ฟเวอร์ Linux) ไม่มีแพ็กเกจ canvas
// ให้ใช้ตัวแทนแบบง่าย — เพียงพอสำหรับการอ่านข้อความ (ไม่ได้วาดภาพ)
function ensureDomMatrix() {
    if (typeof globalThis.DOMMatrix !== 'undefined') return;
    globalThis.DOMMatrix = class DOMMatrix {
        constructor(init) {
            const [a, b, c, d, e, f] = Array.isArray(init) && init.length >= 6 ? init : [1, 0, 0, 1, 0, 0];
            Object.assign(this, { a, b, c, d, e, f, m11: a, m12: b, m21: c, m22: d, m41: e, m42: f, is2D: true });
        }
        multiplySelf() { return this; }
        preMultiplySelf() { return this; }
        translateSelf() { return this; }
        scaleSelf() { return this; }
        invertSelf() { return this; }
        multiply() { return new DOMMatrix([this.a, this.b, this.c, this.d, this.e, this.f]); }
        translate() { return this.multiply(); }
        scale() { return this.multiply(); }
        inverse() { return this.multiply(); }
        transformPoint(p) { return p; }
    };
}

async function extractPdf(buf) {
    let pdfjs;
    ensureDomMatrix();
    try {
        pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    } catch (err) {
        if (err?.code !== 'ERR_MODULE_NOT_FOUND') console.error('[pdfjs]', err);
        throw new ExtractError('ยังไม่ได้ติดตั้งแพ็กเกจอ่าน PDF (pdfjs-dist) — รัน npm install แล้วประมวลผลใหม่');
    }
    let doc;
    let loadingTask;
    try {
        loadingTask = pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
        doc = await loadingTask.promise;
    } catch (err) {
        if (err?.name === 'PasswordException') throw new ExtractError('ไฟล์ PDF ถูกตั้งรหัสผ่าน กรุณาอัปโหลดไฟล์ที่ไม่มีรหัสผ่าน');
        throw new ExtractError('เปิดไฟล์ PDF ไม่ได้ ไฟล์อาจเสียหาย');
    }
    const pages = [];
    try {
        for (let i = 1; i <= doc.numPages; i++) {
            const page = await doc.getPage(i);
            const content = await page.getTextContent();
            let text = '';
            for (const item of content.items) {
                if (typeof item.str !== 'string') continue;
                text += item.str;
                if (item.hasEOL) text += '\n';
            }
            pages.push({ page: i, text });
            page.cleanup();
        }
    } finally {
        // pdfjs 6 ไม่มี doc.destroy() แล้ว ให้ปิดผ่าน loadingTask แทน (ใช้ได้ทั้ง v5 และ v6)
        await loadingTask.destroy();
    }
    return pages;
}

async function extractDocx(buf) {
    let mammoth;
    try {
        mammoth = require('mammoth');
    } catch {
        throw new ExtractError('ยังไม่ได้ติดตั้งแพ็กเกจอ่าน DOCX (mammoth) — รัน npm install แล้วประมวลผลใหม่');
    }
    try {
        const { value } = await mammoth.extractRawText({ buffer: buf });
        return [{ page: null, text: value }];
    } catch {
        throw new ExtractError('เปิดไฟล์ DOCX ไม่ได้ ไฟล์อาจเสียหาย');
    }
}

async function extractText(filePath, ext) {
    const buf = await fs.readFile(filePath);
    let pages;
    if (ext === 'pdf') pages = await extractPdf(buf);
    else if (ext === 'docx') pages = await extractDocx(buf);
    else pages = [{ page: null, text: buf.toString('utf8').replace(/^﻿/, '') }];

    pages = pages.map((p) => ({ page: p.page, text: cleanText(p.text) })).filter((p) => p.text.length > 0);
    if (!pages.length) {
        throw new ExtractError(ext === 'pdf'
            ? 'ไม่พบข้อความในไฟล์ PDF (อาจเป็นไฟล์สแกนที่เป็นรูปภาพ ซึ่งยังไม่รองรับ)'
            : 'ไม่พบข้อความในไฟล์');
    }
    return pages;
}

function cleanText(text) {
    return String(text)
        .replace(/\r\n?/g, '\n')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
        // เส้นจุด/ขีดสำหรับเขียนในแบบฟอร์ม (.......  ______) ย่อเหลือ … เพื่อไม่ให้รบกวนการค้นหา
        .replace(/(?:[.\u2026_]\s?){4,}/g, '… ')
        .replace(/[ \t ]+/g, ' ')
        .replace(/ *\n */g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

module.exports = { extractText, ExtractError, cleanText };
