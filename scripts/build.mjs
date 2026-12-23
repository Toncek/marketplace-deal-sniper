import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const EXT_SRC_DIR = path.join(SRC_DIR, 'extension');
const EXT_DIST_DIR = path.join(DIST_DIR, 'extension');
const EXT_ICONS_DIR = path.join(EXT_DIST_DIR, 'icons');

const MATCH_HOSTS = [
    'facebook.com',
    'web.facebook.com',
    'shopee.co.th',
    'shopee.sg',
    'shopee.com.my',
    'shopee.ph',
    'shopee.vn',
    'shopee.co.id',
    'lazada.co.th',
    'lazada.sg',
    'lazada.com.my',
    'lazada.com.ph',
    'lazada.vn',
    'lazada.co.id',
    'aliexpress.com',
    'aliexpress.us',
    'kaidee.com',
    'carousell.com',
    'carousell.sg',
    'ebay.com',
    'ebay.co.uk',
    'ebay.de',
];

function buildMatchPatternsForHosts(hosts) {
    const patterns = [];
    const seen = new Set();
    const add = (p) => {
        if (!seen.has(p)) {
            seen.add(p);
            patterns.push(p);
        }
    };
    for (const host of hosts) {
        if (host === 'web.facebook.com') {
            add('https://web.facebook.com/*');
        } else if (host === 'm.facebook.com') {
            add('https://m.facebook.com/*');
        } else if (host === 'facebook.com') {
            add('https://www.facebook.com/*');
            add('https://m.facebook.com/*');
            add('https://facebook.com/*');
        } else {
            add(`https://*.${host}/*`);
            add(`https://${host}/*`);
        }
    }
    return patterns;
}

const MATCH_PATTERNS = buildMatchPatternsForHosts(MATCH_HOSTS);

const STANDALONE_USERSCRIPTS = [
    {
        filename: 'shopee-deal-sniper.user.js',
        name: 'Shopee Deal Sniper',
        namespace: 'shopee-deal-sniper',
        description: 'Deal-valuation & live SKU option sniper for Shopee.',
        adapterFile: 'shopee.js',
        adapterExport: 'shopeeAdapter',
        hosts: [
            'shopee.co.th',
            'shopee.sg',
            'shopee.com.my',
            'shopee.ph',
            'shopee.vn',
            'shopee.co.id',
            'shopee.tw',
            'shopee.com.br',
        ],
    },
    {
        filename: 'fb-marketplace-deal-sniper.user.js',
        name: 'FB Marketplace Deal Sniper',
        namespace: 'fb-marketplace-deal-sniper',
        description: 'Deal-valuation sniper for Facebook Marketplace.',
        adapterFile: 'facebook-marketplace.js',
        adapterExport: 'facebookMarketplaceAdapter',
        hosts: ['facebook.com', 'web.facebook.com', 'm.facebook.com'],
    },
    {
        filename: 'lazada-deal-sniper.user.js',
        name: 'Lazada Deal Sniper',
        namespace: 'lazada-deal-sniper',
        description: 'Deal-valuation sniper for Lazada.',
        adapterFile: 'lazada.js',
        adapterExport: 'lazadaAdapter',
        hosts: [
            'lazada.co.th',
            'lazada.sg',
            'lazada.com.my',
            'lazada.com.ph',
            'lazada.vn',
            'lazada.co.id',
        ],
    },
    {
        filename: 'aliexpress-deal-sniper.user.js',
        name: 'AliExpress Deal Sniper',
        namespace: 'aliexpress-deal-sniper',
        description: 'Deal-valuation sniper for AliExpress.',
        adapterFile: 'aliexpress.js',
        adapterExport: 'aliexpressAdapter',
        hosts: ['aliexpress.com', 'aliexpress.us'],
    },
];

function collectJsFiles(dir, baseDir = dir) {
    const out = [];
    if (!fs.existsSync(dir)) return out;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'extension') continue;
            out.push(...collectJsFiles(full, baseDir));
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
            out.push(path.relative(baseDir, full).replace(/\\/g, '/'));
        }
    }
    return out.sort();
}

