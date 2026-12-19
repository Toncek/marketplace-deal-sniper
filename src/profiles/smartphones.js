import { wb, isNegatedAt, hasUnnegatedPattern } from '../core/text.js';

/**
 * Compute hardware composite score for a smartphone model using original weights:
 * Speed (36%) > Camera (30%) > Battery (22%) > Weight (12%).
 */
function computePhoneSpecScore(m) {
    return Math.round(m.speed * 0.36 + m.camera * 0.30 + m.battery * 0.22 + m.weight * 0.12);
}

const RAW_MODELS = [
    // --- 2026 Flagships ---
    {
        id: 'xiaomi_17_ultra', name: 'Xiaomi 17 Ultra', tier: 3, code: '2512BPNDAG (Global/TH)',
        speed: 100, camera: 100, battery: 91, weight: 69,
        fair256: 31000, fair512: 34000, minClean: 21000,
        patterns: [
            wb(`(?:xi?a?o?mi|xiomi|xaomi|xaiomi|mi|เสี่ยวหมี่)\\s*17\\s*u(?:ltra|ltar|lta)?`),
            wb(`(?<!core\\s*)(?<!yoga\\s*)(?<!zenbook\\s*)17\\s*u(?:ltra|ltar|lta)(?!\\s*[579]\\b)`),
        ],
        fuzzyBrand: ['xiaomi', 'mi'], adjacentModelRe: /^17\s*u(?:ltra|ltar|lta)?(?![a-z0-9])/i,
    },
    {
        id: 'oppo_find_x10_pro', name: 'OPPO Find X10 Pro', tier: 2, code: 'Global/TH',
        speed: 100, camera: 99, battery: 100, weight: 68,
        fair256: 32000, fair512: 35000, minClean: 22000,
        patterns: [wb(`(?:opp?o|ออปโป้)?\\s*fin[dg]\\s*x\\s*10\\s*p(?:ro|or)?`)],
        fuzzyBrand: ['oppo'], adjacentModelRe: /^(?:fin[dg]\s*)?x\s*10\s*p(?:ro|or)?(?![a-z0-9])/i,
    },
    {
        id: 'oppo_find_x10', name: 'OPPO Find X10', tier: 1, code: 'Global/TH',
        speed: 99, camera: 94, battery: 100, weight: 80,
        fair256: 29000, fair512: 32000, minClean: 20000,
        patterns: [wb(`(?:opp?o|ออปโป้)?\\s*fin[dg]\\s*x\\s*10(?!\\s*(?:p(?:ro|or)?|u(?:ltra)?|s\\b))`)],
        fuzzyBrand: ['oppo'], adjacentModelRe: /^fin[dg]\s*x\s*10(?!\s*(?:p(?:ro|or)?|u(?:ltra)?|s\b))(?![a-z0-9])/i,
    },
    {
        id: 'oppo_find_x9_ultra', name: 'OPPO Find X9 Ultra', tier: 3, code: 'Global',
        speed: 100, camera: 100, battery: 97, weight: 60,
        fair256: 32000, fair512: 35000, minClean: 22000,
        patterns: [wb(`(?:opp?o|ออปโป้)?\\s*fin[dg]\\s*x\\s*9\\s*u(?:ltra|ltar|lta)`)],
        fuzzyBrand: ['oppo'], adjacentModelRe: /^(?:fin[dg]\s*)?x\s*9\s*u(?:ltra|ltar|lta)?(?![a-z0-9])/i,
    },
    {
        id: 'vivo_x300_pro', name: 'Vivo X300 Pro', tier: 2, code: 'Global/TH (not V2502A)',
        speed: 98, camera: 99, battery: 95, weight: 67,
        fair256: 27000, fair512: 29500, minClean: 18500,
        patterns: [wb(`(?:viv?o|วีโว่)?\\s*x\\s*300\\s*p(?:ro|or)(?!\\s*mini)`)],
        fuzzyBrand: ['vivo'], adjacentModelRe: /^x\s*300\s*p(?:ro|or)(?!\s*mini)(?![a-z0-9])/i,
    },
    {
        id: 'vivo_x300', name: 'Vivo X300', tier: 1, code: 'Global/TH',
        speed: 97, camera: 91, battery: 93, weight: 86,
        fair256: 22000, fair512: 24500, minClean: 15000,
        patterns: [wb(`(?:viv?o|วีโว่)?\\s*x\\s*300(?!\\s*(?:p(?:ro|or)|fe|mini|u(?:ltra)?|s\\b))`)],
        fuzzyBrand: ['vivo'], adjacentModelRe: /^x\s*300(?!\s*(?:p(?:ro|or)|fe|mini|u(?:ltra)?|s\b))(?![a-z0-9])/i,
    },
    {
        id: 'samsung_s26_ultra', name: 'Samsung Galaxy S26 Ultra', tier: 3, code: 'SM-S948B (Thai)',
        speed: 100, camera: 95, battery: 78, weight: 72,
        fair256: 33000, fair512: 36000, minClean: 23000,
        patterns: [
            wb(`(?:s[au]ms[au]ng|samsug|ss|galaxy|ซัมซุง)?\\s*s\\s*26\\s*u(?:ltra|ltar|lta)?`),
            wb(`(?:s[au]ms[au]ng|galaxy|ซัมซุง)\\s*a\\s*26\\s*u(?:ltra|ltar|lta)`),
            wb(`(?:s[au]ms[au]ng|ss|galaxy|ซัมซุง)?\\s*s\\s*26\\s*(?:อัลตร้า|อุลตร้า|อัลตรา)`),
        ],
        fuzzyBrand: ['samsung', 'galaxy'], adjacentModelRe: /^(?:galaxy\s+)?[sa]\s*26\s*(?:u(?:ltra|ltar|lta)?|อัลตร้า|อุลตร้า)(?![a-z0-9])/i,
    },
    {
        id: 'oneplus_15', name: 'OnePlus 15', tier: 1, code: 'CPH2747 (Global)',
        speed: 100, camera: 87, battery: 99, weight: 76,
        fair256: 22000, fair512: 24500, minClean: 15000,
        patterns: [wb(`(?:one\\s*plus|1\\+|วันพลัส)\\s*15(?!\\s*(?:r|s|t|pro|\\d))`)],
        fuzzyBrand: ['oneplus'], adjacentModelRe: /^15(?!\s*(?:r|s|t|pro|\d))(?![a-z0-9])/i,
    },
    {
        id: 'xiaomi_17t_pro', name: 'Xiaomi 17T Pro', tier: 2, code: 'Global/TH',
        speed: 97, camera: 89, battery: 98, weight: 74,
        fair256: 18500, fair512: 20500, minClean: 12500,
        patterns: [wb(`(?:(?<!red\\s*)xi?a?o?mi|xiomi|xaomi|(?<!red)mi|เสี่ยวหมี่)?\\s*17\\s*t\\s*p(?:ro|or)`)],
        fuzzyBrand: ['xiaomi', 'mi'], adjacentModelRe: /^17\s*t\s*p(?:ro|or)(?![a-z0-9])/i,
    },
    {
        id: 'xiaomi_17', name: 'Xiaomi 17', tier: 1, code: 'Global/TH',
        speed: 99, camera: 88, battery: 88, weight: 94,
        fair256: 21500, fair512: 24000, minClean: 15000,
        patterns: [wb(`(?:(?<!red\\s*)xi?a?o?mi|xiomi|xaomi|(?<!red)mi|เสี่ยวหมี่)?\\s*17(?!\\s*(?:t|u(?:ltra|ltar|lta)?|p(?:ro|or)|s|c|lite|\\d))`)],
        fuzzyBrand: ['xiaomi', 'mi'], adjacentModelRe: /^17(?!\s*(?:t|u(?:ltra)?|p(?:ro)?|s|c|lite|\d))(?![a-z0-9])/i,
    },
    {
        id: 'poco_f8_ultra', name: 'POCO F8 Ultra', tier: 3, code: 'Global/TH',
        speed: 100, camera: 84, battery: 90, weight: 73,
        fair256: 20500, fair512: 22500, minClean: 13500,
        patterns: [wb(`(?:po[ck]o|โพโค|โพโค่)?\\s*f\\s*8\\s*u(?:ltra|ltar|lta)`)],
        fuzzyBrand: ['poco'], adjacentModelRe: /^f\s*8\s*u(?:ltra|ltar|lta)?(?![a-z0-9])/i,
    },
    {
        id: 'poco_f8_pro', name: 'POCO F8 Pro', tier: 2, code: 'Global/TH',
        speed: 94, camera: 78, battery: 90, weight: 78,
        fair256: 15500, fair512: 17500, minClean: 10500,
        patterns: [wb(`(?:po[ck]o|โพโค|โพโค่)?\\s*f\\s*8\\s*p(?:ro|or)`)],
        fuzzyBrand: ['poco'], adjacentModelRe: /^f\s*8\s*p(?:ro|or)(?![a-z0-9])/i,
    },
    {
        id: 'realme_gt8_pro', name: 'Realme GT 8 Pro', tier: 2, code: 'Global/TH (not RMX5210)',
        speed: 100, camera: 85, battery: 97, weight: 72,
        fair256: 21500, fair512: 23500, minClean: 14500,
        patterns: [wb(`(?:real\\s*me|เรียลมี)?\\s*gt\\s*8\\s*p(?:ro|or)`)],
        fuzzyBrand: ['realme'], adjacentModelRe: /^gt\s*8\s*p(?:ro|or)(?![a-z0-9])/i,
    },
    {
        id: 'iqoo_15', name: 'iQOO 15', tier: 1, code: 'Global/TH',
        speed: 100, camera: 82, battery: 94, weight: 74,
        fair256: 21000, fair512: 23500, minClean: 14500,
        patterns: [wb(`(?:iqoo|ไอคู)\\s*15(?!\\s*(?:r|s|pro|\\d))`)],
        fuzzyBrand: ['iqoo'], adjacentModelRe: /^15(?!\s*(?:r|s|pro|\d))(?![a-z0-9])/i,
    },
    {
        id: 'honor_magic_8_pro', name: 'Honor Magic 8 Pro', tier: 2, code: 'Global/TH',
        speed: 100, camera: 94, battery: 94, weight: 66,
        fair256: 22000, fair512: 24500, minClean: 14500,
        patterns: [wb(`(?:hor?n[eo]r|ฮอนเนอร์|ออเนอร์)?\\s*magi[ck]\\s*8\\s*p(?:ro|or)`)],
        fuzzyBrand: ['honor'], adjacentModelRe: /^magi[ck]\s*8\s*p(?:ro|or)(?![a-z0-9])/i,
    },

    // --- 2024–2025 Best-Value Flagships ---
    {
        id: 'xiaomi_15_ultra', name: 'Xiaomi 15 Ultra', tier: 3, code: '25010PN30G (Global/TH)',
        speed: 100, camera: 100, battery: 84, weight: 64,
        fair256: 21500, fair512: 23500, minClean: 13500,
        patterns: [
            wb(`(?:(?<!red\\s*)xi?a?o?mi|xiomi|xaomi|xaiomi|(?<!red)mi|เสี่ยวหมี่)\\s*15\\s*u(?:ltra|ltar|lta)?`),
            wb(`(?<!core\\s*)(?<!yoga\\s*)(?<!zenbook\\s*)15\\s*u(?:ltra|ltar|lta)(?!\\s*[579]\\b)`),
        ],
        fuzzyBrand: ['xiaomi', 'mi'], adjacentModelRe: /^15\s*u(?:ltra|ltar|lta)?(?![a-z0-9])/i,
    },
    {
        id: 'oppo_find_x9_pro', name: 'OPPO Find X9 Pro', tier: 2, code: 'Global/TH',
        speed: 98, camera: 96, battery: 98, weight: 70,
        fair256: 23000, fair512: 25500, minClean: 14500,
        patterns: [wb(`(?:opp?o|ออปโป้)?\\s*fin[dg]\\s*x\\s*9\\s*p(?:ro|or)`)],
        fuzzyBrand: ['oppo'], adjacentModelRe: /^(?:fin[dg]\s*)?x\s*9\s*p(?:ro|or)(?![a-z0-9])/i,
    },
    {
        id: 'oppo_find_x9', name: 'OPPO Find X9', tier: 1, code: 'Global/TH (not X9s)',
        speed: 97, camera: 89, battery: 100, weight: 84,
        fair256: 18500, fair512: 20500, minClean: 12000,
        patterns: [wb(`(?:opp?o|ออปโป้)?\\s*fin[dg]\\s*x\\s*9(?!\\s*(?:p(?:ro|or)?|s\\b|u(?:ltra)?))`)],
        fuzzyBrand: ['oppo'], adjacentModelRe: /^fin[dg]\s*x\s*9(?!\s*(?:p(?:ro|or)?|s\b|u(?:ltra)?))(?![a-z0-9])/i,
    },
    {
        id: 'vivo_x200_ultra', name: 'Vivo X200 Ultra', tier: 3, code: 'V2454A (CN Camera King)',
        speed: 100, camera: 100, battery: 96, weight: 62,
        fair256: 25000, fair512: 27500, minClean: 15500,
        patterns: [wb(`(?:viv?o|วีโว่)?\\s*x\\s*200\\s*u(?:ltra|ltar|lta)`)],
        fuzzyBrand: ['vivo'], adjacentModelRe: /^x\s*200\s*u(?:ltra|ltar|lta)?(?![a-z0-9])/i,
    },
    {
        id: 'vivo_x200_pro', name: 'Vivo X200 Pro', tier: 2, code: 'V2413 (TH) / V2405A (CN)',
        speed: 92, camera: 97, battery: 93, weight: 67,
        fair256: 19500, fair512: 21500, minClean: 13000,
        patterns: [wb(`(?:viv?o|วีโว่)?\\s*x\\s*200\\s*p(?:ro|or)(?!\\s*mini)`)],
        fuzzyBrand: ['vivo'], adjacentModelRe: /^x\s*200\s*p(?:ro|or)(?!\s*mini)(?![a-z0-9])/i,
    },
    {
        id: 'oppo_find_x8_ultra', name: 'OPPO Find X8 Ultra', tier: 3, code: 'PKJ110 (CN Camera King)',
        speed: 100, camera: 100, battery: 96, weight: 65,
        fair256: 24500, fair512: 27000, minClean: 15000,
        patterns: [wb(`(?:opp?o|ออปโป้)?\\s*fin[dg]\\s*x\\s*8\\s*u(?:ltra|ltar|lta)`)],
        fuzzyBrand: ['oppo'], adjacentModelRe: /^(?:fin[dg]\s*)?x\s*8\s*u(?:ltra|ltar|lta)?(?![a-z0-9])/i,
    },
    {
        id: 'oppo_find_x8_pro', name: 'OPPO Find X8 Pro', tier: 2, code: 'CPH2659 (TH) / PKB110 (CN)',
        speed: 92, camera: 93, battery: 91, weight: 74,
        fair256: 17500, fair512: 19000, minClean: 10500,
        patterns: [wb(`(?:opp?o|ออปโป้)?\\s*fin[dg]\\s*x\\s*8\\s*p(?:ro|or)`)],
        fuzzyBrand: ['oppo'], adjacentModelRe: /^(?:fin[dg]\s*)?x\s*8\s*p(?:ro|or)(?![a-z0-9])/i,
    },
    {
        id: 'honor_magic_7_pro', name: 'Honor Magic 7 Pro', tier: 2, code: 'PTP-N49 (Global/TH)',
        speed: 99, camera: 92, battery: 90, weight: 66,
        fair256: 19500, fair512: 21500, minClean: 13000,
        patterns: [wb(`(?:hor?n[eo]r|ฮอนเนอร์|ออเนอร์)?\\s*magi[ck]\\s*7\\s*p(?:ro|or)`)],
        fuzzyBrand: ['honor'], adjacentModelRe: /^magi[ck]\s*7\s*p(?:ro|or)(?![a-z0-9])/i,
    },
    {
        id: 'samsung_s25_ultra', name: 'Samsung Galaxy S25 Ultra', tier: 3, code: 'SM-S938B (Thai)',
        speed: 99, camera: 91, battery: 76, weight: 72,
        fair256: 23500, fair512: 26000, minClean: 15500,
        patterns: [
            wb(`(?:s[au]ms[au]ng|samsug|ss|galaxy|ซัมซุง)?\\s*s\\s*25\\s*u(?:ltra|ltar|lta)?`),
            wb(`(?:s[au]ms[au]ng|galaxy|ซัมซุง)\\s*a\\s*25\\s*u(?:ltra|ltar|lta)`),
            wb(`(?:s[au]ms[au]ng|ss|galaxy|ซัมซุง)?\\s*s\\s*25\\s*(?:อัลตร้า|อุลตร้า|อัลตรา)`),
        ],
        fuzzyBrand: ['samsung', 'galaxy'], adjacentModelRe: /^(?:galaxy\s+)?[sa]\s*25\s*(?:u(?:ltra|ltar|lta)?|อัลตร้า|อุลตร้า)(?![a-z0-9])/i,
    },
    {
        id: 'oneplus_13', name: 'OnePlus 13', tier: 1, code: 'CPH2653/CPH2655 (Global)',
        speed: 99, camera: 86, battery: 93, weight: 76,
        fair256: 18000, fair512: 20000, minClean: 12000,
        patterns: [wb(`(?:one\\s*plus|1\\+|วันพลัส)\\s*13(?!\\s*(?:r|s|t|pro|\\d))`)],
        fuzzyBrand: ['oneplus'], adjacentModelRe: /^13(?!\s*(?:r|s|t|pro|\d))(?![a-z0-9])/i,
    },
    {
        id: 'iqoo_13', name: 'iQOO 13', tier: 1, code: 'I2401 (Thai Official)',
        speed: 99, camera: 80, battery: 94, weight: 74,
        fair256: 16500, fair512: 18500, minClean: 11000,
        patterns: [wb(`(?:iqoo|ไอคู)\\s*13(?!\\s*(?:r|s|pro|\\d))`)],
        fuzzyBrand: ['iqoo'], adjacentModelRe: /^13(?!\s*(?:r|s|pro|\d))(?![a-z0-9])/i,
    },
    {
        id: 'xiaomi_15', name: 'Xiaomi 15', tier: 1, code: '24129PN74G (Global/TH)',
        speed: 98, camera: 85, battery: 80, weight: 95,
        fair256: 16500, fair512: 18500, minClean: 11500,
        patterns: [wb(`(?:(?<!red\\s*)xi?a?o?mi|xiomi|xaomi|xaiomi|(?<!red)mi|เสี่ยวหมี่)\\s*15(?!\\s*(?:t|u(?:ltra|ltar|lta)?|p(?:ro|or)|s|c|lite|\\d))`)],
        fuzzyBrand: ['xiaomi', 'mi'], adjacentModelRe: /^15(?!\s*(?:t|u(?:ltra)?|p(?:ro)?|s|c|lite|\d))(?![a-z0-9])/i,
    },
    {
        id: 'xiaomi_15t_pro', name: 'Xiaomi 15T Pro', tier: 2, code: 'Global/TH',
        speed: 94, camera: 85, battery: 85, weight: 78,
        fair256: 14500, fair512: 16000, minClean: 9500,
        patterns: [wb(`(?:(?<!red\\s*)xi?a?o?mi|xiomi|xaomi|(?<!red)mi|เสี่ยวหมี่)?\\s*15\\s*t\\s*p(?:ro|or)`)],
        fuzzyBrand: ['xiaomi', 'mi'], adjacentModelRe: /^15\s*t\s*p(?:ro|or)(?![a-z0-9])/i,
    },
    {
        id: 'oppo_find_x8', name: 'OPPO Find X8', tier: 1, code: 'CPH2651 (Thai Global)',
        speed: 91, camera: 84, battery: 86, weight: 92,
        fair256: 14500, fair512: 16000, minClean: 9500,
        patterns: [wb(`(?:opp?o|ออปโป้)?\\s*fin[dg]\\s*x\\s*8(?!\\s*(?:p(?:ro|or)?|u(?:ltra)?|s\\b))`)],
        fuzzyBrand: ['oppo'], adjacentModelRe: /^fin[dg]\s*x\s*8(?!\s*(?:p(?:ro|or)?|u(?:ltra)?|s\b))(?![a-z0-9])/i,
    },
    {
        id: 'vivo_x200', name: 'Vivo X200', tier: 1, code: 'V2415 / THL (Thai)',
        speed: 91, camera: 83, battery: 88, weight: 88,
        fair256: 14800, fair512: 16500, minClean: 9800,
        patterns: [wb(`(?:viv?o|วีโว่)?\\s*x\\s*200(?!\\s*(?:p(?:ro|or)|fe|mini|u(?:ltra)?|s\\b))`)],
        fuzzyBrand: ['vivo'], adjacentModelRe: /^x\s*200(?!\s*(?:p(?:ro|or)|fe|mini|u(?:ltra)?|s\b))(?![a-z0-9])/i,
    },
    {
        id: 'xiaomi_14_ultra', name: 'Xiaomi 14 Ultra', tier: 3, code: '24030PN60G (Global/TH)',
        speed: 86, camera: 94, battery: 78, weight: 66,
        fair256: 16500, fair512: 18000, minClean: 11500,
        patterns: [
            wb(`(?:(?<!red\\s*)xi?a?o?mi|xiomi|xaomi|xaiomi|(?<!red)mi|เสี่ยวหมี่)\\s*14\\s*u(?:ltra|ltar|lta)?`),
            wb(`(?<!core\\s*)(?<!yoga\\s*)(?<!zenbook\\s*)14\\s*u(?:ltra|ltar|lta)(?!\\s*[579]\\b)`),
        ],
        fuzzyBrand: ['xiaomi', 'mi'], adjacentModelRe: /^14\s*u(?:ltra|ltar|lta)?(?![a-z0-9])/i,
    },
    {
        id: 'samsung_s24_ultra', name: 'Samsung Galaxy S24 Ultra', tier: 3, code: 'SM-S928B (Thai)',
        speed: 85, camera: 88, battery: 74, weight: 58,
        fair256: 17500, fair512: 19500, minClean: 12000,
        patterns: [
            wb(`(?:s[au]ms[au]ng|samsug|ss|galaxy|ซัมซุง)?\\s*s\\s*24\\s*u(?:ltra|ltar|lta)?`),
            wb(`(?:s[au]ms[au]ng|galaxy|ซัมซุง)\\s*a\\s*24\\s*u(?:ltra|ltar|lta)`),
            wb(`(?:s[au]ms[au]ng|ss|galaxy|ซัมซุง)?\\s*s\\s*24\\s*(?:อัลตร้า|อุลตร้า|อัลตรา)`),
        ],
        fuzzyBrand: ['samsung', 'galaxy'], adjacentModelRe: /^(?:galaxy\s+)?[sa]\s*24\s*(?:u(?:ltra|ltar|lta)?|อัลตร้า|อุลตร้า)(?![a-z0-9])/i,
    },
    {
        id: 'vivo_x100_pro', name: 'Vivo X100 Pro', tier: 2, code: 'V2324 (Thai Global)',
        speed: 82, camera: 90, battery: 83, weight: 65,
        fair256: 14000, fair512: 15500, minClean: 10000,
        patterns: [wb(`(?:viv?o|วีโว่)?\\s*x\\s*100\\s*p(?:ro|or)`)],
        fuzzyBrand: ['vivo'], adjacentModelRe: /^x\s*100\s*p(?:ro|or)(?![a-z0-9])/i,
    },
    {
        id: 'poco_f7_ultra', name: 'POCO F7 Ultra', tier: 3, code: 'Global/TH',
        speed: 98, camera: 75, battery: 82, weight: 76,
        fair256: 15500, fair512: 17000, minClean: 10500,
        patterns: [wb(`(?:po[ck]o|โพโค|โพโค่)?\\s*f\\s*7\\s*u(?:ltra|ltar|lta)`)],
        fuzzyBrand: ['poco'], adjacentModelRe: /^f\s*7\s*u(?:ltra|ltar|lta)?(?![a-z0-9])/i,
    },
    {
        id: 'realme_gt7_pro', name: 'Realme GT 7 Pro', tier: 2, code: 'RMX5011 (Global/TH)',
        speed: 98, camera: 76, battery: 94, weight: 68,
        fair256: 16500, fair512: 18000, minClean: 11000,
        patterns: [wb(`(?:real\\s*me|เรียลมี)?\\s*gt\\s*7\\s*p(?:ro|or)`)],
        fuzzyBrand: ['realme'], adjacentModelRe: /^gt\s*7\s*p(?:ro|or)(?![a-z0-9])/i,
    },
    {
        id: 'poco_f7_pro', name: 'POCO F7 Pro', tier: 2, code: 'Global/TH',
        speed: 86, camera: 72, battery: 88, weight: 79,
        fair256: 12500, fair512: 14000, minClean: 8500,
        patterns: [wb(`(?:po[ck]o|โพโค|โพโค่)?\\s*f\\s*7\\s*p(?:ro|or)`)],
        fuzzyBrand: ['poco'], adjacentModelRe: /^f\s*7\s*p(?:ro|or)(?![a-z0-9])/i,
    },
];

