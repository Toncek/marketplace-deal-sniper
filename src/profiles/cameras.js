import { wb, hasUnnegatedPattern } from '../core/text.js';

const MODELS = [
    // --- Sony Alpha / Cinema Line ---
    {
        id: 'sony_a7_iv', name: 'Sony A7 IV', tier: 2, specScore: 91,
        fairPrice: 56000, minClean: 40000,
        patterns: [
            wb(`(?:sony\\s*(?:alpha\\s*)?)?a\\s*7\\s*(?:iv|m4|mark\\s*(?:iv|4)|4)(?!\\s*(?:r|s|c))`),
            wb(`ilce[-\\s]*7m4`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^a\s*7\s*(?:iv|m4|4)(?![a-z0-9])/i,
    },
    {
        id: 'sony_a7c_ii', name: 'Sony A7C II', tier: 2, specScore: 89,
        fairPrice: 54000, minClean: 38000,
        patterns: [
            wb(`(?:sony\\s*(?:alpha\\s*)?)?a\\s*7\\s*c\\s*(?:ii|2|m2|mark\\s*(?:ii|2))`),
            wb(`ilce[-\\s]*7cm2`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^a\s*7\s*c\s*(?:ii|2|m2)(?![a-z0-9])/i,
    },
    {
        id: 'sony_a7c_r', name: 'Sony A7C R', tier: 3, specScore: 94,
        fairPrice: 72000, minClean: 52000,
        patterns: [
            wb(`(?:sony\\s*(?:alpha\\s*)?)?a\\s*7\\s*c\\s*r`),
            wb(`ilce[-\\s]*7cr`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^a\s*7\s*c\s*r(?![a-z0-9])/i,
    },
    {
        id: 'sony_a7r_v', name: 'Sony A7R V', tier: 3, specScore: 97,
        fairPrice: 88000, minClean: 64000,
        patterns: [
            wb(`(?:sony\\s*(?:alpha\\s*)?)?a\\s*7\\s*r\\s*(?:v|5|m5|mark\\s*(?:v|5))`),
            wb(`ilce[-\\s]*7rm5`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^a\s*7\s*r\s*(?:v|5|m5)(?![a-z0-9])/i,
    },
    {
        id: 'sony_a6700', name: 'Sony A6700', tier: 1, specScore: 84,
        fairPrice: 38000, minClean: 26000,
        patterns: [
            wb(`(?:sony\\s*(?:alpha\\s*)?)?a\\s*6700`),
            wb(`ilce[-\\s]*6700`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^a\s*6700(?![a-z0-9])/i,
    },
    {
        id: 'sony_fx30', name: 'Sony FX30', tier: 2, specScore: 86,
        fairPrice: 46000, minClean: 32000,
        patterns: [
            wb(`(?:sony\\s*)?fx\\s*30`),
            wb(`ilme[-\\s]*fx30`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^fx\s*30(?![a-z0-9])/i,
    },
    {
        id: 'sony_fx3', name: 'Sony FX3', tier: 3, specScore: 96,
        fairPrice: 95000, minClean: 68000,
        patterns: [
            wb(`(?:sony\\s*)?fx\\s*3(?!\\s*0)`),
            wb(`ilme[-\\s]*fx3(?!\\s*0)`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^fx\s*3(?!\s*0)(?![a-z0-9])/i,
    },

    // --- Fujifilm ---
    {
        id: 'fujifilm_x100vi', name: 'Fujifilm X100VI', tier: 3, specScore: 90,
        fairPrice: 54000, minClean: 38000,
        patterns: [wb(`(?:fuji(?:film)?\\s*)?x\\s*100\\s*(?:vi|6)`)],
        fuzzyBrand: ['fujifilm', 'fuji'], adjacentModelRe: /^x\s*100\s*(?:vi|6)(?![a-z0-9])/i,
    },
    {
        id: 'fujifilm_xt5', name: 'Fujifilm X-T5', tier: 2, specScore: 88,
        fairPrice: 44000, minClean: 31000,
        patterns: [wb(`(?:fuji(?:film)?\\s*)?x[-\\s]*t\\s*5(?!\\s*0)`)],
        fuzzyBrand: ['fujifilm', 'fuji'], adjacentModelRe: /^x\s*t\s*5(?!\s*0)(?![a-z0-9])/i,
    },
    {
        id: 'fujifilm_xs20', name: 'Fujifilm X-S20', tier: 1, specScore: 82,
        fairPrice: 34000, minClean: 24000,
        patterns: [wb(`(?:fuji(?:film)?\\s*)?x[-\\s]*s\\s*20`)],
        fuzzyBrand: ['fujifilm', 'fuji'], adjacentModelRe: /^x\s*s\s*20(?![a-z0-9])/i,
    },
    {
        id: 'fujifilm_xm5', name: 'Fujifilm X-M5', tier: 1, specScore: 78,
        fairPrice: 24500, minClean: 17000,
        patterns: [wb(`(?:fuji(?:film)?\\s*)?x[-\\s]*m\\s*5`)],
        fuzzyBrand: ['fujifilm', 'fuji'], adjacentModelRe: /^x\s*m\s*5(?![a-z0-9])/i,
    },

    // --- Canon EOS R ---
    {
        id: 'canon_eos_r6_ii', name: 'Canon EOS R6 II', tier: 2, specScore: 92,
        fairPrice: 58000, minClean: 41000,
        patterns: [wb(`(?:canon\\s*(?:eos\\s*)?|eos\\s*)?r\\s*6\\s*(?:ii|2|m2|mark\\s*(?:ii|2))`)],
        fuzzyBrand: ['canon'], adjacentModelRe: /^(?:eos\s*)?r\s*6\s*(?:ii|2|m2)(?![a-z0-9])/i,
    },
    {
        id: 'canon_eos_r8', name: 'Canon EOS R8', tier: 1, specScore: 83,
        fairPrice: 36000, minClean: 25000,
        patterns: [wb(`(?:canon\\s*(?:eos\\s*)?|eos\\s*)r\\s*8(?!\\s*(?:\\d|c))`)],
        fuzzyBrand: ['canon'], adjacentModelRe: /^(?:eos\s*)?r\s*8(?!\s*(?:\d|c))(?![a-z0-9])/i,
    },
    {
        id: 'canon_eos_r5', name: 'Canon EOS R5', tier: 3, specScore: 95,
        fairPrice: 72000, minClean: 50000,
        patterns: [wb(`(?:canon\\s*(?:eos\\s*)?|eos\\s*)r\\s*5(?!\\s*(?:\\d|ii|2|mark\\s*(?:ii|2)|c))`)],
        fuzzyBrand: ['canon'], adjacentModelRe: /^(?:eos\s*)?r\s*5(?!\s*(?:\d|ii|2|c))(?![a-z0-9])/i,
    },

    // --- Nikon Z ---
    {
        id: 'nikon_zf', name: 'Nikon Zf', tier: 2, specScore: 87,
        fairPrice: 52000, minClean: 36000,
        patterns: [wb(`(?:nikon\\s*)?z\\s*f(?!\\s*c)`)],
        fuzzyBrand: ['nikon'], adjacentModelRe: /^z\s*f(?!\s*c)(?![a-z0-9])/i,
    },
    {
        id: 'nikon_z6_iii', name: 'Nikon Z6 III', tier: 2, specScore: 91,
        fairPrice: 64000, minClean: 45000,
        patterns: [wb(`(?:nikon\\s*)?z\\s*6\\s*(?:iii|3|m3|mark\\s*(?:iii|3))`)],
        fuzzyBrand: ['nikon'], adjacentModelRe: /^z\s*6\s*(?:iii|3|m3)(?![a-z0-9])/i,
    },
    {
        id: 'nikon_z8', name: 'Nikon Z8', tier: 3, specScore: 98,
        fairPrice: 95000, minClean: 68000,
        patterns: [wb(`(?:nikon\\s*)?z\\s*8(?!\\s*(?:mm|\\d|pro|ultra|gb|tb))`)],
        fuzzyBrand: ['nikon'], adjacentModelRe: /^z\s*8(?!\s*(?:mm|\d))(?![a-z0-9])/i,
    },

    // --- Ricoh GR ---
    {
        id: 'ricoh_gr_iiix', name: 'Ricoh GR IIIx', tier: 2, specScore: 82,
        fairPrice: 31500, minClean: 21500,
        patterns: [wb(`(?:ricoh\\s*)?gr\\s*(?:iii|3)\\s*x`)],
        fuzzyBrand: ['ricoh'], adjacentModelRe: /^gr\s*(?:iii|3)\s*x(?![a-z0-9])/i,
    },
    {
        id: 'ricoh_gr_iii', name: 'Ricoh GR III', tier: 1, specScore: 80,
        fairPrice: 28500, minClean: 19500,
        patterns: [wb(`(?:ricoh\\s*)?gr\\s*(?:iii|3)(?!\\s*x)`)],
        fuzzyBrand: ['ricoh'], adjacentModelRe: /^gr\s*(?:iii|3)(?!\s*x)(?![a-z0-9])/i,
    },
];

const EXCLUDE_CONTEXT_RE = /(?:เฉพาะเลนส์|ขายแต่เลนส์|ขายเฉพาะเลนส์|lens\s*only|เฉพาะบอดี้ไม่ขาย|กระเป๋ากล้อง|สายคล้องกล้อง|เคสกล้อง|ฟิล์มกล้อง|เคจกล้อง|smallrig\s*cage|แบตแท้แยก|notebook|laptop|โน๊ตบุ๊ค|โน้ตบุ๊ก)/i;

const ACCESSORY_ONLY_TITLE_RE = /^(?:ขาย|ปล่อย|ส่งต่อ|โล๊ะ)?\s*(?:เฉพาะ\s*)?(?:เลนส์|กระเป๋า|แบตเตอรี่|แบต|แท่นชาร์จ|เคส|เคจ|สายคล้อง|ฟิลเตอร์|ฮู้ด|กล่องเปล่า|เฉพาะกล่อง)(?![a-z0-9])/i;

// Body paint/corner scuffs are NOT rejected.
const REJECTION_RULES = [
    {
        reason: 'Lens / Sensor Fungus or Haze',
        re: /(?:ราขึ้น|ขึ้นรา|มีรา|ฝ้า|fungus|haze)/gi,
    },
    {
        reason: 'Scratched / Cracked Lens Element',
        re: /(?:รอยที่หน้าเลนส์|หน้าเลนส์เป็นรอย|ชิ้นเลนส์แตก|หน้าเลนส์แตก|หน้าเลนส์ร้าว)/gi,
    },
    {
        reason: 'Sensor Burn / Dead Pixels',
        re: /(?:เลเซอร์|sensor\s*burn|เซนเซอร์ไหม้|เซ็นเซอร์ไหม้|พิกเซลเสีย|dead\s*pixel)/gi,
    },
    {
        reason: 'Shutter / IBIS Error',
        re: /(?:ชัตเตอร์เสีย|กันสั่นเสีย|ibis\s*error|err\s*01|err\s*20)/gi,
    },
    {
        reason: 'Water Damage / Parts Only',
        re: /(?:ตกน้ำ|โดนน้ำ|น้ำเข้า|ขายซาก|ขายเป็นอะไหล่|เปิดไม่ติด|บอร์ดเสีย|for\s*parts)/gi,
    },
];

const IMPORT_RE = /(?:ประกันร้าน|เครื่องนอก|เครื่องหิ้ว|grey\s*market|parallel\s*import|ไม่มีประกันศูนย์|ไม่ประกันศูนย์|เมนูอังกฤษอย่างเดียว)/gi;

const TH_WARRANTY_RE = /(?:ประกันศูนย์ไทย|ศูนย์ไทย|ประกันศูนย์|sony\s*thai|canon\s*thai|nikon\s*thai|fujifilm\s*thai|big\s*camera|ec-mall|fotofile|zoom\s*camera|av\s*camera)/i;
const BUNDLED_LENS_RE = /(?:พร้อมเลนส์|แถมเลนส์|\+\s*เลนส์|\bkit\b|เลนส์คิท|เลนส์\s*\d{2}(?:-\d{2,3})?\s*mm|(?<!\d)\d{2}(?:-\d{2,3})?\s*mm\s*f\/?\d)/i;
const SHUTTER_COUNT_RE = /(?:ชัตเตอร์|shutter(?:\s*count)?|(?<![a-z0-9])sc(?![a-z0-9]))\s*[:：]?\s*(?:ประมาณ|ราวๆ?|แค่|เพียง)?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?\s*[kK]|\d{1,6})(?:\s*(?:ครั้ง|รูป|shots?))?/i;
const BNIB_RE = /(?:มือ\s*1\s*(?:ยังไม่แกะ|ไม่แกะซีล|ในซีล)|ของใหม่ยังไม่แกะซีล|\bbnib\b|ใหม่ในซีล)/i;
const MINT_COND_RE = /(?:สภาพนางฟ้า|สภาพ\s*9[89]\s*%|สวยกริบ|สวยกริ๊บ|เหมือนมือ\s*1)/i;

function isImportItem(text) {
    if (!text) return false;
    return hasUnnegatedPattern(text, IMPORT_RE);
}

function getFloorAdjustment() {
    return 0;
}

function detectShutterCount(text) {
    if (!text) return null;
    const m = SHUTTER_COUNT_RE.exec(text);
    if (!m) return null;
    const raw = m[1].replace(/,/g, '').trim().toLowerCase();
    if (raw.endsWith('k')) {
        const val = parseFloat(raw.slice(0, -1));
        return Number.isFinite(val) ? Math.round(val * 1000) : null;
    }
    const val = parseInt(raw, 10);
    return Number.isFinite(val) && val >= 0 && val <= 1000000 ? val : null;
}

function analyzeSignals(ctx = {}) {
    const text = ctx.text || ctx.combinedAll || '';
    const model = ctx.model;
    const isImport = Boolean(ctx.isImport ?? isImportItem(text));

    const shutterCount = detectShutterCount(text);
    const hasBundledLens = BUNDLED_LENS_RE.test(text);
    const hasThWarranty = !isImport && TH_WARRANTY_RE.test(text);
    const isBnib = BNIB_RE.test(text);
    const isMint = !isBnib && MINT_COND_RE.test(text);

    let fairPrice = model ? model.fairPrice : 0;
    let scoreDelta = 0;
    const tags = [];

    if (isImport) {
        fairPrice = Math.round(fairPrice * 0.85);
        scoreDelta -= 3;
        tags.push('🌏 Import');
    }

    if (shutterCount !== null) {
        if (shutterCount < 5000) {
            scoreDelta += 5;
            tags.push('📷 <5k SC');
        } else if (shutterCount > 80000) {
            scoreDelta -= 8;
            tags.push('📷 High SC');
        } else {
            tags.push(`📷 ${shutterCount >= 1000 ? `${Math.round(shutterCount / 1000)}k` : shutterCount} SC`);
        }
    }

    if (hasBundledLens) {
        scoreDelta += 5;
        tags.push('🔭 +Lens');
    }

    if (hasThWarranty) {
        scoreDelta += 4;
        tags.push('🛡️ TH Warranty');
    }

    if (isBnib) {
        scoreDelta += 5;
        tags.push('🆕 Sealed');
    } else if (isMint) {
        scoreDelta += 2;
        tags.push('✨ Mint');
    }

    const hwScore = model ? model.specScore : 0;

    return {
        fairPrice,
        hwScore,
        scoreDelta,
        tags,
        shutterCount,
        hasBundledLens,
        hasThWarranty,
        hasWarranty: hasThWarranty,
        isImport,
        isBnib,
        isMint,
    };
}

function buildInquiryMessage(entry, state = {}) {
    const ev = entry && entry.ev ? entry.ev : entry;
    const priceStr = ev.priceValue ? ` ราคา ${Math.round(ev.priceValue).toLocaleString()} บาท` : '';

    const q1 = `1. รบกวนสอบถามจำนวนชัตเตอร์ (Shutter Count) ล่าสุดประมาณเท่าไหร่ครับ และเป็นเครื่องประกันศูนย์ไทยหรือประกันร้านครับ?\n`;
    const q2 = `2. เซนเซอร์และชิ้นเลนส์ใสไม่มีรา/ฝ้า ไม่มีรอยที่หน้าเลนส์ ไม่มีจุดเดดพิกเซล และระบบชัตเตอร์/กันสั่น (IBIS) ทำงานปกติทุกอย่างใช่ไหมครับ?\n`;

    if (ev.isReachable) {
        return (
            `สวัสดีครับ สนใจ ${ev.model.name}${priceStr} ครับ กล้องยังอยู่ไหมครับ?\n` +
            q1 +
            q2 +
            `3. ผมสามารถเข้าไปเช็กกล้องและรับเองได้ นัดรับได้ที่ไหนครับ? ขอบคุณครับ`
        );
    }

    const homeCity = state && typeof state.homeCity === 'string' && state.homeCity.trim()
        ? state.homeCity.trim()
        : 'ต่างจังหวัด';

    return (
        `สวัสดีครับ สนใจ ${ev.model.name}${priceStr} ครับ กล้องยังอยู่ไหมครับ?\n` +
        q1 +
        q2 +
        `3. ผมอยู่${homeCity} มีบริการเก็บเงินปลายทาง (COD) หรือสั่งผ่าน Shopee ไหมครับ?\n` +
        `ถ้าส่งได้ ก่อนส่งขอวิดีโอคอลดูตัวกล้อง หน้าเซนเซอร์/เลนส์ และลองกดชัตเตอร์สักครู่ได้ไหมครับ พร้อมจบครับ ขอบคุณครับ`
    );
}

export const camerasProfile = {
    id: 'cameras',
    name: 'Cameras (Mirrorless & Compact)',
    shortName: 'camera',
    defaultBudget: { minPrice: 12000, maxPrice: 75000 },
    minPlausiblePrice: 4000,
    importLabel: 'Grey/Import',
    importTag: '🌏 Import',
    importFloorFactor: 0.85,
    models: MODELS,
    excludeContextRe: EXCLUDE_CONTEXT_RE,
    accessoryOnlyTitleRe: ACCESSORY_ONLY_TITLE_RE,
    rejectionRules: REJECTION_RULES,
    isImportItem,
    getFloorAdjustment,
    detectShutterCount,
    analyzeSignals,
    buildInquiryMessage,
};

export default camerasProfile;
