'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const { db, transaction } = require('../db');
const { answer } = require('../ai/rag');
const { HttpError, notFound, str, idParam, likePattern } = require('../http');

const router = express.Router();

function toMessage(row) {
    return {
        id: row.id,
        role: row.role,
        content: row.content,
        citations: row.citations ? JSON.parse(row.citations) : [],
        feedback: row.feedback ?? null,
        createdAt: row.created_at,
    };
}

// ---------- ส่งคำถามถาม AI ----------
const MAX_QUESTION = 2000;
const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 15,
    keyGenerator: (req) => `user:${req.user.id}`,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { status: 'error', message: 'ถามคำถามถี่เกินไป กรุณารอสักครู่แล้วลองใหม่' },
});

router.post('/chat', chatLimiter, async (req, res) => {
    const { conversationId, message, category } = req.body ?? {};
    const question = str(message);
    if (!question) throw new HttpError(400, 'กรุณาพิมพ์คำถาม', 'VALIDATION');
    if (question.length > MAX_QUESTION) throw new HttpError(400, `คำถามยาวเกินไป (ไม่เกิน ${MAX_QUESTION} ตัวอักษร)`, 'VALIDATION');

    let conversation = null;
    let history = [];
    if (conversationId !== undefined && conversationId !== null) {
        conversation = ownConversation(conversationId, req.user.id);
        history = db.prepare('SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 6').all(conversation.id).reverse();
    }

    // ถ้า AI ล้มเหลว จะไม่บันทึกอะไรลงฐานข้อมูล (ผู้ใช้ส่งคำถามใหม่ได้)
    const result = await answer({ question, history, category: str(category) || undefined });

    const saved = transaction(() => {
        const now = new Date().toISOString();
        let convId = conversation?.id;
        if (!convId) {
            const title = question.replace(/\s+/g, ' ').slice(0, 80);
            convId = db.prepare('INSERT INTO conversations (user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?)').run(req.user.id, title, now, now).lastInsertRowid;
        } else {
            db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(now, convId);
        }
        const insert = db.prepare('INSERT INTO messages (conversation_id, role, content, citations, created_at) VALUES (?, ?, ?, ?, ?)');
        const userId = insert.run(convId, 'user', question, null, now).lastInsertRowid;
        const aiId = insert.run(convId, 'assistant', result.content, JSON.stringify(result.citations), new Date().toISOString()).lastInsertRowid;
        return { convId, userId, aiId };
    });

    const get = db.prepare('SELECT * FROM messages WHERE id = ?');
    res.json({
        conversationId: Number(saved.convId),
        userMessage: toMessage(get.get(saved.userId)),
        message: toMessage(get.get(saved.aiId)),
        found: result.found,
    });
});

// ---------- ประวัติการสนทนา ----------
router.get('/conversations', (req, res) => {
    const q = str(req.query.q).slice(0, 200);
    const params = [req.user.id];
    let filter = '';
    if (q) {
        filter = `AND (c.title LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM messages m2 WHERE m2.conversation_id = c.id AND m2.content LIKE ? ESCAPE '\\'))`;
        params.push(likePattern(q), likePattern(q));
    }
    const rows = db.prepare(`
        SELECT c.id, c.title, c.updated_at, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
        FROM conversations c WHERE c.user_id = ? ${filter}
        ORDER BY c.updated_at DESC LIMIT 100
    `).all(...params);
    res.json({ conversations: rows.map((r) => ({ id: r.id, title: r.title, updatedAt: r.updated_at, messageCount: r.message_count })) });
});

function ownConversation(id, userId) {
    const row = db.prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?').get(idParam(id), userId);
    if (!row) throw notFound('ไม่พบบทสนทนา');
    return row;
}

router.get('/conversations/:id', (req, res) => {
    const c = ownConversation(req.params.id, req.user.id);
    const messages = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id').all(c.id).map(toMessage);
    res.json({ id: c.id, title: c.title, messages });
});

router.delete('/conversations/:id', (req, res) => {
    const c = ownConversation(req.params.id, req.user.id);
    db.prepare('DELETE FROM conversations WHERE id = ?').run(c.id);
    res.json({ status: 'ok' });
});

// ---------- Feedback ต่อคำตอบ ----------
router.post('/messages/:id/feedback', (req, res) => {
    const rating = req.body?.rating ?? null;
    if (rating !== null && rating !== 'up' && rating !== 'down') throw new HttpError(400, 'ค่าความคิดเห็นไม่ถูกต้อง', 'VALIDATION');
    const msg = db.prepare(`
        SELECT m.id FROM messages m JOIN conversations c ON c.id = m.conversation_id
        WHERE m.id = ? AND c.user_id = ? AND m.role = 'assistant'
    `).get(idParam(req.params.id), req.user.id);
    if (!msg) throw notFound('ไม่พบข้อความ');
    db.prepare('UPDATE messages SET feedback = ? WHERE id = ?').run(rating, msg.id);
    res.json({ status: 'ok' });
});

module.exports = { router, toMessage };
