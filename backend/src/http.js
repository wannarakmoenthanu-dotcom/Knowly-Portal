'use strict';

// ตัวช่วยสำหรับตอบกลับข้อผิดพลาดและตรวจข้อมูลที่ส่งเข้ามา

class HttpError extends Error {
    constructor(status, message, code, fields) {
        super(message);
        this.status = status;
        this.code = code;
        this.fields = fields;
    }
}

const badRequest = (message, fields) => new HttpError(400, message, 'VALIDATION', fields);
const notFound = (message = 'ไม่พบข้อมูลที่ร้องขอ') => new HttpError(404, message, 'NOT_FOUND');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function str(value) {
    return typeof value === 'string' ? value.trim() : '';
}

function validateEmail(value) {
    const v = str(value);
    if (!v) return 'กรุณากรอกอีเมล';
    if (v.length > 254 || !EMAIL_RE.test(v)) return 'รูปแบบอีเมลไม่ถูกต้อง';
    return null;
}

function validatePassword(value) {
    if (typeof value !== 'string' || !value) return 'กรุณากรอกรหัสผ่าน';
    if (value.length < 8) return 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร';
    if (value.length > 128) return 'รหัสผ่านยาวเกินไป';
    if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'รหัสผ่านต้องมีทั้งตัวอักษรและตัวเลข';
    return null;
}

function validateName(value) {
    const v = str(value);
    if (!v) return 'กรุณากรอกชื่อ';
    if (v.length < 2) return 'ชื่อสั้นเกินไป';
    if (v.length > 100) return 'ชื่อยาวเกินไป (ไม่เกิน 100 ตัวอักษร)';
    return null;
}

function requiredText(value, label, max) {
    const v = str(value);
    if (!v) return `กรุณากรอก${label}`;
    if (max && v.length > max) return `${label}ต้องไม่เกิน ${max} ตัวอักษร`;
    return null;
}

// ตรวจหลายช่องพร้อมกัน แล้วโยน 400 พร้อมรายการช่องที่ผิด
function check(fields) {
    const errors = {};
    for (const [key, msg] of Object.entries(fields)) if (msg) errors[key] = msg;
    if (Object.keys(errors).length) throw badRequest(Object.values(errors)[0], errors);
}

function intParam(value, { min = 1, max = Number.MAX_SAFE_INTEGER, fallback } = {}) {
    const n = Number.parseInt(value, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function idParam(value) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1) throw notFound();
    return n;
}

// ใส่ \ หน้าอักขระพิเศษของ LIKE เพื่อค้นหาตามตัวอักษรจริง
const likePattern = (q) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

module.exports = {
    HttpError, badRequest, notFound, str, check,
    validateEmail, validatePassword, validateName, requiredText,
    intParam, idParam, likePattern,
};
