'use strict';

const express = require('express');
const { db, logActivity, transaction } = require('../db');
const { HttpError, notFound, str, idParam, likePattern } = require('../http');

const router = express.Router();
const count = (sql, ...p) => db.prepare(sql).get(...p).n;

// ---------- ภาพรวมระบบ ----------
router.get('/stats', (req, res) => {
    const feedback = { up: 0, down: 0 };
    for (const r of db.prepare(`SELECT feedback, COUNT(*) AS n FROM messages WHERE feedback IS NOT NULL GROUP BY feedback`).all()) feedback[r.feedback] = r.n;

    // จำนวนคำถามรายวัน 14 วันล่าสุด (วันที่ไม่มีคำถามแสดงเป็น 0) — นับตามเวลา UTC+7
    const since = new Date(Date.now() - 13 * 864e5);
    const byDay = new Map(
        db.prepare(`
            SELECT date(created_at, '+7 hours') AS d, COUNT(*) AS n FROM messages
            WHERE role = 'user' AND created_at >= ? GROUP BY d
        `).all(new Date(since.toISOString().slice(0, 10) + 'T00:00:00+07:00').toISOString()).map((r) => [r.d, r.n])
    );
    const questionsByDay = [];
    for (let i = 13; i >= 0; i--) {
        const d = new Date(Date.now() + 7 * 36e5 - i * 864e5).toISOString().slice(0, 10);
        questionsByDay.push({ date: d, count: byDay.get(d) ?? 0 });
    }

    const recentActivity = db.prepare(`
        SELECT a.id, a.type, a.text, a.created_at, u.name AS user FROM activity a
        LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 10
    `).all().map((a) => ({ id: a.id, type: a.type, text: a.text, user: a.user ?? undefined, createdAt: a.created_at }));

    res.json({
        users: count('SELECT COUNT(*) AS n FROM users'),
        documents: count('SELECT COUNT(*) AS n FROM documents'),
        questions: count(`SELECT COUNT(*) AS n FROM messages WHERE role = 'user'`),
        feedback,
        questionsByDay,
        recentActivity,
    });
});

// ---------- จัดการผู้ใช้ ----------
function toAdminUser(u) {
    return { id: u.id, name: u.name, email: u.email, role: u.role, active: !!u.active, createdAt: u.created_at, lastLoginAt: u.last_login_at };
}

router.get('/users', (req, res) => {
    const q = str(req.query.q).slice(0, 200);
    const rows = q
        ? db.prepare(`SELECT * FROM users WHERE name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' ORDER BY created_at DESC LIMIT 200`).all(likePattern(q), likePattern(q))
        : db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 200').all();
    res.json({ users: rows.map(toAdminUser) });
});

router.patch('/users/:id', (req, res) => {
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(idParam(req.params.id));
    if (!target) throw notFound('ไม่พบผู้ใช้');
    if (target.id === req.user.id) throw new HttpError(400, 'ไม่สามารถเปลี่ยนสิทธิ์หรือปิดบัญชีของตัวเองได้', 'SELF_CHANGE');

    const { role, active } = req.body ?? {};
    if (role !== undefined && role !== 'user' && role !== 'admin') throw new HttpError(400, 'สิทธิ์ไม่ถูกต้อง', 'VALIDATION');
    if (active !== undefined && typeof active !== 'boolean') throw new HttpError(400, 'สถานะไม่ถูกต้อง', 'VALIDATION');

    const nextRole = role ?? target.role;
    const nextActive = active ?? !!target.active;
    // ต้องเหลือผู้ดูแลระบบที่ใช้งานได้อย่างน้อย 1 คน
    if (target.role === 'admin' && (nextRole !== 'admin' || !nextActive)) {
        const others = count(`SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1 AND id <> ?`, target.id);
        if (others === 0) throw new HttpError(400, 'ต้องมีผู้ดูแลระบบอย่างน้อย 1 คน', 'LAST_ADMIN');
    }

    transaction(() => {
        db.prepare('UPDATE users SET role = ?, active = ? WHERE id = ?').run(nextRole, nextActive ? 1 : 0, target.id);
        if (!nextActive || nextRole !== target.role) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
    });
    if (nextRole !== target.role) logActivity('role', `เปลี่ยนสิทธิ์ ${target.name} เป็น${nextRole === 'admin' ? 'ผู้ดูแลระบบ' : 'พนักงาน'}`, req.user.id);
    if (nextActive !== !!target.active) logActivity('status', `${nextActive ? 'เปิด' : 'ปิด'}การใช้งานบัญชี ${target.name}`, req.user.id);
    res.json({ status: 'ok', user: toAdminUser(db.prepare('SELECT * FROM users WHERE id = ?').get(target.id)) });
});

module.exports = router;
