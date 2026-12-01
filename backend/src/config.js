'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const ROOT = path.join(__dirname, '..');

const config = {
    port: Number(process.env.PORT) || 3000,
    isProd: process.env.NODE_ENV === 'production',
    isTest: process.env.NODE_ENV === 'test',
    allowedOrigins: (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    // ค่าเริ่มต้น 'loopback' = เชื่อ proxy ที่รันบนเครื่องเดียวกัน (Vite, ลิงก์แชร์ cloudflared) เพื่อให้รู้ IP จริงของผู้ใช้
    trustProxy: process.env.TRUST_PROXY ? (Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY) : 'loopback',
    // ให้ Backend ส่งหน้าเว็บที่ build แล้วด้วย (โหมด production และ npm run share)
    serveFrontend: process.env.NODE_ENV === 'production' || process.env.SERVE_FRONTEND === '1',
    dbPath: process.env.DB_PATH || path.join(ROOT, 'data', 'knowly.db'),
    uploadDir: process.env.UPLOAD_DIR || path.join(ROOT, 'uploads'),
    maxUploadBytes: 10 * 1024 * 1024,
    sessionDays: 30, // "จดจำฉันไว้ในระบบ"
    shortSessionHours: 12, // ไม่ได้เลือกจดจำ
    appUrl: process.env.APP_URL || 'http://localhost:5173',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    geminiEmbedModel: process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001',
    aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS) || 45000,
    // ค่าความคล้ายขั้นต่ำ (0–1) ที่ถือว่าส่วนของเอกสาร "เกี่ยวข้อง" กับคำถาม
    minSimilarity: Number(process.env.RAG_MIN_SIMILARITY) || 0.55,
};

module.exports = config;
