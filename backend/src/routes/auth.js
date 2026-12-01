'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const { db, logActivity, transaction } = require('../db');
const {
    hashPassword, verifyPassword, DUMMY_HASH, sha256, newToken, publicUser,
    createSession, destroySession, requireAuth,
} = require('../auth');
const { HttpError, str, check, validateEmail, validatePassword, validateName } = require('../http');

const router = express.Router();

// จำกัดการลองรหัสผ่าน: 10 ครั้ง / 15 นาที ต่อ IP
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.isTest ? 1000 : 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { status: 'error', message: 'ลองหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่' },
});

router.post('/register', authLimiter, (req, res) => {
    const { name, email, password } = req.body ?? {};
    check({ name: validateName(name), email: validateEmail(email), password: validatePassword(password) });

    const exists = db.prepare('SELECT 1 FROM users WHERE email = ?').get(str(email));
    if (exists) throw new HttpError(409, 'อีเมลนี้ถูกใช้สมัครแล้ว', 'EMAIL_TAKEN', { email: 'อีเมลนี้ถูกใช้สมัครแล้ว' });

    const user = transaction(() => {
        // ผู้ใช้คนแรกของระบบจะเป็นผู้ดูแลระบบ (Admin) โดยอัตโนมัติ
        const isFirst = db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0;
        const r = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
            .run(str(name), str(email), hashPassword(password), isFirst ? 'admin' : 'user');
        return db.prepare('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid);
    });
    logActivity('register', `${user.name} สมัครสมาชิก${user.role === 'admin' ? ' (ผู้ดูแลระบบคนแรก)' : ''}`, user.id);
    res.status(201).json({ status: 'ok', user: publicUser(user) });
});

router.post('/login', authLimiter, (req, res) => {
    const { email, password, remember } = req.body ?? {};
    check({ email: validateEmail(email), password: typeof password === 'string' && password ? null : 'กรุณากรอกรหัสผ่าน' });

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(str(email));
    const ok = verifyPassword(password, user ? user.password_hash : DUMMY_HASH) && !!user;
    if (!ok) throw new HttpError(401, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง', 'INVALID_CREDENTIALS');
    if (!user.active) throw new HttpError(403, 'บัญชีนี้ถูกปิดการใช้งาน กรุณาติดต่อผู้ดูแลระบบ', 'ACCOUNT_DISABLED');

    createSession(req, res, user.id, remember !== false);
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), user.id);
    res.json({ status: 'ok', user: publicUser(user) });
});

router.post('/logout', (req, res) => {
    destroySession(req, res);
    res.json({ status: 'ok' });
});

router.get('/me', requireAuth, (req, res) => {
    res.json({ user: publicUser(req.user) });
});

// ลืมรหัสผ่าน: สร้างลิงก์ตั้งรหัสใหม่ (อายุ 30 นาที)
// ยังไม่มีระบบส่งอีเมล — ตอนพัฒนาจะแสดงลิงก์ใน Terminal ของ Backend แทน
router.post('/forgot-password', authLimiter, (req, res) => {
    const { email } = req.body ?? {};
    check({ email: validateEmail(email) });
    const user = db.prepare('SELECT id, name FROM users WHERE email = ? AND active = 1').get(str(email));
    if (user) {
        const token = newToken();
        db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(user.id);
        db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
            .run(sha256(token), user.id, new Date(Date.now() + 30 * 6e4).toISOString());
        const link = `${config.appUrl}/reset-password?token=${token}`;
        if (!config.isProd) console.log(`\n[ลืมรหัสผ่าน] ลิงก์ตั้งรหัสผ่านใหม่สำหรับ ${str(email)}:\n${link}\n`);
    }
    // ตอบเหมือนกันเสมอ ไม่บอกว่าอีเมลนี้มีในระบบหรือไม่
    res.json({ status: 'ok' });
});

router.post('/reset-password', authLimiter, (req, res) => {
    const { token, password } = req.body ?? {};
    check({ password: validatePassword(password) });
    const row = typeof token === 'string' && token
        ? db.prepare('SELECT * FROM password_resets WHERE token_hash = ? AND used = 0 AND expires_at > ?').get(sha256(token), new Date().toISOString())
        : null;
    if (!row) throw new HttpError(400, 'ลิงก์ไม่ถูกต้องหรือหมดอายุแล้ว กรุณาขอลิงก์ใหม่', 'INVALID_TOKEN');
    transaction(() => {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), row.user_id);
        db.prepare('UPDATE password_resets SET used = 1 WHERE token_hash = ?').run(row.token_hash);
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id); // ออกจากระบบทุกอุปกรณ์
    });
    res.json({ status: 'ok' });
});

module.exports = router;