function resolveModuleId(fromId, specifier) {
    if (!specifier.startsWith('.')) return specifier;
    const fromDir = path.posix.dirname(fromId);
    let resolved = path.posix.normalize(path.posix.join(fromDir, specifier));
    if (!resolved.endsWith('.js')) resolved += '.js';
    return resolved;
}

const REGEX_PRECEDING_KEYWORDS = new Set([
    'return', 'throw', 'case', 'delete', 'void', 'typeof',
    'in', 'instanceof', 'new', 'else', 'do', 'yield', 'await', 'of',
]);

/**
 * Walk JS source once, yielding top-level line start offsets and statement boundaries
 * accurately across comments, strings, template literals, and regex literals.
 */
function analyzeModuleStructure(source) {
    const n = source.length;
    const topLevelLineStarts = new Set();
    const statementEnds = new Map(); // pos -> statement end at braceDepth=0
    let i = 0;
    let braceDepth = 0;
    let canStartRegex = true;
    let atLineStart = true;

    const skipRegexLiteral = () => {
        i++; // skip opening '/'
        let inClass = false;
        while (i < n) {
            const c = source[i];
            if (c === '\\') { i += 2; continue; }
            if (c === '[') { inClass = true; i++; continue; }
            if (c === ']' && inClass) { inClass = false; i++; continue; }
            if (c === '/' && !inClass) {
                i++;
                while (i < n && /[a-z]/i.test(source[i])) i++;
                break;
            }
            if (c === '\n') { atLineStart = true; break; }
            i++;
        }
        canStartRegex = false;
    };

    const skipQuotedString = (q) => {
        i++;
        while (i < n) {
            const c = source[i];
            if (c === '\\') { i += 2; continue; }
            if (c === q) { i++; break; }
            if (c === '\n') { atLineStart = true; i++; break; }
            i++;
        }
        canStartRegex = false;
    };

    const skipTemplateLiteral = () => {
        i++;
        while (i < n) {
            const c = source[i];
            if (c === '\\') { i += 2; continue; }
            if (c === '`') { i++; break; }
            if (c === '$' && source[i + 1] === '{') {
                i += 2;
                let tplBrace = 1;
                canStartRegex = true;
                while (i < n && tplBrace > 0) {
                    const tc = source[i];
                    if (tc === '/' && source[i + 1] === '/') {
                        i += 2;
                        while (i < n && source[i] !== '\n') i++;
                    } else if (tc === '/' && source[i + 1] === '*') {
                        i += 2;
                        while (i < n && !(source[i] === '*' && source[i + 1] === '/')) i++;
                        i += 2;
                    } else if (tc === "'" || tc === '"') {
                        skipQuotedString(tc);
                    } else if (tc === '`') {
                        skipTemplateLiteral();
                    } else if (tc === '/' && canStartRegex) {
                        skipRegexLiteral();
                    } else if (tc === '{') {
                        tplBrace++; i++; canStartRegex = true;
                    } else if (tc === '}') {
                        tplBrace--; i++; canStartRegex = tplBrace > 0;
                    } else {
                        if (tc === '\n') atLineStart = true;
                        if (!/\s/.test(tc)) canStartRegex = !/[A-Za-z0-9_$)\]]/.test(tc);
                        i++;
                    }
                }
                continue;
            }
            if (c === '\n') atLineStart = true;
            i++;
        }
        canStartRegex = false;
    };

    while (i < n) {
        if (atLineStart && braceDepth === 0) {
            topLevelLineStarts.add(i);
        }
        const ch = source[i];

        if (ch === '\n') {
            atLineStart = true;
            i++;
            continue;
        }
        if (ch === ' ' || ch === '\t' || ch === '\r') {
            i++;
            continue;
        }
        atLineStart = false;

        if (ch === '/' && source[i + 1] === '/') {
            i += 2;
            while (i < n && source[i] !== '\n') i++;
            continue;
        }
        if (ch === '/' && source[i + 1] === '*') {
            i += 2;
            while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
                if (source[i] === '\n') atLineStart = true;
                i++;
            }
            i += 2;
            continue;
        }
        if (ch === "'" || ch === '"') {
            skipQuotedString(ch);
            continue;
        }
        if (ch === '`') {
            skipTemplateLiteral();
            continue;
        }
        if (ch === '/' && canStartRegex) {
            skipRegexLiteral();
            continue;
        }

        if (ch === '{') {
            braceDepth++;
            canStartRegex = true;
            i++;
            continue;
        }
        if (ch === '}') {
            braceDepth = Math.max(0, braceDepth - 1);
            canStartRegex = true;
            i++;
            continue;
        }
        if (ch === ';' && braceDepth === 0) {
            statementEnds.set(i, i + 1);
            canStartRegex = true;
            i++;
            continue;
        }

        if (/[A-Za-z_$]/.test(ch)) {
            const start = i;
            i++;
            while (i < n && /[A-Za-z0-9_$]/.test(source[i])) i++;
            const word = source.slice(start, i);
            canStartRegex = REGEX_PRECEDING_KEYWORDS.has(word);
            continue;
        }
        if (/[0-9]/.test(ch)) {
            while (i < n && /[0-9.xXa-fA-FeEn_]/.test(source[i])) i++;
            canStartRegex = false;
            continue;
        }

        canStartRegex = !(ch === ')' || ch === ']');
        i++;
    }

    return { topLevelLineStarts, statementEnds };
}

