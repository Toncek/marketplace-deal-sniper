import { wb, normalizeText, hasUnnegatedPattern } from '../core/text.js';
import { compileUserPattern, parseWeightedTargets } from '../core/rules.js';

export const CUSTOM_TEMPLATES = {
    gpu_3060_12gb: {
        id: 'gpu_3060_12gb',
        name: 'GPU ~RTX 3060 12GB Class (12GB+ VRAM)',
        defaultBudget: { minPrice: 4500, maxPrice: 12000 },
        include:
            'rtx\\s*3060.*12\\s*g => 6800\n' +
            'rtx\\s*3060(?!.*8\\s*g) => 6800\n' +
            'rx\\s*67[05]0\\s*xt => 7600\n' +
            'rx\\s*6800(?!\\s*xt) => 9200\n' +
            '(?:intel\\s*)?arc\\s*b580 => 8200\n' +
            'rtx\\s*4060\\s*ti.*16\\s*g => 12500',
        mustAlso: '',
        excludeStrict: '8gb, 8 g, laptop, notebook, prebuilt, ครบชุด, จัดสเปค, box only, กล่องเปล่า, เฉพาะกล่อง, ซาก',
        excludeDefects: 'ภาพลาย, artifact, error 43, โค้ด 43, ขุด, mining, รีบอล, อบชิป, เปิดไม่ติด, ภาพไม่ออก, no display',
        bonus: 'synnex, ascenti, strek, advice, jib, warranty, ประกัน, ครบกล่อง, ใบเสร็จ, receipt, 3 พัดลม',
        warn: 'no box, ไม่มีกล่อง, ตัวเปล่า, ประกันหมด, หิ้ว',
        targetFairPrice: 0,
        minCleanRatio: 0.50,
    },
    dev_laptop_32gb: {
        id: 'dev_laptop_32gb',
        name: 'Dev / Linux Laptop (32GB+ RAM)',
        defaultBudget: { minPrice: 12000, maxPrice: 45000 },
        include: 'thinkpad\\s*(?:t14|t14s|p14s|p16s|x1\\s*carbon), macbook\\s*pro\\s*m[1-4], framework\\s*(?:13|16)',
        mustAlso: '32gb, 32 g, 48gb, 64gb',
        excludeStrict: '8gb, 16gb, 4gb, broken, ซาก, เฉพาะกล่อง',
        excludeDefects: 'mdm, icloud, bios lock, ล็อคไบออส, จอแตก, จอเส้น, เปิดไม่ติด',
        bonus: 'warranty, ประกัน, ครบกล่อง, battery 9, us keyboard, eng',
        warn: 'thai keyboard, ไม่มีกล่อง, รอย',
        targetFairPrice: 0,
        minCleanRatio: 0.50,
    },
    blank_auto: {
        id: 'blank_auto',
        name: 'Blank Universal Hunter (Auto Market Median)',
        defaultBudget: { minPrice: 1000, maxPrice: 50000 },
        include: '',
        mustAlso: '',
        excludeStrict: 'box only, กล่องเปล่า, เฉพาะกล่อง, ซาก, parts only',
        excludeDefects: 'เปิดไม่ติด, จอแตก, ภาพลาย, เสีย, พัง, ขายซาก, broken, not working',
        bonus: 'ครบกล่อง, ประกัน, warranty, receipt, ใบเสร็จ',
        warn: 'ไม่มีกล่อง, no box',
        targetFairPrice: 0,
        minCleanRatio: 0.45,
    },
};

function unwrapCompiledRegex(compiled) {
    if (!compiled) return null;
    if (compiled instanceof RegExp) return compiled;
    return compiled.regex instanceof RegExp ? compiled.regex : null;
}

function compileTermMatchers(rawTerms) {
    if (!rawTerms) return [];
    const list = Array.isArray(rawTerms)
        ? rawTerms
        : String(rawTerms).split(/[,\n]+/);

    const matchers = [];
    for (const raw of list) {
        const term = String(raw || '').trim();
        if (!term) continue;
        const re = unwrapCompiledRegex(compileUserPattern(term));
        if (re) {
            matchers.push({ term, re });
        }
    }
    return matchers;
}

function testRegexSafe(re, text) {
    if (!re || !text) return false;
    if (re.global) re.lastIndex = 0;
    return re.test(text);
}

/**
 * Create a dynamic category profile from user-configured custom rules or a template.
 *
 * @param {object} [customRules={}]
 * @returns {object}
 */
