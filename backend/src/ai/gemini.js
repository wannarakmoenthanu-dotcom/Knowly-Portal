'use strict';

// เรียก Google Gemini API ผ่าน REST โดยตรง (ไม่ต้องติดตั้ง SDK)
// API Key ใช้เฉพาะฝั่ง Backend เท่านั้น ไม่ส่งไปที่หน้าเว็บ

const config = require('../config');
const { HttpError } = require('../http');

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const EMBED_DIM = 768;

const isConfigured = () => Boolean(config.geminiApiKey);

// แปลงข้อผิดพลาดจาก Gemini เป็นข้อความภาษาไทยที่ผู้ใช้เข้าใจได้
function toHttpError(status, body) {
    const detail = body?.error?.message ? ` (${body.error.message.slice(0, 200)})` : '';
    if (status === 400 && /API key/i.test(detail)) return new HttpError(502, 'GEMINI_API_KEY ไม่ถูกต้อง กรุณาตรวจสอบไฟล์ backend/.env', 'AI_KEY_INVALID');
    if (status === 401 || status === 403) return new HttpError(502, 'GEMINI_API_KEY ไม่ถูกต้องหรือไม่มีสิทธิ์ใช้งาน กรุณาตรวจสอบไฟล์ backend/.env', 'AI_KEY_INVALID');
    if (status === 404) return new HttpError(502, `ไม่พบโมเดล AI ที่ตั้งค่าไว้ กรุณาตรวจสอบ GEMINI_MODEL / GEMINI_EMBED_MODEL${detail}`, 'AI_MODEL_NOT_FOUND');
    if (status === 429) return new HttpError(503, 'มีการใช้งาน AI มากเกินโควตาชั่วคราว กรุณารอสักครู่แล้วลองใหม่', 'AI_RATE_LIMIT');
    return new HttpError(502, `บริการ AI ตอบกลับผิดพลาด (${status})${detail}`, 'AI_ERROR');
}

async function call(path, body, timeoutMs = config.aiTimeoutMs) {
    if (!isConfigured()) throw new HttpError(503, 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในไฟล์ backend/.env', 'AI_NOT_CONFIGURED');
    let res;
    try {
        res = await fetch(`${BASE}/${path}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': config.geminiApiKey },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(timeoutMs),
        });
    } catch (err) {
        if (err.name === 'TimeoutError') throw new HttpError(504, 'AI ใช้เวลาตอบนานเกินไป กรุณาลองใหม่อีกครั้ง', 'AI_TIMEOUT');
        throw new HttpError(502, 'เชื่อมต่อบริการ AI ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต', 'AI_NETWORK');
    }
    let data = null;
    try { data = await res.json(); } catch { /* ignore */ }
    if (!res.ok) throw toHttpError(res.status, data);
    return data;
}

// สร้าง embedding ทีละชุด (สูงสุด 100 ข้อความต่อคำขอ)
async function embed(texts, taskType = 'RETRIEVAL_DOCUMENT') {
    const model = `models/${config.geminiEmbedModel}`;
    const out = [];
    for (let i = 0; i < texts.length; i += 100) {
        const batch = texts.slice(i, i + 100);
        const data = await call(`${model}:batchEmbedContents`, {
            requests: batch.map((text) => ({ model, content: { parts: [{ text }] }, taskType, outputDimensionality: EMBED_DIM })),
        }, 60000);
        if (!Array.isArray(data?.embeddings) || data.embeddings.length !== batch.length) {
            throw new HttpError(502, 'บริการ AI ส่ง embedding กลับมาไม่ครบ', 'AI_ERROR');
        }
        for (const e of data.embeddings) out.push(normalize(Float32Array.from(e.values)));
    }
    return out;
}

function normalize(vec) {
    let sum = 0;
    for (const v of vec) sum += v * v;
    const norm = Math.sqrt(sum) || 1;
    for (let i = 0; i < vec.length; i++) vec[i] /= norm;
    return vec;
}

// สร้างคำตอบ: history = [{ role: 'user' | 'model', text }]
async function generate({ system, history }) {
    const data = await call(`models/${config.geminiModel}:generateContent`, {
        systemInstruction: { parts: [{ text: system }] },
        contents: history.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
        generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
    });
    const cand = data?.candidates?.[0];
    const text = (cand?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
    if (!text) {
        if (data?.promptFeedback?.blockReason || cand?.finishReason === 'SAFETY') {
            throw new HttpError(422, 'AI ไม่สามารถตอบคำถามนี้ได้ตามนโยบายความปลอดภัย กรุณาปรับคำถาม', 'AI_BLOCKED');
        }
        throw new HttpError(502, 'AI ไม่ได้ส่งคำตอบกลับมา กรุณาลองใหม่อีกครั้ง', 'AI_EMPTY');
    }
    return text;
}

module.exports = { isConfigured, embed, generate, EMBED_DIM };