function findStatementEnd(src, startIdx, statementEnds) {
    let i = startIdx;
    const n = src.length;
    let braceDepth = 0;
    let parenDepth = 0;
    let bracketDepth = 0;

    while (i < n) {
        if (statementEnds.has(i) && braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
            return statementEnds.get(i);
        }
        const ch = src[i];
        if (ch === '/' && src[i + 1] === '/') {
            i += 2;
            while (i < n && src[i] !== '\n') i++;
            continue;
        }
        if (ch === '/' && src[i + 1] === '*') {
            i += 2;
            while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
            i += 2;
            continue;
        }
        if (ch === "'" || ch === '"') {
            const q = ch;
            i++;
            while (i < n) {
                if (src[i] === '\\') { i += 2; continue; }
                if (src[i] === q) { i++; break; }
                i++;
            }
            continue;
        }
        if (ch === '{') braceDepth++;
        else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
        else if (ch === '(') parenDepth++;
        else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
        else if (ch === '[') bracketDepth++;
        else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
        else if (ch === '\n' && braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
            const tail = src.slice(startIdx, i).trim();
            if (
                /^import\b[\s\S]*from\s+['"][^'"]+['"]$/.test(tail) ||
                /^import\s+['"][^'"]+['"]$/.test(tail) ||
                /^export\s+\*[\s\S]*from\s+['"][^'"]+['"]$/.test(tail) ||
                /^export\s+\{[\s\S]*\}\s*(?:from\s+['"][^'"]+['"])?$/.test(tail)
            ) {
                return i;
            }
        }
        i++;
    }
    return n;
}

function parseSpecifiersList(inner) {
    return inner
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((part) => {
            const m = part.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
            if (m) return { imported: m[1], local: m[2] };
            return { imported: part, local: part };
        });
}

