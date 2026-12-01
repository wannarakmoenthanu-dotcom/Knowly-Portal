'use strict';

// Knowly Portal — Backend (Express + SQLite)

const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const config = require('./config');
const { db } = require('./db');
const { loadUser, requireAuth, requireAdmin } = require('./auth');
const { HttpError } = require('./http');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);

app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
                fontSrc: ["'self'", 'https://fonts.gstatic.com'],
                imgSrc: ["'self'", 'data:'],
                connectSrc: ["'self'"],
                objectSrc: ["'none'"],
                frameAncestors: ["'self'"], // อนุญาตให้หน้าเว็บของเราเองแสดง PDF ใน iframe
                upgradeInsecureRequests: config.isProd ? [] : null,
            },
        },
    })
);

// เว็บเดียวกัน (same-origin) อนุญาตเสมอ — รองรับลิงก์แชร์ที่เปลี่ยนทุกครั้ง; โดเมนอื่นต้องอยู่ใน ALLOWED_ORIGINS
const isSameOrigin = (req, origin) => origin === `${req.protocol}://${req.headers.host}`;
app.use(
    cors((req, cb) => {
        const origin = req.headers.origin;
        if (!origin || isSameOrigin(req, origin) || config.allowedOrigins.includes(origin)) return cb(null, { origin: true, credentials: true });
        return cb(new HttpError(403, 'ไม่อนุญาตให้เรียกจากโดเมนนี้', 'CORS'));
    })
);

// ป้องกัน CSRF: คำขอที่เปลี่ยนแปลงข้อมูลต้องมาจากโดเมนที่อนุญาต (หรือ same-origin)
app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (!origin) return next();
    if (isSameOrigin(req, origin) || config.allowedOrigins.includes(origin)) return next();
    next(new HttpError(403, 'คำขอนี้ไม่ได้มาจากเว็บไซต์ที่อนุญาต', 'BAD_ORIGIN'));
});

app.use(express.json({ limit: '100kb' }));

app.use(
    '/api',
    rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 600,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { status: 'error', message: 'มีคำขอมากเกินไป กรุณาลองใหม่ภายหลัง' },
    })
);

app.use('/api', loadUser);

// ---------- API ----------
app.get('/api/health', (req, res) => {
    let database = 'ok';
    try { db.prepare('SELECT 1').get(); } catch { database = 'error'; }
    res.json({ status: 'ok', service: 'knowly-backend', database, ai: config.geminiApiKey ? 'configured' : 'not_configured', model: config.geminiApiKey ? config.geminiModel : undefined, time: new Date().toISOString() });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/me', requireAuth, require('./routes/me'));
app.use('/api/admin', requireAdmin, require('./routes/admin'));

app.get('/api/dashboard/summary', requireAuth, (req, res) => {
    const n = (sql) => db.prepare(sql).get().n;
    res.json({
        documents: n(`SELECT COUNT(*) AS n FROM documents WHERE status <> 'failed'`),
        categories: n(`SELECT COUNT(DISTINCT category) AS n FROM documents WHERE status <> 'failed'`),
        questions: n(`SELECT COUNT(*) AS n FROM messages WHERE role = 'user'`),
    });
});

app.use('/api', requireAuth, require('./routes/documents'));
app.use('/api', requireAuth, require('./routes/chat').router);

app.use('/api', (req, res) => {
    res.status(404).json({ status: 'error', code: 'NOT_FOUND', message: 'ไม่พบ API ที่ร้องขอ' });
});

// ---------- Frontend (production build) ----------
const distDir = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (config.serveFrontend && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

// ---------- Error handler ----------
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err instanceof HttpError) {
        return res.status(err.status).json({ status: 'error', code: err.code, message: err.message, fields: err.fields });
    }
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ status: 'error', code: 'BAD_JSON', message: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' });
    }
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ status: 'error', code: 'TOO_LARGE', message: 'ไฟล์หรือข้อมูลมีขนาดใหญ่เกินกำหนด (สูงสุด 10 MB)', fields: { file: 'ไฟล์ต้องมีขนาดไม่เกิน 10 MB' } });
    }
    console.error(err);
    res.status(500).json({ status: 'error', code: 'INTERNAL', message: 'เกิดข้อผิดพลาดภายในระบบ' });
});

if (require.main === module) {
    require('./ai/processor').resumePending();
    const server = app.listen(config.port, () => {
        console.log(`Knowly backend: http://localhost:${config.port}  (env: ${config.isProd ? 'production' : 'development'})`);
        if (config.serveFrontend) {
            console.log(fs.existsSync(distDir)
                ? `หน้าเว็บ: http://localhost:${config.port}`
                : 'คำเตือน: ยังไม่ได้ build หน้าเว็บ (รัน npm run build ก่อน)');
        }
        console.log(`ฐานข้อมูล: ${config.dbPath}`);
        console.log(config.geminiApiKey
            ? `AI: ${config.geminiModel} + ${config.geminiEmbedModel}`
            : 'AI: ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน backend/.env (ถาม AI จะยังใช้ไม่ได้)');
    });
    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            console.error(`\n[ข้อผิดพลาด] พอร์ต ${config.port} ถูกใช้อยู่ — มีเซิร์ฟเวอร์ Knowly อีกตัวเปิดค้างอยู่ (เช่น npm run dev ในหน้าต่าง Terminal อื่น)\n` +
                'วิธีแก้: ไปที่หน้าต่างนั้นแล้วกด Ctrl + C หรือปิดหน้าต่าง Terminal ทั้งหมด แล้วรันคำสั่งใหม่\n');
            process.exit(1);
        }
        throw err;
    });
}

module.exports = app;