const MODELS = RAW_MODELS.map((m) => ({
    ...m,
    fairPrice: m.fair256,
    specScore: computePhoneSpecScore(m),
}));

const EXCLUDE_CONTEXT_RE = /\b(?:notebook|laptop|macbook|core\s*ultra|intel\s*ultra|zenbook|vivobook|thinkpad|ideapad|apple\s*watch|galaxy\s*watch)\b|โน๊ตบุ๊ค|โน้ตบุ๊ก/i;

const REJECTED_VARIANT_RE = wb(
    `x\\s*[23]00\\s*(?:fe|mini|pro\\s*mini)|find\\s*x\\s*7\\s*ultra|find\\s*x\\s*9\\s*s|` +
    `(?:one\\s*plus|1\\+|วันพลัส)\\s*1[35]\\s*[rt]|(?:xiaomi|mi|เสี่ยวหมี่)\\s*1[57]\\s*t(?!\\s*p(?:ro|or))|` +
    `(?:xiaomi|mi|เสี่ยวหมี่)\\s*1[457]\\s*pro|iqoo\\s*1[35]\\s*[rs]`
);

const ACCESSORY_ONLY_TITLE_RE = /^(?:ขาย|ปล่อย|ส่งต่อ|โล๊ะ)?\s*(?:เฉพาะ\s*)?(?:เคส|ฟิล์ม(?:กระจก|กันรอย)?|หัวชาร์จ|สายชาร์จ|ชุดชาร์จ|กล่องเปล่า|เฉพาะกล่อง|อะไหล่(?:จอ|แท้|บอร์ด)?|ชุดจอ|จอแท้ศูนย์|ฝาหลัง|แบตสำรอง|power\s*bank|ชุดแต่งกล้อง|photography\s*kit)(?![a-z0-9])/i;