function transformModule(moduleId, rawSource) {
    const source = rawSource.replace(/\r\n/g, '\n');
    const lines = source.split('\n');
    const lineStarts = [];
    let offset = 0;
    for (const line of lines) {
        lineStarts.push(offset);
        offset += line.length + 1;
    }

    const { topLevelLineStarts, statementEnds } = analyzeModuleStructure(source);

    const exportedBindings = []; // { local, exported }
    let out = '';
    let cursor = 0;
    let uid = 0;

    for (const startPos of lineStarts) {
        if (startPos < cursor) continue;
        if (!topLevelLineStarts.has(startPos)) continue;

        const slice = source.slice(startPos);
        const stmtMatch = slice.match(/^[ \t]*(import|export)\b/);
        if (!stmtMatch) continue;

        const keyword = stmtMatch[1];
        out += source.slice(cursor, startPos);

        if (keyword === 'import') {
            const endPos = findStatementEnd(source, startPos, statementEnds);
            const stmt = source.slice(startPos, endPos).trim();
            cursor = endPos;

            // Side-effect import: import './foo.js';
            let m = stmt.match(/^import\s+['"]([^'"]+)['"]\s*;?$/);
            if (m) {
                const target = resolveModuleId(moduleId, m[1]);
                out += `__require(${JSON.stringify(target)});`;
                continue;
            }

            // import ... from '...'
            m = stmt.match(/^import\s+([\s\S]+?)\s+from\s+['"]([^'"]+)['"]\s*;?$/);
            if (m) {
                const clause = m[1].trim();
                const target = resolveModuleId(moduleId, m[2]);
                const reqCall = `__require(${JSON.stringify(target)})`;

                // Namespace: * as ns
                const nsMatch = clause.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
                if (nsMatch) {
                    out += `const ${nsMatch[1]} = ${reqCall};`;
                    continue;
                }

                // Named only: { a, b as c }
                if (clause.startsWith('{') && clause.endsWith('}')) {
                    const specs = parseSpecifiersList(clause.slice(1, -1));
                    const mapped = specs.map((s) => (s.imported === s.local ? s.local : `${s.imported}: ${s.local}`));
                    out += `const { ${mapped.join(', ')} } = ${reqCall};`;
                    continue;
                }

                // Default + Named: def, { a, b }
                const defNamed = clause.match(/^([A-Za-z_$][\w$]*)\s*,\s*\{([\s\S]+)\}$/);
                if (defNamed) {
                    const impVar = `__imp_${++uid}`;
                    const specs = parseSpecifiersList(defNamed[2]);
                    const mapped = specs.map((s) => (s.imported === s.local ? s.local : `${s.imported}: ${s.local}`));
                    out += `const ${impVar} = ${reqCall}; const ${defNamed[1]} = Object.prototype.hasOwnProperty.call(${impVar}, 'default') ? ${impVar}.default : ${impVar}; const { ${mapped.join(', ')} } = ${impVar};`;
                    continue;
                }

                // Default + Namespace: def, * as ns
                const defNs = clause.match(/^([A-Za-z_$][\w$]*)\s*,\s*\*\s+as\s+([A-Za-z_$][\w$]*)$/);
                if (defNs) {
                    out += `const ${defNs[2]} = ${reqCall}; const ${defNs[1]} = Object.prototype.hasOwnProperty.call(${defNs[2]}, 'default') ? ${defNs[2]}.default : ${defNs[2]};`;
                    continue;
                }

                // Default only: def
                if (/^[A-Za-z_$][\w$]*$/.test(clause)) {
                    const impVar = `__imp_${++uid}`;
                    out += `const ${impVar} = ${reqCall}; const ${clause} = Object.prototype.hasOwnProperty.call(${impVar}, 'default') ? ${impVar}.default : ${impVar};`;
                    continue;
                }
            }

            throw new Error(`Unsupported import syntax in ${moduleId}: ${stmt}`);
        }

        // Handle export statements
        const afterWs = startPos + stmtMatch[0].length - 'export'.length;
        const rest = source.slice(afterWs);

        // 1. export * from '...' or export * as ns from '...'
        if (/^export\s+\*/.test(rest)) {
            const endPos = findStatementEnd(source, startPos, statementEnds);
            const stmt = source.slice(startPos, endPos).trim();
            cursor = endPos;

            let m = stmt.match(/^export\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]\s*;?$/);
            if (m) {
                const target = resolveModuleId(moduleId, m[2]);
                out += `exports.${m[1]} = __require(${JSON.stringify(target)});`;
                continue;
            }
            m = stmt.match(/^export\s+\*\s+from\s+['"]([^'"]+)['"]\s*;?$/);
            if (m) {
                const target = resolveModuleId(moduleId, m[1]);
                const modVar = `__re_${++uid}`;
                out += `const ${modVar} = __require(${JSON.stringify(target)}); for (const [__k, __v] of Object.entries(${modVar})) { if (__k !== 'default') exports[__k] = __v; }`;
                continue;
            }
        }

        // 2. export { ... } [from '...']
        if (/^export\s*\{/.test(rest)) {
            const endPos = findStatementEnd(source, startPos, statementEnds);
            const stmt = source.slice(startPos, endPos).trim();
            cursor = endPos;

            const mFrom = stmt.match(/^export\s*\{([\s\S]*?)\}\s*from\s+['"]([^'"]+)['"]\s*;?$/);
            if (mFrom) {
                const target = resolveModuleId(moduleId, mFrom[2]);
                const specs = parseSpecifiersList(mFrom[1]);
                const reVar = `__re_${++uid}`;
                const defs = specs.map(
                    (s) => `Object.defineProperty(exports, ${JSON.stringify(s.local)}, { enumerable: true, get: () => ${reVar}[${JSON.stringify(s.imported)}] });`
                );
                out += `const ${reVar} = __require(${JSON.stringify(target)}); ${defs.join(' ')}`;
                continue;
            }

            const mLocal = stmt.match(/^export\s*\{([\s\S]*?)\}\s*;?$/);
            if (mLocal) {
                const specs = parseSpecifiersList(mLocal[1]);
                for (const s of specs) {
                    exportedBindings.push({ local: s.imported, exported: s.local });
                }
                continue;
            }
        }

        // 3. export default ...
        const defMatch = rest.match(/^export\s+default\s+/);
        if (defMatch) {
            const bodyStart = afterWs + defMatch[0].length;
            const afterDefault = source.slice(bodyStart);
            const namedFn = afterDefault.match(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\b/);
            const namedCls = afterDefault.match(/^class\s+([A-Za-z_$][\w$]*)\b/);
            if (namedFn) {
                exportedBindings.push({ local: namedFn[1], exported: 'default' });
                cursor = bodyStart;
                continue;
            }
            if (namedCls) {
                exportedBindings.push({ local: namedCls[1], exported: 'default' });
                cursor = bodyStart;
                continue;
            }
            out += 'exports.default = ';
            cursor = bodyStart;
            continue;
        }

        // 4. export async function / export function / export class / export const|let|var
        const declMatch = rest.match(
            /^export\s+(?:(async\s+function\*?|function\*?|class)\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*))/
        );
        if (declMatch) {
            const name = declMatch[2] || declMatch[3];
            exportedBindings.push({ local: name, exported: name });
            cursor = afterWs + 'export'.length + 1;
            continue;
        }

        // Fallback: strip export keyword
        cursor = afterWs + 'export'.length + 1;
    }

    out += source.slice(cursor);

    const exportGetters = exportedBindings.map(
        ({ local, exported }) =>
            `Object.defineProperty(exports, ${JSON.stringify(exported)}, { enumerable: true, get: () => ${local} });`
    );

    return `${exportGetters.join('\n')}\n${out}`;
}

