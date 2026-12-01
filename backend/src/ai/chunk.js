'use strict';

// แบ่งข้อความเป็นส่วนย่อย (chunk) ขนาดพอเหมาะสำหรับค้นหาและส่งให้ AI
// พยายามตัดที่ย่อหน้า → บรรทัด → ช่องว่าง ตามลำดับ และให้แต่ละส่วนซ้อนกันเล็กน้อยเพื่อไม่ให้ใจความขาด

const DEFAULT_SIZE = 900;
const DEFAULT_OVERLAP = 150;

function splitLong(text, size) {
    const parts = [];
    let rest = text;
    while (rest.length > size) {
        let cut = -1;
        for (const sep of ['\n\n', '\n', '. ', ' ']) {
            const idx = rest.lastIndexOf(sep, size);
            if (idx > size * 0.5) { cut = idx + sep.length; break; }
        }
        if (cut === -1) cut = size; // ภาษาไทยที่ไม่มีช่องว่างยาว ๆ: ตัดตามความยาว
        parts.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut);
    }
    if (rest.trim()) parts.push(rest.trim());
    return parts;
}

function chunkPages(pages, { size = DEFAULT_SIZE, overlap = DEFAULT_OVERLAP } = {}) {
    const chunks = [];
    for (const { page, text } of pages) {
        const paragraphs = text.split(/\n{2,}/).flatMap((p) => (p.length > size ? splitLong(p, size) : [p.trim()])).filter(Boolean);
        let current = '';
        for (const para of paragraphs) {
            if (current && current.length + para.length + 2 > size) {
                chunks.push({ page, content: current });
                const tail = current.slice(-overlap);
                const space = tail.indexOf(' ');
                current = (space > -1 && space < overlap / 2 ? tail.slice(space + 1) : tail) + '\n\n' + para;
            } else {
                current = current ? `${current}\n\n${para}` : para;
            }
        }
        if (current.trim()) chunks.push({ page, content: current.trim() });
    }
    return chunks;
}

module.exports = { chunkPages };