const CHINA_ROM_RE = wb(
    `เครื่องจีน|เครื่องนอก|โมเดลจีน|รอมจีน|(?:รอม|rom)\\s*cn|cn\\s*rom|china\\s*(?:rom|ver)|เวอร์ชั่?นจีน|` +
    `แฟลชรอม(?:โกลบอล|global)|ลงรอม(?:โกลบอล|global)|รอมโม|` +
    `plj110|pkb110|pkj110|pkc110|plk110|pkg110|pjz110|phz110|pjt110|v2415a|v2405a|v2454a|v2502a|v2324a|` +
    `rmx5210|rmx5010|24030pn60c|24129pn74c|25010pn30c|2512bpndac|ptp-an10|sm-s9280|sm-s9380|sm-s9480`
);

const BACK_CRACK_RE = /ฝาหลัง.{0,18}(?:แตก|ร้าว|อ้า|เผยอ|เปลี่ยน)|(?:แตก|ร้าว).{0,10}ฝาหลัง/gi;

// Note: Cracked back glass, frame scratches/scuffs, and China ROM are NOT dealbreakers.
const REJECTION_RULES = [
    {
        reason: 'Carrier/Finance/MDM Lock',
        re: /(?:ติดล็อค|ติดล็อก|ติดล๊อค|ติดโปร|ติดสัญญา|ติดรายเดือน|เครื่องล็อค|เครื่องล็อก|ล็อคซิม|ปลดล็อค|เครื่องปลด|บายพาส|\bbypass\b|ห้ามรีเซ็ต|รีเซ็ตไม่ได้|ติดไอคลาวด์|ติดรหัส|\bpayjoy\b|knox\s*guard|(?:samsung|oppo|vivo|sg)\s*finance)/gi,
    },
    {
        reason: 'Cracked/Damaged Screen',
        re: /(?:จอแตก|จอร้าว|หน้าจอแตก|หน้าจอร้าว|กระจกจอแตก|กระจกจอร้าว|หมึกแตก|ทัชไม่ได้|ทัชรวน|ทัชเพี้ยน|จอกระพริบ|จอกะพริบ|จอมืด)/gi,
    },
    {
        reason: 'Screen Replaced/Claimed',
        re: /(?:เปลี่ยนจอ|เคลมจอ|จอเทียบ|จอเทียม)/gi,
    },
    {
        reason: 'Screen Burn-in',
        re: /(?:จอเบิร์น|เบิร์น|เบิรน์|จอช้ำ|จอด่าง)/gi,
    },
    {
        reason: 'Dead Pixel / Green-Pink Line',
        re: /(?:จุดดำ|เดดพิกเซล|dead\s*pixel|จอเส้น|จอเป็นเส้น|เส้นเขียว|เส้นชมพู|เส้นขาว)/gi,
    },
    {
        reason: 'Camera Scratch / Defect',
        re: /(?:(?:เลนส์|กระจก)\s*กล้อง.{0,16}(?:เป็นรอย|มีรอย|รอยขีด|รอยขนแมว|ขีดข่วน|ร้าว|แตก|บิ่น)|(?:เป็นรอย|มีรอย|รอยขีด|ร้าว|แตก).{0,12}(?:เลนส์|กระจก)\s*กล้อง|กล้อง.{0,14}(?:เป็นรอย|มีรอยขีด|เลนส์แตก|เลนส์ร้าว|เบลอ|แตก|ร้าว|มัว|เสีย|สั่น|โฟกัสไม่ได้|มีฝุ่น|ฝุ่นเข้า|ขึ้นรา))/gi,
    },
    {
        reason: 'Biometric Defect',
        re: /(?:(?:สแกน|แกสน)(?:หน้า|นิ้ว)(?:ไม่ได้|เสีย|พัง))/gi,
    },
    {
        reason: 'Water / Board Repair Damage',
        re: /(?:ตกน้ำ|โดนน้ำ|น้ำเข้า|ซ่อมบอร์ด|เคยซ่อมหนัก|ไม่อ่านซิม|ซิมไม่อ่าน|สัญญาณหาย)/gi,
    },
    {
        reason: 'Missing/Broken S-Pen',
        re: /(?:ไม่มีปากกา|ปากกาหาย|ปากกาเสีย|ปากกาเชื่อมไม่ได้)/gi,
    },
];