function buildVirtualAdaptersIndex(adapterFile, adapterExport) {
    return `import { ${adapterExport} } from './${adapterFile}';

export const ADAPTERS = [${adapterExport}];

export function detectAdapter(hostname = (typeof location !== 'undefined' ? location.hostname : '')) {
    const host = String(hostname || '').trim();
    if (!host) return null;
    return ${adapterExport}.matchesHost(host) ? ${adapterExport} : null;
}

export { ${adapterExport} };
`;
}

function bundleSources(options = {}) {
    const { onlyAdapter = null } = options;
    const files = collectJsFiles(SRC_DIR);
    if (!files.includes('main.js')) {
        throw new Error('Entry module src/main.js not found.');
    }

    const moduleEntries = [];
    for (const relId of files) {
        if (onlyAdapter && relId.startsWith('adapters/') && relId !== 'adapters/index.js') {
            if (relId !== `adapters/${onlyAdapter.adapterFile}`) {
                continue;
            }
        }
        const raw = (onlyAdapter && relId === 'adapters/index.js')
            ? buildVirtualAdaptersIndex(onlyAdapter.adapterFile, onlyAdapter.adapterExport)
            : fs.readFileSync(path.join(SRC_DIR, relId), 'utf8');
        const transformed = transformModule(relId, raw);
        moduleEntries.push(
            `  ${JSON.stringify(relId)}: function (__require, exports, module) {\n${transformed}\n  }`
        );
    }

    return `(() => {
  'use strict';
  const __modules = {
${moduleEntries.join(',\n')}
  };
  const __cache = Object.create(null);
  function __require(id) {
    if (__cache[id]) return __cache[id].exports;
    const factory = __modules[id];
    if (!factory) {
      throw new Error('[MarketplaceDealSniper] Missing bundled module: ' + id);
    }
    const module = { exports: {} };
    __cache[id] = module;
    factory(__require, module.exports, module);
    return module.exports;
  }
  __require('main.js');
})();
`;
}

