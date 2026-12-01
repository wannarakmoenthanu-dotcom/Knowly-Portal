'use strict';

// รหัสผ่าน (scrypt), session cookie และ middleware ตรวจสิทธิ์

const crypto = require('crypto');
const config = require('./config');
const { db } = require('./db');
const { HttpError } = require('./http');

const COOKIE = 'knowly_session';
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const hash = crypto.scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
    return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function verifyPassword(password, stored) {
    const parts = String(stored || '').split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
    const [, N, r, p, saltB64, hashB64] = parts;
    const expected = Buffer.from(hashB64, 'base64');
    const actual = crypto.scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length, { N: +N, r: +r, p: +p });
    return crypto.timingSafeEqual(expected, actual);
}

// ใช้เมื่อไม่พบผู้ใช้ เพื่อให้เวลาตอบสนองใกล้เคียงกัน (ป้องกันการเดาว่ามีอีเมลนี้หรือไม่)
const DUMMY_HASH = hashPassword('dummy-password-0');

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('base64url');

function publicUser(row) {
    return { id: row.id, name: row.name, email: row.email, role: row.role };
}

function createSession(req, res, userId, remember) {
    const token = newToken();
    const ms = remember ? config.sessionDays * 864e5 : config.shortSessionHours * 36e5;
    const expires = new Date(Date.now() + ms);
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), userId, expires.toISOString());
    res.cookie(COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: req.secure, // ส่ง cookie เฉพาะ HTTPS เมื่อเข้าผ่าน HTTPS (เช่น ลิงก์แชร์/โดเมนจริง)
        path: '/',
        ...(remember ? { expires } : {}), // ไม่เลือกจดจำ = cookie หายเมื่อปิดเบราว์เซอร์
    });
}

function readCookie(req, name) {
    const header = req.headers.cookie;
    if (!header) return null;
    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx > -1 && part.slice(0, idx).trim() === name) {
            try { return decodeURIComponent(part.slice(idx + 1).trim()); } catch { return null; }
        }
    }
    return null;
}

function destroySession(req, res) {
    const token = readCookie(req, COOKIE);
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
    res.clearCookie(COOKIE, { path: '/', httpOnly: true, sameSite: 'lax', secure: req.secure });
}

// แนบ req.user ถ้ามี session ที่ยังใช้ได้
function loadUser(req, res, next) {
    const token = readCookie(req, COOKIE);
    req.user = null;
    if (token) {
        const row = db.prepare(`
            SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1
        `).get(sha256(token), new Date().toISOString());
        if (row) req.user = row;
    }
    next();
}

function requireAuth(req, res, next) {
    if (!req.user) return next(new HttpError(401, 'กรุณาเข้าสู่ระบบ', 'UNAUTHORIZED'));
    next();
}

function requireAdmin(req, res, next) {
    if (!req.user) return next(new HttpError(401, 'กรุณาเข้าสู่ระบบ', 'UNAUTHORIZED'));
    if (req.user.role !== 'admin') return next(new HttpError(403, 'เฉพาะผู้ดูแลระบบเท่านั้น', 'FORBIDDEN'));
    next();
}

module.exports = {
    hashPassword, verifyPassword, DUMMY_HASH, sha256, newToken, publicUser,
    createSession, destroySession, loadUser, requireAuth, requireAdmin,
};