const THAI_OFFICIAL_RE = /(?:ศูนย์ไทย|เครื่องศูนย์|เครื่องไทย|โมเดลไทย|รอมไทย|\bthl\b|cph2659|cph2651|cph2747|sm-s928b|sm-s938b|sm-s948b|v2413|25010pn30g|24129pn74g|24030pn60g|2512bpndag|ptp-n49|rmx5011|i2401|🇹🇭)/i;
const WARRANTY_RE = /(?:ประกันศูนย์.{0,22}(?:202[789]|257[012]|ยาว|เหลือ|\d+\s*เดือน)|ประกัน.{0,16}(?:202[789]|257[012])|ประกันจอ.{0,16}(?:202[789]|257[012]|\/27|\/28|\/70|\/71)|ประกัน(?:เหลือ|ถึง)?\s*\d{1,2}\/\d{1,2}\/(?:27|28|70|71|2027|2028|2570|2571))/i;
const BNIB_RE = /(?:มือ\s*1\s*(?:ยังไม่แกะ|ไม่แกะซีล|ในซีล)|ของใหม่ยังไม่แกะซีล|เครื่องใหม่ยังไม่แกะซีล|\bbnib\b|ใหม่ในซีล)/i;
const MINT_COND_RE = /(?:สภาพนางฟ้า|สภาพ\s*9[89]\s*%|สวยกริบ|สวยกริ๊บ|ไร้รอย(?:ขีดข่วน)?|เหมือนมือ\s*1)/i;
const SCREEN_SCRATCH_RE = /(?:(?:หน้าจอ|กระจกจอ)มีรอย(?:ขนแมว|ขีด)|รอยขนแมว(?:ที่|บน)?(?:หน้า)?จอ)/i;
const FULL_BOX_RE = /(?:ครบ(?:ยก)?กล่อง|อุปกรณ์(?:แท้)?ครบ(?:กล่อง)?|พร้อมกล่อง)/i;
const CHARGER_RE = /(?:ชุดชาร์จ|หัวชาร์จ|ที่ชาร์จ|อะแดปเตอร์|(?:65|67|80|90|100|120)\s*w)/i;