function buildUserscriptHeader(meta = {}) {
    const {
        filename = 'marketplace-deal-sniper.user.js',
        name = 'Marketplace Deal Sniper',
        namespace = 'marketplace-deal-sniper',
        description = 'Modular deal-valuation sniper for Facebook Marketplace, Shopee, Lazada, AliExpress, Kaidee, Carousell & eBay.',
        matchPatterns = MATCH_PATTERNS,
    } = meta;
    const matchLines = matchPatterns.map((p) => `// @match        ${p}`).join('\n');
    const rawUrl = `https://raw.githubusercontent.com/Toncek/marketplace-deal-sniper/main/dist/${filename}`;
    return `// ==UserScript==
// @name         ${name}
// @namespace    ${namespace}
// @version      3.0.0
// @description  ${description}
// @author       Anton Skapik
// @license      MIT
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_openInTab
// @grant        unsafeWindow
// @run-at       document-start
// @downloadURL  ${rawUrl}
// @updateURL    ${rawUrl}
${matchLines}
// ==/UserScript==

`;
}

// CRC32 table for valid PNG chunks
const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcInput = Buffer.concat([typeBuf, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);
    return Buffer.concat([lenBuf, crcInput, crcBuf]);
}

function generateIconPng(size) {
    const stride = size * 4 + 1;
    const raw = Buffer.alloc(stride * size);
    const cx = (size - 1) / 2;
    const cy = (size - 1) / 2;
    const outerR = size * 0.44;
    const ringR = size * 0.30;
    const ringThick = Math.max(1.2, size * 0.08);
    const dotR = Math.max(1.4, size * 0.11);

    for (let y = 0; y < size; y++) {
        const rowOffset = y * stride;
        raw[rowOffset] = 0; // filter type 0
        for (let x = 0; x < size; x++) {
            const px = rowOffset + 1 + x * 4;
            const dx = x - cx;
            const dy = y - cy;
            const dist = Math.hypot(dx, dy);

            // Rounded badge background
            const corner = size * 0.22;
            const rx = Math.max(0, Math.abs(dx) - (size * 0.48 - corner));
            const ry = Math.max(0, Math.abs(dy) - (size * 0.48 - corner));
            const inBg = Math.hypot(rx, ry) <= corner;

            if (!inBg) {
                raw[px] = 0; raw[px + 1] = 0; raw[px + 2] = 0; raw[px + 3] = 0;
                continue;
            }

            // Default deep slate background
            let r = 15, g = 23, b = 42, a = 255;

            const onRing = Math.abs(dist - ringR) <= ringThick;
            const onCrosshair =
                (Math.abs(dx) <= Math.max(0.8, size * 0.045) && Math.abs(dy) <= outerR) ||
                (Math.abs(dy) <= Math.max(0.8, size * 0.045) && Math.abs(dx) <= outerR);
            const onCenter = dist <= dotR;

            if (onCenter) {
                r = 74; g = 222; b = 128; // emerald center
            } else if (onRing || onCrosshair) {
                r = 56; g = 189; b = 248; // sky-blue target
            }

            raw[px] = r;
            raw[px + 1] = g;
            raw[px + 2] = b;
            raw[px + 3] = a;
        }
    }

    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const idat = zlib.deflateSync(raw, { level: 9 });
    return Buffer.concat([
        signature,
        pngChunk('IHDR', ihdr),
        pngChunk('IDAT', idat),
        pngChunk('IEND', Buffer.alloc(0)),
    ]);
}

