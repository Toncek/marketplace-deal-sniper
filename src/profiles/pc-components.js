import { wb, hasUnnegatedPattern } from '../core/text.js';

const MODELS = [
    // --- NVIDIA RTX 50-Series GPUs ---
    {
        id: 'rtx_5090', name: 'RTX 5090', kind: 'gpu', tier: 3, specScore: 100,
        fairPrice: 78000, minClean: 58000,
        patterns: [wb(`(?:geforce\\s*)?rtx\\s*5090|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?5090(?!\\s*(?:บาท|บ\\.|฿))`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^5090(?![a-z0-9])/i,
    },
    {
        id: 'rtx_5080', name: 'RTX 5080', kind: 'gpu', tier: 3, specScore: 94,
        fairPrice: 40000, minClean: 29000,
        patterns: [wb(`(?:geforce\\s*)?rtx\\s*5080|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?5080(?!\\s*(?:บาท|บ\\.|฿))`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^5080(?![a-z0-9])/i,
    },
    {
        id: 'rtx_5070_ti', name: 'RTX 5070 Ti', kind: 'gpu', tier: 2, specScore: 88,
        fairPrice: 29500, minClean: 21000,
        patterns: [wb(`(?:(?:geforce\\s*)?rtx\\s*)?5070\\s*ti`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^5070\s*ti(?![a-z0-9])/i,
    },
    {
        id: 'rtx_5070', name: 'RTX 5070', kind: 'gpu', tier: 1, specScore: 82,
        fairPrice: 21500, minClean: 15000,
        patterns: [wb(`(?:geforce\\s*)?rtx\\s*5070(?!\\s*(?:ti|super))|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?5070(?!\\s*(?:ti|super|บาท|บ\\.|฿))`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^5070(?!\s*(?:ti|super))(?![a-z0-9])/i,
    },
    {
        id: 'rtx_5060_ti', name: 'RTX 5060 Ti', kind: 'gpu', tier: 2, specScore: 76,
        fairPrice: 17500, minClean: 12000,
        patterns: [wb(`(?:(?:geforce\\s*)?rtx\\s*)?5060\\s*ti`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^5060\s*ti(?![a-z0-9])/i,
    },
    {
        id: 'rtx_5060', name: 'RTX 5060', kind: 'gpu', tier: 1, specScore: 70,
        fairPrice: 13500, minClean: 9000,
        patterns: [wb(`(?:geforce\\s*)?rtx\\s*5060(?!\\s*(?:ti|super))|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?5060(?!\\s*(?:ti|super|บาท|บ\\.|฿))`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^5060(?!\s*(?:ti|super))(?![a-z0-9])/i,
    },

    // --- NVIDIA RTX 40-Series GPUs ---
    {
        id: 'rtx_4090', name: 'RTX 4090', kind: 'gpu', tier: 3, specScore: 96,
        fairPrice: 52000, minClean: 36000,
        patterns: [wb(`(?:geforce\\s*)?rtx\\s*4090|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?4090(?!\\s*(?:บาท|บ\\.|฿))`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^4090(?![a-z0-9])/i,
    },
    {
        id: 'rtx_4080_super', name: 'RTX 4080 Super', kind: 'gpu', tier: 2, specScore: 89,
        fairPrice: 32000, minClean: 22500,
        patterns: [wb(`(?:(?:geforce\\s*)?rtx\\s*)?4080\\s*super`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^4080\s*super(?![a-z0-9])/i,
    },
    {
        id: 'rtx_4080', name: 'RTX 4080', kind: 'gpu', tier: 1, specScore: 87,
        fairPrice: 29500, minClean: 20500,
        patterns: [wb(`(?:geforce\\s*)?rtx\\s*4080(?!\\s*super)|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?4080(?!\\s*(?:super|บาท|บ\\.|฿))`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^4080(?!\s*super)(?![a-z0-9])/i,
    },
    {
        id: 'rtx_4070_ti_super', name: 'RTX 4070 Ti Super', kind: 'gpu', tier: 3, specScore: 85,
        fairPrice: 25000, minClean: 17500,
        patterns: [wb(`(?:(?:geforce\\s*)?rtx\\s*)?4070\\s*ti\\s*super`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^4070\s*ti\s*super(?![a-z0-9])/i,
    },
    {
        id: 'rtx_4070_ti', name: 'RTX 4070 Ti', kind: 'gpu', tier: 2, specScore: 82,
        fairPrice: 21500, minClean: 14500,
        patterns: [wb(`(?:(?:geforce\\s*)?rtx\\s*)?4070\\s*ti(?!\\s*super)`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^4070\s*ti(?!\s*super)(?![a-z0-9])/i,
    },
    {
        id: 'rtx_4070_super', name: 'RTX 4070 Super', kind: 'gpu', tier: 2, specScore: 81,
        fairPrice: 19500, minClean: 13500,
        patterns: [wb(`(?:(?:geforce\\s*)?rtx\\s*)?4070\\s*super`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^4070\s*super(?![a-z0-9])/i,
    },
    {
        id: 'rtx_4070', name: 'RTX 4070', kind: 'gpu', tier: 1, specScore: 77,
        fairPrice: 16800, minClean: 11500,
        patterns: [wb(`(?:geforce\\s*)?rtx\\s*4070(?!\\s*(?:ti|super))|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?4070(?!\\s*(?:ti|super|บาท|บ\\.|฿))`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^4070(?!\s*(?:ti|super))(?![a-z0-9])/i,
    },
    {
        id: 'rtx_4060_ti', name: 'RTX 4060 Ti', kind: 'gpu', tier: 2, specScore: 71,
        fairPrice: 11800, minClean: 8000,
        patterns: [wb(`(?:(?:geforce\\s*)?rtx\\s*)?4060\\s*ti`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^4060\s*ti(?![a-z0-9])/i,
    },
    {
        id: 'rtx_4060', name: 'RTX 4060', kind: 'gpu', tier: 1, specScore: 65,
        fairPrice: 8800, minClean: 6000,
        patterns: [wb(`(?:geforce\\s*)?rtx\\s*4060(?!\\s*ti)|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?4060(?!\\s*(?:ti|บาท|บ\\.|฿))`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^4060(?!\s*ti)(?![a-z0-9])/i,
    },

    // --- NVIDIA RTX 30-Series GPUs ---
    {
        id: 'rtx_3090', name: 'RTX 3090', kind: 'gpu', tier: 3, specScore: 84,
        fairPrice: 22500, minClean: 15000,
        patterns: [wb(`(?:geforce\\s*)?rtx\\s*3090(?!\\s*ti)|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?3090(?!\\s*(?:ti|บาท|บ\\.|฿))`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^3090(?!\s*ti)(?![a-z0-9])/i,
    },
    {
        id: 'rtx_3080_ti', name: 'RTX 3080 Ti', kind: 'gpu', tier: 2, specScore: 81,
        fairPrice: 15500, minClean: 10500,
        patterns: [wb(`(?:(?:geforce\\s*)?rtx\\s*)?3080\\s*ti`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^3080\s*ti(?![a-z0-9])/i,
    },
    {
        id: 'rtx_3080', name: 'RTX 3080', kind: 'gpu', tier: 1, specScore: 78,
        fairPrice: 12500, minClean: 8200,
        patterns: [wb(`(?:geforce\\s*)?rtx\\s*3080(?!\\s*ti)|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?3080(?!\\s*(?:ti|บาท|บ\\.|฿))`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^3080(?!\s*ti)(?![a-z0-9])/i,
    },
    {
        id: 'rtx_3070_ti', name: 'RTX 3070 Ti', kind: 'gpu', tier: 2, specScore: 72,
        fairPrice: 9800, minClean: 6500,
        patterns: [wb(`(?:(?:geforce\\s*)?rtx\\s*)?3070\\s*ti`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^3070\s*ti(?![a-z0-9])/i,
    },
    {
        id: 'rtx_3070', name: 'RTX 3070', kind: 'gpu', tier: 1, specScore: 69,
        fairPrice: 8500, minClean: 5500,
        patterns: [wb(`(?:geforce\\s*)?rtx\\s*3070(?!\\s*ti)|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?3070(?!\\s*(?:ti|บาท|บ\\.|฿))`)],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^3070(?!\s*ti)(?![a-z0-9])/i,
    },
    {
        id: 'rtx_3060_12gb', name: 'RTX 3060 12GB', kind: 'gpu', tier: 2, specScore: 62,
        fairPrice: 6800, minClean: 4200,
        patterns: [
            wb(`(?:geforce\\s*)?rtx\\s*3060\\s*12\\s*gb?`),
            wb(`(?:geforce\\s*)?rtx\\s*3060(?!\\s*ti)(?!.*(?<![a-z0-9])8\\s*gb?(?![a-z0-9]))|(?:การ์ดจอ|vga|gpu)\\s*(?:rtx\\s*)?3060(?!\\s*ti)(?!.*(?<![a-z0-9])8\\s*gb?(?![a-z0-9]))(?!\\s*(?:บาท|บ\\.|฿))`),
        ],
        fuzzyBrand: ['rtx', 'geforce'], adjacentModelRe: /^3060(?!\s*ti)(?!.*(?<![a-z0-9])8\s*gb?(?![a-z0-9]))(?![a-z0-9])/i,
    },

    // --- AMD Radeon RX GPUs ---
    {
        id: 'rx_9070_xt', name: 'RX 9070 XT', kind: 'gpu', tier: 2, specScore: 87,
        fairPrice: 24500, minClean: 17500,
        patterns: [wb(`(?:(?:radeon\\s*)?rx\\s*)?9070\\s*xt`)],
        fuzzyBrand: ['rx', 'radeon'], adjacentModelRe: /^9070\s*xt(?![a-z0-9])/i,
    },
    {
        id: 'rx_9070', name: 'RX 9070', kind: 'gpu', tier: 1, specScore: 82,
        fairPrice: 20500, minClean: 14500,
        patterns: [wb(`(?:radeon\\s*)?rx\\s*9070(?!\\s*xt)`)],
        fuzzyBrand: ['rx', 'radeon'], adjacentModelRe: /^9070(?!\s*xt)(?![a-z0-9])/i,
    },
    {
        id: 'rx_7900_xtx', name: 'RX 7900 XTX', kind: 'gpu', tier: 3, specScore: 90,
        fairPrice: 27500, minClean: 19000,
        patterns: [wb(`(?:(?:radeon\\s*)?rx\\s*)?7900\\s*xtx`)],
        fuzzyBrand: ['rx', 'radeon'], adjacentModelRe: /^7900\s*xtx(?![a-z0-9])/i,
    },
    {
        id: 'rx_7900_xt', name: 'RX 7900 XT', kind: 'gpu', tier: 2, specScore: 85,
        fairPrice: 21500, minClean: 14500,
        patterns: [wb(`(?:(?:radeon\\s*)?rx\\s*)?7900\\s*xt(?!\\s*x)`)],
        fuzzyBrand: ['rx', 'radeon'], adjacentModelRe: /^7900\s*xt(?!\s*x)(?![a-z0-9])/i,
    },
    {
        id: 'rx_7900_gre', name: 'RX 7900 GRE', kind: 'gpu', tier: 1, specScore: 80,
        fairPrice: 16500, minClean: 11000,
        patterns: [wb(`(?:(?:radeon\\s*)?rx\\s*)?7900\\s*gre`)],
        fuzzyBrand: ['rx', 'radeon'], adjacentModelRe: /^7900\s*gre(?![a-z0-9])/i,
    },
    {
        id: 'rx_7800_xt', name: 'RX 7800 XT', kind: 'gpu', tier: 1, specScore: 77,
        fairPrice: 14500, minClean: 9800,
        patterns: [wb(`(?:(?:radeon\\s*)?rx\\s*)?7800\\s*xt`)],
        fuzzyBrand: ['rx', 'radeon'], adjacentModelRe: /^7800\s*xt(?![a-z0-9])/i,
    },
    {
        id: 'rx_7700_xt', name: 'RX 7700 XT', kind: 'gpu', tier: 1, specScore: 72,
        fairPrice: 11800, minClean: 8000,
        patterns: [wb(`(?:(?:radeon\\s*)?rx\\s*)?7700\\s*xt`)],
        fuzzyBrand: ['rx', 'radeon'], adjacentModelRe: /^7700\s*xt(?![a-z0-9])/i,
    },
    {
        id: 'rx_6800_xt', name: 'RX 6800 XT', kind: 'gpu', tier: 1, specScore: 75,
        fairPrice: 10800, minClean: 7200,
        patterns: [wb(`(?:(?:radeon\\s*)?rx\\s*)?6800\\s*xt`)],
        fuzzyBrand: ['rx', 'radeon'], adjacentModelRe: /^6800\s*xt(?![a-z0-9])/i,
    },
    {
        id: 'rx_6800', name: 'RX 6800', kind: 'gpu', tier: 1, specScore: 73,
        fairPrice: 9200, minClean: 6200,
        patterns: [wb(`(?:(?:radeon\\s*)?rx\\s*)?6800(?!\\s*xt)`)],
        fuzzyBrand: ['rx', 'radeon'], adjacentModelRe: /^6800(?!\s*xt)(?![a-z0-9])/i,
    },
    {
        id: 'rx_6750_xt', name: 'RX 6750 XT', kind: 'gpu', tier: 2, specScore: 70,
        fairPrice: 7800, minClean: 5200,
        patterns: [wb(`(?:(?:radeon\\s*)?rx\\s*)?6750\\s*xt`)],
        fuzzyBrand: ['rx', 'radeon'], adjacentModelRe: /^6750\s*xt(?![a-z0-9])/i,
    },
    {
        id: 'rx_6700_xt', name: 'RX 6700 XT', kind: 'gpu', tier: 1, specScore: 68,
        fairPrice: 7600, minClean: 5000,
        patterns: [wb(`(?:(?:radeon\\s*)?rx\\s*)?6700\\s*xt`)],
        fuzzyBrand: ['rx', 'radeon'], adjacentModelRe: /^6700\s*xt(?![a-z0-9])/i,
    },

    // --- Intel Arc GPUs ---
    {
        id: 'intel_arc_b580', name: 'Intel Arc B580', kind: 'gpu', tier: 1, specScore: 67,
        fairPrice: 8200, minClean: 5500,
        patterns: [wb(`(?:(?:intel\\s*)?arc\\s*)?b\\s*580`)],
        fuzzyBrand: ['intel', 'arc'], adjacentModelRe: /^(?:arc\s*)?b\s*580(?![a-z0-9])/i,
    },

    // --- AMD Ryzen CPUs ---
    {
        id: 'ryzen_9_9950x3d', name: 'Ryzen 9 9950X3D', kind: 'cpu', tier: 3, specScore: 99,
        fairPrice: 22000, minClean: 15500,
        patterns: [wb(`(?:(?:amd\\s*)?ryzen\\s*(?:9\\s*)?|r9\\s*)?9950\\s*x3d`)],
        fuzzyBrand: ['ryzen'], adjacentModelRe: /^(?:9\s*)?9950\s*x3d(?![a-z0-9])/i,
    },
    {
        id: 'ryzen_7_9800x3d', name: 'Ryzen 7 9800X3D', kind: 'cpu', tier: 2, specScore: 97,
        fairPrice: 16000, minClean: 11000,
        patterns: [wb(`(?:(?:amd\\s*)?ryzen\\s*(?:7\\s*)?|r7\\s*)?9800\\s*x3d`)],
        fuzzyBrand: ['ryzen'], adjacentModelRe: /^(?:7\s*)?9800\s*x3d(?![a-z0-9])/i,
    },
    {
        id: 'ryzen_9_7950x3d', name: 'Ryzen 9 7950X3D', kind: 'cpu', tier: 3, specScore: 93,
        fairPrice: 16500, minClean: 11500,
        patterns: [wb(`(?:(?:amd\\s*)?ryzen\\s*(?:9\\s*)?|r9\\s*)?7950\\s*x3d`)],
        fuzzyBrand: ['ryzen'], adjacentModelRe: /^(?:9\s*)?7950\s*x3d(?![a-z0-9])/i,
    },
    {
        id: 'ryzen_7_7800x3d', name: 'Ryzen 7 7800X3D', kind: 'cpu', tier: 2, specScore: 91,
        fairPrice: 12500, minClean: 8500,
        patterns: [wb(`(?:(?:amd\\s*)?ryzen\\s*(?:7\\s*)?|r7\\s*)?7800\\s*x3d`)],
        fuzzyBrand: ['ryzen'], adjacentModelRe: /^(?:7\s*)?7800\s*x3d(?![a-z0-9])/i,
    },
    {
        id: 'ryzen_5_7600x', name: 'Ryzen 5 7600X', kind: 'cpu', tier: 2, specScore: 76,
        fairPrice: 6000, minClean: 4000,
        patterns: [wb(`(?:(?:amd\\s*)?ryzen\\s*(?:5\\s*)?|r5\\s*)?7600\\s*x(?!\\s*t)`)],
        fuzzyBrand: ['ryzen'], adjacentModelRe: /^(?:5\s*)?7600\s*x(?!\s*t)(?![a-z0-9])/i,
    },
    {
        id: 'ryzen_5_7600', name: 'Ryzen 5 7600', kind: 'cpu', tier: 1, specScore: 74,
        fairPrice: 5400, minClean: 3600,
        patterns: [wb(`(?:(?:amd\\s*)?ryzen\\s*5\\s*|r5\\s*)7600(?!\\s*(?:x|xt))`)],
        fuzzyBrand: ['ryzen'], adjacentModelRe: /^5\s*7600(?!\s*(?:x|xt))(?![a-z0-9])/i,
    },
    {
        id: 'ryzen_5_7500f', name: 'Ryzen 5 7500F', kind: 'cpu', tier: 1, specScore: 72,
        fairPrice: 4500, minClean: 3000,
        patterns: [wb(`(?:(?:amd\\s*)?ryzen\\s*(?:5\\s*)?|r5\\s*)?7500\\s*f`)],
        fuzzyBrand: ['ryzen'], adjacentModelRe: /^(?:5\s*)?7500\s*f(?![a-z0-9])/i,
    },
    {
        id: 'ryzen_7_5800x3d', name: 'Ryzen 7 5800X3D', kind: 'cpu', tier: 2, specScore: 82,
        fairPrice: 8500, minClean: 5500,
        patterns: [wb(`(?:(?:amd\\s*)?ryzen\\s*(?:7\\s*)?|r7\\s*)?5800\\s*x3d`)],
        fuzzyBrand: ['ryzen'], adjacentModelRe: /^(?:7\s*)?5800\s*x3d(?![a-z0-9])/i,
    },
    {
        id: 'ryzen_7_5700x3d', name: 'Ryzen 7 5700X3D', kind: 'cpu', tier: 1, specScore: 79,
        fairPrice: 6200, minClean: 4200,
        patterns: [wb(`(?:(?:amd\\s*)?ryzen\\s*(?:7\\s*)?|r7\\s*)?5700\\s*x3d`)],
        fuzzyBrand: ['ryzen'], adjacentModelRe: /^(?:7\s*)?5700\s*x3d(?![a-z0-9])/i,
    },

    // --- Intel Core Ultra / Core i CPUs ---
    {
        id: 'core_ultra_9_285k', name: 'Core Ultra 9 285K', kind: 'cpu', tier: 3, specScore: 92,
        fairPrice: 17500, minClean: 12000,
        patterns: [wb(`(?:(?:intel\\s*)?core\\s*ultra\\s*(?:9\\s*)?)?285\\s*k(?!\\s*f)`)],
        fuzzyBrand: ['intel'], adjacentModelRe: /^core\s*ultra\s*9\s*285\s*k(?![a-z0-9])/i,
    },
    {
        id: 'core_ultra_7_265k', name: 'Core Ultra 7 265K', kind: 'cpu', tier: 2, specScore: 86,
        fairPrice: 11500, minClean: 7800,
        patterns: [wb(`(?:(?:intel\\s*)?core\\s*ultra\\s*(?:7\\s*)?)?265\\s*k(?!\\s*f)`)],
        fuzzyBrand: ['intel'], adjacentModelRe: /^core\s*ultra\s*7\s*265\s*k(?![a-z0-9])/i,
    },
    {
        id: 'core_i9_14900k', name: 'Core i9-14900K', kind: 'cpu', tier: 3, specScore: 91,
        fairPrice: 14500, minClean: 9500,
        patterns: [wb(`(?:(?:intel\\s*)?(?:core\\s*)?i9[-\\s]*)?14900\\s*k(?!\\s*[fs])`)],
        fuzzyBrand: ['intel'], adjacentModelRe: /^(?:core\s*)?i9\s*14900\s*k(?!\s*[fs])(?![a-z0-9])/i,
    },
    {
        id: 'core_i7_14700k', name: 'Core i7-14700K', kind: 'cpu', tier: 2, specScore: 87,
        fairPrice: 11000, minClean: 7500,
        patterns: [wb(`(?:(?:intel\\s*)?(?:core\\s*)?i7[-\\s]*)?14700\\s*k(?!\\s*f)`)],
        fuzzyBrand: ['intel'], adjacentModelRe: /^(?:core\s*)?i7\s*14700\s*k(?!\s*f)(?![a-z0-9])/i,
    },
    {
        id: 'core_i5_14600k', name: 'Core i5-14600K', kind: 'cpu', tier: 1, specScore: 80,
        fairPrice: 7500, minClean: 5000,
        patterns: [wb(`(?:(?:intel\\s*)?(?:core\\s*)?i5[-\\s]*)?14600\\s*k(?!\\s*f)`)],
        fuzzyBrand: ['intel'], adjacentModelRe: /^(?:core\s*)?i5\s*14600\s*k(?!\s*f)(?![a-z0-9])/i,
    },
    {
        id: 'core_i7_13700k', name: 'Core i7-13700K', kind: 'cpu', tier: 2, specScore: 83,
        fairPrice: 9000, minClean: 6000,
        patterns: [wb(`(?:(?:intel\\s*)?(?:core\\s*)?i7[-\\s]*)?13700\\s*k(?!\\s*f)`)],
        fuzzyBrand: ['intel'], adjacentModelRe: /^(?:core\s*)?i7\s*13700\s*k(?!\s*f)(?![a-z0-9])/i,
    },
    {
        id: 'core_i5_13600k', name: 'Core i5-13600K', kind: 'cpu', tier: 1, specScore: 77,
        fairPrice: 6500, minClean: 4200,
        patterns: [wb(`(?:(?:intel\\s*)?(?:core\\s*)?i5[-\\s]*)?13600\\s*k(?!\\s*f)`)],
        fuzzyBrand: ['intel'], adjacentModelRe: /^(?:core\s*)?i5\s*13600\s*k(?!\s*f)(?![a-z0-9])/i,
    },
];

// Blocks laptops/notebooks & full prebuilt systems so laptop GPUs/CPUs never match desktop parts
const EXCLUDE_CONTEXT_RE = /\b(?:laptop|notebook|rog\s*strix|legion|tuf\s*gaming|nitro|victus|katana|prebuilt)\b|โน๊ตบุ๊ค|โน้ตบุ๊ก|ครบชุด|จัดสเปคคอม/i;

const ACCESSORY_ONLY_TITLE_RE = /^(?:ขาย|ปล่อย|ส่งต่อ|โล๊ะ)?\s*(?:เฉพาะ\s*)?(?:กล่องเปล่า|เฉพาะกล่อง|ซิงค์เปล่า|waterblock|พัดลมการ์ดจอ|สายไฟ|สาย\s*12vhpwr|riser)(?![a-z0-9])/i;

// Cosmetic shroud/backplate scratches are NOT rejected.
const REJECTION_RULES = [
    {
        reason: 'Dead / No Display',
        re: /(?:เปิดไม่ติด|ภาพไม่ออก|ไม่มีภาพ|no\s*display|no\s*signal)/gi,
    },
    {
        reason: 'Artifacts / Error 43',
        re: /(?:ภาพลาย|จอลาย|\bartifact\b|error\s*43|โค้ด\s*43|ลงไดรเวอร์ไม่ได้)/gi,
    },
    {
        reason: 'Hardware Repair / Mining / Bent Pin',
        re: /(?:รีบอล|อบชิป|ซ่อมชิป|การ์ดขุด|สายขุด|\bmining\b|ขาซ็อกเก็ตงอ|bent\s*pin|ขางอ)/gi,
    },
    {
        reason: 'Accessory / Empty Box / Parts Only',
        re: /(?:เฉพาะกล่อง|กล่องเปล่า|ซิงค์เปล่า|waterblock\s*only|ขายซาก)/gi,
    },
];

const IMPORT_RE = /(?:เครื่องนอก|ประกันนอก|ประกันจีน|สั่งนอก|หิ้ว|parallel\s*import|ไม่มีประกันศูนย์ไทย|ไม่ประกันไทย)/gi;

const TH_DISTRIBUTOR_RE = wb(
    `synnex|ascenti|strek|ingram|advice|jib|ihavecpu|deva|wpg|svoa|` +
    `ซินเน็ค|แอสเซนติ|สเทรค|อินแกรม|แอดไวซ์|เจไอบี|ไอแฮฟซีพียู|เดวา`
);
const FULL_BOX_RE = /(?:ครบกล่อง|มีกล่อง|กล่องครบ|พร้อมกล่อง|full\s*box)/i;
const RECEIPT_RE = /(?:ใบเสร็จ|บิล|receipt|invoice)/i;
const MISSING_BOX_RE = /(?:ไม่มีกล่อง|no\s*box|ตัวเปล่า|เฉพาะตัว(?:การ์ด|ซีพียู|cpu)?)/gi;
const BNIB_RE = /(?:มือ\s*1\s*(?:ยังไม่แกะ|ไม่แกะซีล|ในซีล)|ของใหม่ยังไม่แกะซีล|\bbnib\b|ใหม่ในซีล)/i;
const MINT_COND_RE = /(?:สภาพนางฟ้า|สภาพ\s*9[89]\s*%|สวยกริบ|สวยกริ๊บ|เหมือนมือ\s*1)/i;

function isImportItem(text) {
    if (!text) return false;
    return hasUnnegatedPattern(text, IMPORT_RE);
}

function getFloorAdjustment() {
    return 0;
}

function detectVramGb(text) {
    if (!text) return null;
    if (/(?<![a-z0-9])16\s*gb?(?![a-z0-9])/i.test(text)) return 16;
    if (/(?<![a-z0-9])12\s*gb?(?![a-z0-9])/i.test(text)) return 12;
    return null;
}

function analyzeSignals(ctx = {}) {
    const text = ctx.text || ctx.combinedAll || '';
    const model = ctx.model;
    const isImport = Boolean(ctx.isImport ?? isImportItem(text));

    const hasThDistributor = !isImport && TH_DISTRIBUTOR_RE.test(text);
    const hasFullBox = FULL_BOX_RE.test(text);
    const hasReceipt = RECEIPT_RE.test(text);
    const hasBoxAndReceipt = hasFullBox && hasReceipt;
    const isMissingBox = !hasFullBox && hasUnnegatedPattern(text, MISSING_BOX_RE);
    const isBnib = BNIB_RE.test(text);
    const isMint = !isBnib && MINT_COND_RE.test(text);
    const vramGb = model && model.kind === 'gpu' ? detectVramGb(text) : null;

    let fairPrice = model ? model.fairPrice : 0;
    let scoreDelta = 0;
    const tags = [];

    if (model && model.id === 'rtx_4060_ti' && vramGb === 16) {
        fairPrice += 2000;
        scoreDelta += 3;
        tags.push('16GB VRAM');
    } else if (model && model.id === 'rtx_3080' && vramGb === 12) {
        fairPrice += 1500;
        scoreDelta += 2;
        tags.push('12GB VRAM');
    }

    if (isImport) {
        fairPrice = Math.round(fairPrice * 0.85);
        scoreDelta -= 3;
        tags.push('🌏 Import');
    }

    if (hasThDistributor) {
        scoreDelta += 6;
        tags.push('🛡️ TH Warranty');
    }

    if (hasBoxAndReceipt) {
        scoreDelta += 3;
        tags.push('📦 Box+Receipt');
    } else if (isMissingBox) {
        scoreDelta -= 2;
        tags.push('No Box');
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
        hasThDistributor,
        hasWarranty: hasThDistributor,
        hasBoxAndReceipt,
        hasFullBox,
        isMissingBox,
        isImport,
        vramGb,
        isBnib,
        isMint,
    };
}

function buildInquiryMessage(entry, state = {}) {
    const ev = entry && entry.ev ? entry.ev : entry;
    const priceStr = ev.priceValue ? ` ราคา ${Math.round(ev.priceValue).toLocaleString()} บาท` : '';
    const isCpu = ev.model && ev.model.kind === 'cpu';

    const q1 = isCpu
        ? `1. ตัว CPU ใช้งานปกติ ขา/หน้าสัมผัสสะอาดไม่มีงอหรือบิ่น และทดสอบความเสถียรผ่านปกติใช่ไหมครับ?\n`
        : `1. รบกวนขอผลเทส GPU-Z / FurMark หรือ 3DMark (ดูอุณหภูมิ Hotspot) ยืนยันว่าภาพไม่ลายและไม่ติด Error 43 ได้ไหมครับ?\n`;
    const q2 = `2. มีประกันศูนย์ไทยเจ้าไหน (Synnex / Ascenti / Strek / Advice / JIB ฯลฯ) และมีกล่อง/ใบเสร็จครบไหมครับ?\n`;

    if (ev.isReachable) {
        return (
            `สวัสดีครับ สนใจ ${ev.model.name}${priceStr} ครับ ของยังอยู่ไหมครับ?\n` +
            q1 +
            q2 +
            `3. ผมสามารถเข้าไปเช็กของและรับเองได้ นัดรับได้ที่ไหนครับ? ขอบคุณครับ`
        );
    }

    const homeCity = state && typeof state.homeCity === 'string' && state.homeCity.trim()
        ? state.homeCity.trim()
        : 'ต่างจังหวัด';

    return (
        `สวัสดีครับ สนใจ ${ev.model.name}${priceStr} ครับ ของยังอยู่ไหมครับ?\n` +
        q1 +
        q2 +
        `3. ผมอยู่${homeCity} มีบริการเก็บเงินปลายทาง (COD) หรือสั่งผ่าน Shopee ไหมครับ?\n` +
        `ถ้าส่งได้ ก่อนส่งขอวิดีโอคอลดูของจริงและผลเทสสักครู่ได้ไหมครับ พร้อมจบครับ ขอบคุณครับ`
    );
}

export const pcComponentsProfile = {
    id: 'pc_components',
    name: 'PC Components (GPUs & CPUs)',
    shortName: 'PC part',
    defaultBudget: { minPrice: 4000, maxPrice: 45000 },
    minPlausiblePrice: 1500,
    importLabel: 'CN / Parallel Import',
    importTag: '🌏 Import',
    importFloorFactor: 0.85,
    models: MODELS,
    excludeContextRe: EXCLUDE_CONTEXT_RE,
    accessoryOnlyTitleRe: ACCESSORY_ONLY_TITLE_RE,
    rejectionRules: REJECTION_RULES,
    isImportItem,
    getFloorAdjustment,
    analyzeSignals,
    buildInquiryMessage,
};

export default pcComponentsProfile;