function detectStorageGb(text) {
    if (!text) return null;
    if (/(?<![a-z0-9])(?:1\s*tb|1024\s*gb?|1\s*เท)(?![a-z0-9])/i.test(text)) return 1024;
    if (/(?:\/|\+|rom\s*|ความจุ\s*|รอม\s*|ram\s*1[26]\s*(?:gb)?\s*[-/+ ]\s*)5(?:12|28|15)\s*(?:g|gb|กิก|จิ๊ก)?(?![a-z0-9])|(?<![a-z0-9])512\s*(?:gb?|กิก|จิ๊ก)(?![a-z0-9])/i.test(text)) return 512;
    if (/(?:\/|\+|rom\s*|ความจุ\s*|รอม\s*|ram\s*(?:8|12|16)\s*(?:gb)?\s*[-/+ ]\s*)256\s*(?:g|gb|กิก|จิ๊ก)?(?![a-z0-9])|(?<![a-z0-9])256\s*(?:gb?|กิก|จิ๊ก)(?![a-z0-9])/i.test(text)) return 256;
    if (/(?:\/|\+|rom\s*|ความจุ\s*|รอม\s*)128\s*(?:g|gb|กิก|จิ๊ก)?(?![a-z0-9])|(?<![a-z0-9])128\s*(?:gb?|กิก|จิ๊ก)(?![a-z0-9])/i.test(text)) return 128;
    return null;
}