function buildExtensionManifest() {
    return {
        manifest_version: 3,
        name: 'Marketplace Deal Sniper',
        version: '3.0.0',
        description: 'Modular deal-valuation sniper for Facebook Marketplace, Shopee, Lazada, AliExpress, Kaidee, Carousell & eBay.',
        permissions: ['storage'],
        icons: {
            16: 'icons/icon16.png',
            48: 'icons/icon48.png',
            128: 'icons/icon128.png',
        },
        action: {
            default_popup: 'popup.html',
            default_title: 'Marketplace Deal Sniper',
            default_icon: {
                16: 'icons/icon16.png',
                48: 'icons/icon48.png',
                128: 'icons/icon128.png',
            },
        },
        content_scripts: [
            {
                matches: MATCH_PATTERNS,
                js: ['content.js'],
                run_at: 'document_start',
            },
        ],
    };
}

function main() {
    const bundleIife = bundleSources();

    fs.mkdirSync(DIST_DIR, { recursive: true });
    fs.mkdirSync(EXT_DIST_DIR, { recursive: true });
    fs.mkdirSync(EXT_ICONS_DIR, { recursive: true });

    // 1. All-in-one Userscript output
    const userscriptPath = path.join(DIST_DIR, 'marketplace-deal-sniper.user.js');
    fs.writeFileSync(userscriptPath, buildUserscriptHeader() + bundleIife, 'utf8');
    console.log(`Built userscript -> ${path.relative(ROOT_DIR, userscriptPath)}`);

    // 2. Standalone per-marketplace userscripts (zero dead site code)
    for (const spec of STANDALONE_USERSCRIPTS) {
        const standaloneIife = bundleSources({ onlyAdapter: spec });
        const header = buildUserscriptHeader({
            filename: spec.filename,
            name: spec.name,
            namespace: spec.namespace,
            description: spec.description,
            matchPatterns: buildMatchPatternsForHosts(spec.hosts),
        });
        const outPath = path.join(DIST_DIR, spec.filename);
        fs.writeFileSync(outPath, header + standaloneIife, 'utf8');
        console.log(`Built standalone userscript -> ${path.relative(ROOT_DIR, outPath)}`);
    }

    // 3. MV3 Extension output
    fs.writeFileSync(path.join(EXT_DIST_DIR, 'content.js'), bundleIife, 'utf8');
    fs.writeFileSync(
        path.join(EXT_DIST_DIR, 'manifest.json'),
        JSON.stringify(buildExtensionManifest(), null, 2) + '\n',
        'utf8'
    );
    fs.copyFileSync(path.join(EXT_SRC_DIR, 'popup.html'), path.join(EXT_DIST_DIR, 'popup.html'));
    fs.copyFileSync(path.join(EXT_SRC_DIR, 'popup.js'), path.join(EXT_DIST_DIR, 'popup.js'));

    for (const size of [16, 48, 128]) {
        fs.writeFileSync(path.join(EXT_ICONS_DIR, `icon${size}.png`), generateIconPng(size));
    }

    console.log(`Built MV3 extension -> ${path.relative(ROOT_DIR, EXT_DIST_DIR)}/`);
}

main();