export function createCustomProfile(customRules = {}) {
    const base =
        customRules &&
        typeof customRules.templateId === 'string' &&
        Object.prototype.hasOwnProperty.call(CUSTOM_TEMPLATES, customRules.templateId)
            ? CUSTOM_TEMPLATES[customRules.templateId]
            : null;

    const rules = {
        include: '',
        mustAlso: '',
        excludeStrict: '',
        excludeDefects: '',
        bonus: '',
        warn: '',
        targetFairPrice: 0,
        minCleanRatio: 0.50,
        ...(base || {}),
        ...(customRules && typeof customRules === 'object' ? customRules : {}),
    };

    const defaultBudget =
        rules.defaultBudget && typeof rules.defaultBudget === 'object'
            ? {
                  minPrice: Number.isFinite(Number(rules.defaultBudget.minPrice))
                      ? Number(rules.defaultBudget.minPrice)
                      : 4500,
                  maxPrice: Number.isFinite(Number(rules.defaultBudget.maxPrice))
                      ? Number(rules.defaultBudget.maxPrice)
                      : 12000,
              }
            : { minPrice: 4500, maxPrice: 12000 };

    const targetFairPrice = Number(rules.targetFairPrice) > 0 ? Number(rules.targetFairPrice) : 0;
    const minCleanRatio =
        Number.isFinite(Number(rules.minCleanRatio)) && Number(rules.minCleanRatio) > 0
            ? Number(rules.minCleanRatio)
            : 0.50;

    const customRequireRe = unwrapCompiledRegex(compileUserPattern(rules.mustAlso || ''));
    const excludeContextRe = unwrapCompiledRegex(compileUserPattern(rules.excludeStrict || ''));
    const defectRe = unwrapCompiledRegex(compileUserPattern(rules.excludeDefects || ''));
    const rejectionRules = defectRe
        ? [{ reason: 'Custom Defect Rule', re: defectRe }]
        : [];

    const bonusMatchers = compileTermMatchers(rules.bonus || '');
    const warnMatchers = compileTermMatchers(rules.warn || '');

    const parsedTargets = parseWeightedTargets(rules.include || '') || [];
    const catalog = parsedTargets
        .filter((t) => t && t.regex)
        .map((target, idx) => {
            const fairPrice = target.fairPrice || (targetFairPrice > 0 ? targetFairPrice : null);
            const minClean = fairPrice
                ? Math.max(500, Math.round(fairPrice * minCleanRatio))
                : 500;
            const label = target.label || target.name || target.raw || `Custom Target ${idx + 1}`;
            const slug =
                String(label)
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '_')
                    .replace(/^_|_$/g, '') || `item_${idx + 1}`;

            return {
                id: target.id || `custom_${idx + 1}_${slug.slice(0, 24)}`,
                name: label,
                tier: target.tier ?? 1,
                specScore: target.specScore ?? 75,
                fairPrice,
                minClean,
                patterns: [target.regex],
            };
        });

    if (catalog.length === 0 && customRequireRe) {
        const fairPrice = targetFairPrice > 0 ? targetFairPrice : null;
        catalog.push({
            id: 'custom_catch_all',
            name: rules.name || 'Custom Item',
            tier: 1,
            specScore: 70,
            fairPrice,
            minClean: fairPrice ? Math.max(500, Math.round(fairPrice * minCleanRatio)) : 500,
            patterns: [/.+/s],
        });
    }

    function analyzeSignals(ctx = {}) {
        const text = normalizeText(ctx.text || ctx.combinedAll || '');
        const model = ctx.model;

        const tags = [];
        let bonusCount = 0;
        let warnCount = 0;

        for (const { term, re } of bonusMatchers) {
            if (hasUnnegatedPattern(text, re)) {
                bonusCount += 1;
                tags.push(`✨ ${term}`);
            }
        }

        for (const { term, re } of warnMatchers) {
            if (hasUnnegatedPattern(text, re)) {
                warnCount += 1;
                tags.push(`⚠️ ${term}`);
            }
        }

        const missingRequired = Boolean(customRequireRe && !testRegexSafe(customRequireRe, text));
        if (missingRequired) {
            tags.push('❌ Missing Required Spec');
        }

        const bonus = Math.min(14, bonusCount * 4);
        const warnPenalty = Math.min(9, warnCount * 3);
        const scoreDelta = bonus - warnPenalty;
        const fairPrice =
            (model && model.fairPrice > 0 ? model.fairPrice : null) ??
            (targetFairPrice > 0 ? targetFairPrice : 0);

        return {
            fairPrice,
            scoreDelta,
            tags,
            bonus,
            missingRequired,
        };
    }

    function buildInquiryMessage(entry, state = {}) {
        const ev = entry && entry.ev ? entry.ev : entry;
        const itemName = ev?.model?.name || ev?.match?.name || ev?.title || 'สินค้าชิ้นนี้';
        const priceVal = ev?.priceValue ?? ev?.price;
        const priceStr = priceVal ? ` ราคา ${Math.round(priceVal).toLocaleString()} บาท` : '';

        const q1 =
            `1. สินค้าสภาพเป็นอย่างไรบ้างครับ ใช้งานปกติ ไม่มีตำหนิหรือปัญหาซ่อนเร้นใช่ไหมครับ (working condition, no hidden defects)?\n`;
        const q2 =
            `2. มีอุปกรณ์ กล่อง ใบเสร็จ หรือประกันเหลืออยู่ไหมครับ รบกวนขอรูปหรือผลเทสเพิ่มเติมได้ไหมครับ?\n`;

        if (ev?.isReachable) {
            return (
                `สวัสดีครับ สนใจ ${itemName}${priceStr} ครับ ของยังอยู่ไหมครับ?\n` +
                q1 +
                q2 +
                `3. ผมสามารถเข้าไปเช็กของและรับเองได้ (local pickup) นัดรับแถวไหนได้บ้างครับ? ขอบคุณครับ`
            );
        }

        const homeCity =
            state && typeof state.homeCity === 'string' && state.homeCity.trim()
                ? state.homeCity.trim()
                : 'ต่างจังหวัด';

        return (
            `สวัสดีครับ สนใจ ${itemName}${priceStr} ครับ ของยังอยู่ไหมครับ?\n` +
            q1 +
            q2 +
            `3. ผมอยู่${homeCity} มีบริการเก็บเงินปลายทาง (COD) หรือจัดส่งผ่านแพลตฟอร์มไหมครับ? ` +
            `ก่อนส่งขอวิดีโอคอลดูของจริงสักครู่ได้ไหมครับ ขอบคุณครับ`
        );
    }

    return {
        id: 'custom',
        name: '🎯 Custom Rules',
        shortName: 'custom item',
        isDynamicPricing: true,
        allowImport: true,
        minPlausiblePrice: 500,
        defaultBudget,
        catalog,
        customRequireRe,
        rejectionRules,
        excludeContextRe,
        analyzeSignals,
        buildInquiryMessage,
    };
}

export { wb };
export default createCustomProfile;