function detectBatteryHealth(text) {
    if (!text) return null;
    const m = text.match(/(?:สุขภาพแบต(?:เตอรี่)?|เปอร์เซ็น(?:ต์)?แบต|เบต้าแบต|แบตเตอรี่|แบต|battery(?:\s*health)?)\s*[:：]?\s*(?:เหลือ\s*|ปกติ\s*)?(\d{2,3})\s*%/i);
    if (!m) return null;
    const val = parseInt(m[1], 10);
    return val >= 70 && val <= 100 ? val : null;
}

function isImportItem(text, model = null) {
    if (model && (model.id === 'vivo_x200_ultra' || model.id === 'oppo_find_x8_ultra')) return true;
    if (!text) return false;
    const m = CHINA_ROM_RE.exec(text);
    if (!m) return false;
    return !isNegatedAt(text, m.index);
}

function getFloorAdjustment(text) {
    return hasUnnegatedPattern(text, BACK_CRACK_RE) ? -1500 : 0;
}

function isRejectedVariantCollision(primary, cleanText) {
    if (!primary || !cleanText) return false;
    return (
        (primary.id === 'vivo_x200' && /x\s*200\s*(?:fe|mini)/i.test(cleanText)) ||
        (primary.id === 'vivo_x300' && /x\s*300\s*(?:fe|mini)/i.test(cleanText)) ||
        (primary.id === 'oppo_find_x9' && /find\s*x\s*9\s*s/i.test(cleanText)) ||
        (primary.id === 'oneplus_13' && /13\s*[rt]/i.test(cleanText)) ||
        (primary.id === 'oneplus_15' && /15\s*[rt]/i.test(cleanText)) ||
        (primary.id === 'iqoo_13' && /13\s*[rs]/i.test(cleanText)) ||
        (primary.id === 'iqoo_15' && /15\s*[rs]/i.test(cleanText))
    );
}

