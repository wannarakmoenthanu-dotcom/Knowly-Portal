'use strict';

const express = require('express');
const crypto = require('crypto');
const { db, transaction } = require('../db');
const { hashPassword, verifyPassword, publicUser, sha256 } = require('../auth');
const { HttpError, str, check, validateName, validatePassword } = require('../http');

const router = express.Router();

// แก้ไขข้อมูลส่วนตัว
router.patch('/', (req, res) => {
    const { name } = req.body ?? {};
    check({ name: validateName(name) });
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(str(name), req.user.id);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ status: 'ok', user: publicUser(user) });
});

// เปลี่ยนรหัสผ่าน (ออกจากระบบอุปกรณ์อื่นทั้งหมด ยกเว้นเครื่องนี้)
router.post('/password', (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    check({
        current: typeof currentPassword === 'string' && currentPassword ? null : 'กรุณากรอกรหัสผ่านปัจจุบัน',
        next: validatePassword(newPassword),
    });
    if (!verifyPassword(currentPassword, req.user.password_hash)) {
        throw new HttpError(400, 'รหัสผ่านปัจจุบันไม่ถูกต้อง', 'WRONG_PASSWORD', { current: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });
    }
    if (currentPassword === newPassword) {
        throw new HttpError(400, 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม', 'VALIDATION', { next: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม' });
    }
    const cookieToken = (req.headers.cookie || '').match(/knowly_session=([^;]+)/)?.[1];
    const keep = cookieToken ? sha256(decodeURIComponent(cookieToken)) : crypto.randomUUID();
    transaction(() => {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), req.user.id);
        db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(req.user.id, keep);
    });
    res.json({ status: 'ok' });
});

module.exports = router;