function analyzeSignals(ctx = {}) {
    const text = ctx.text || ctx.combinedAll || '';
    const model = ctx.model;
    const isChinaRom = Boolean(ctx.isImport ?? ctx.isChinaRom ?? isImportItem(text, model));
    const hasBackCrack = hasUnnegatedPattern(text, BACK_CRACK_RE);

    const storageGb = detectStorageGb(text);
    const batteryHealth = detectBatteryHealth(text);
    const isThaiOfficial = !isChinaRom && THAI_OFFICIAL_RE.test(text);
    const hasWarranty = WARRANTY_RE.test(text);
    const isBnib = BNIB_RE.test(text);
    const isMint = !isBnib && !hasBackCrack && MINT_COND_RE.test(text);
    const hasScreenScratch = SCREEN_SCRATCH_RE.test(text);
    const hasFullBox = FULL_BOX_RE.test(text);
    const hasCharger = CHARGER_RE.test(text);

    const baseFairPrice = !model ? 0 : (
        storageGb === 1024 ? model.fair512 + 2500 :
        storageGb === 512 ? model.fair512 :
        storageGb === 128 ? Math.max(model.minClean + 1000, model.fair256 - 2000) :
        model.fair256
    );
    const fairPrice = model
        ? Math.max(7500, Math.round(baseFairPrice * (isChinaRom ? 0.85 : 1) - (hasBackCrack ? 1200 : 0)))
        : 0;

    let scoreDelta = 0;
    const tags = [];

    if (storageGb) tags.push(storageGb === 1024 ? '1TB' : `${storageGb}GB`);

    if (isBnib) { scoreDelta += 7; tags.push('🆕 Sealed'); }
    else if (isMint) { scoreDelta += 3; tags.push('✨ Mint'); }

    // Frame scratches/scuffs receive 0 penalty; back crack only minor offset since fairPrice already deducts replacement cost
    if (hasBackCrack) { scoreDelta -= 2; tags.push('🩹 Back Crack'); }
    if (hasScreenScratch) { scoreDelta -= 2; tags.push('〰️ Screen Scratch'); }

    if (isChinaRom) {
        scoreDelta -= 3;
        tags.push('🇨🇳 CN ROM');
    } else if (isThaiOfficial) {
        scoreDelta += 4;
        tags.push('🇹🇭 TH');
    }

    if (hasWarranty) { scoreDelta += 5; tags.push('🛡️ Warranty'); }
    if (hasFullBox) scoreDelta += 2;
    if (hasCharger) scoreDelta += 1.5;
    if (storageGb >= 512) scoreDelta += 2.5;
    else if (storageGb === 128) scoreDelta -= 2.5;

    if (batteryHealth !== null) {
        if (batteryHealth >= 95) scoreDelta += 2.5;
        else if (batteryHealth <= 87) scoreDelta -= 3.5;
        tags.push(`🔋${batteryHealth}%`);
    }

    const hwScore = model ? computePhoneSpecScore(model) : 0;

    return {
        fairPrice,
        hwScore,
        scoreDelta,
        tags,
        storageGb,
        batteryHealth,
        hasBackCrack,
        isChinaRom,
        isThaiOfficial,
        hasWarranty,
        isBnib,
        isMint,
        hasScreenScratch,
        hasFullBox,
        hasCharger,
    };
}

function buildInquiryMessage(entry, state = {}) {
    const ev = entry && entry.ev ? entry.ev : entry;
    const signals = ev.signals || {};
    const storageGb = ev.storageGb ?? signals.storageGb;
    const storageStr = storageGb ? ` (${storageGb === 1024 ? '1TB' : storageGb + 'GB'})` : '';
    const priceStr = ev.priceValue ? ` ราคา ${Math.round(ev.priceValue).toLocaleString()} บาท` : '';
    const label = `${ev.model.name}${storageStr}`;
    const codeHint = ev.model.code ? ` (${ev.model.code})` : '';
    const isCn = Boolean(ev.isChinaRom ?? ev.isImport ?? signals.isChinaRom);

    const romQuestion = isCn
        ? `1. เครื่องรอมจีน ลง Google Play / แอปธนาคารแจ้งเตือนปกติ ไม่ติดล็อคแอคเคาท์ รีเซ็ตได้ปกติใช่ไหมครับ?\n`
        : `1. เป็นเครื่องศูนย์ไทยแท้${codeHint} ไม่ติดล็อค ไม่ติดสัญญา/ไฟแนนซ์ รีเซ็ตและอัปเดตได้ปกติใช่ไหมครับ?\n`;
    const condQuestion = `2. หน้าจอแท้เดิมไม่แตก/ไม่เบิร์น/ไม่มีเส้น และเลนส์กล้องใสไม่มีรอยขีดข่วนใช่ไหมครับ? สุขภาพแบตประมาณกี่ % ครับ?\n`;

    if (ev.isReachable) {
        return (
            `สวัสดีครับ สนใจ ${label}${priceStr} ครับ เครื่องยังอยู่ไหมครับ?\n` +
            romQuestion +
            condQuestion +
            `3. ผมสามารถเข้าไปดูเครื่องและรับเองได้ นัดรับได้ที่ไหนครับ? ขอบคุณครับ`
        );
    }

    const homeCity = state && typeof state.homeCity === 'string' && state.homeCity.trim()
        ? state.homeCity.trim()
        : 'ต่างจังหวัด';

    return (
        `สวัสดีครับ สนใจ ${label}${priceStr} ครับ เครื่องยังอยู่ไหมครับ?\n` +
        romQuestion +
        condQuestion +
        `3. ผมอยู่${homeCity} ทางร้านมีส่งแบบเก็บเงินปลายทาง (COD) หรือสั่งผ่าน Shopee ไหมครับ?\n` +
        `ถ้าส่งได้ ก่อนส่งขอวิดีโอคอลดูเครื่องจริง หน้าเกี่ยวกับโทรศัพท์ (เลขรุ่น/IMEI) เลนส์กล้อง และเทสหน้าจอสีขาวสักครู่ได้ไหมครับ พร้อมจบครับ ขอบคุณครับ`
    );
}

export const smartphonesProfile = {
    id: 'smartphones',
    name: 'Smartphones (Flagships)',
    shortName: 'phone',
    defaultBudget: { minPrice: 9500, maxPrice: 24000 },
    minPlausiblePrice: 2500,
    importLabel: 'China ROM',
    importTag: '🇨🇳 CN ROM',
    importFloorFactor: 0.82,
    models: MODELS,
    excludeContextRe: EXCLUDE_CONTEXT_RE,
    rejectedVariantRe: REJECTED_VARIANT_RE,
    accessoryOnlyTitleRe: ACCESSORY_ONLY_TITLE_RE,
    rejectionRules: REJECTION_RULES,
    isImportItem,
    getFloorAdjustment,
    isRejectedVariantCollision,
    detectStorageGb,
    detectBatteryHealth,
    analyzeSignals,
    buildInquiryMessage,
};

export default smartphonesProfile;
