/**
 * Text normalization, boundary-safe regex helpers, negation detection,
 * and HTML/JSON unescaping utilities for marketplace listings.
 */

/** Left ASCII-alphanumeric word boundary (safe next to Thai, CJK, and `+`). */
export const B_L = '(?<![a-z0-9])';

/** Right ASCII-alphanumeric word boundary (safe next to Thai, CJK, and `+`). */
export const B_R = '(?![a-z0-9])';

/**
 * Wrap a regex pattern string (or RegExp) with ASCII-only boundaries.
 *
 * @param {string|RegExp} inner
 * @param {string} [flags='i']
 * @returns {RegExp}
 */
export function wb(inner, flags = 'i') {
  const source = inner instanceof RegExp ? inner.source : String(inner);
  return new RegExp(`${B_L}(?:${source})${B_R}`, flags);
}

const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
const DASH_RE = /[\u2010-\u2015\u2212]/g;
const SPACE_LIKE_RE = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;

/**
 * Normalize raw listing text for matching while preserving Thai Sara Am (`ำ`).
 *
 * @param {string} raw
 * @returns {string}
 */
export function normalizeText(raw) {
  if (raw == null) return '';
  const str = String(raw)
    .replace(ZERO_WIDTH_RE, '')
    .replace(SPACE_LIKE_RE, ' ')
    .replace(DASH_RE, '-')
    .normalize('NFKC')
    // NFKC decomposes Thai Sara Am (U+0E33) into Nikhahit + Sara Aa; restore it.
    .replace(/\u0E4D([\u0E48-\u0E4B]?)\u0E32/g, '$1\u0E33')
    .replace(/([\u0E48-\u0E4B])\u0E4D\u0E32/g, '$1\u0E33')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return str;
}

/**
 * Strip trailing spam hashtag footer blocks from marketplace descriptions.
 *
 * @param {string} text
 * @returns {string}
 */
export function stripHashtagFooter(text) {
  if (!text) return '';
  const lines = String(text).split(/\r?\n/);

  // Drop trailing lines that are purely hashtags or hashtag-dense spam (>= 3 tags).
  while (lines.length > 0) {
    const tail = lines[lines.length - 1].trim();
    if (!tail) {
      lines.pop();
      continue;
    }
    const tags = tail.match(/#[^\s#]+/g) || [];
    const withoutTags = tail.replace(/#[^\s#]+/g, '').trim();
    if (tags.length >= 3 || (tags.length >= 1 && withoutTags.length === 0)) {
      lines.pop();
    } else {
      break;
    }
  }

  let joined = lines.join('\n');
  // Also strip inline trailing runs of 2+ hashtags at the end of single-line text.
  joined = joined.replace(/(?:\s+#[^\s#]+){2,}\s*$/u, '');
  return joined.trim();
}

const COMPARISON_CLAUSE_RE = new RegExp(
  [
    // English comparison / compatibility / upgrade phrases
    `${B_L}(?:better|faster|stronger|cheaper|similar|comparable|equivalent)\\s+(?:than|to)\\s+[^,.;\\n|()]+`,
    `${B_L}(?:compared\\s+to|vs\\.?|versus|upgraded\\s+from|switched\\s+from|replaced)\\s+[^,.;\\n|()]+`,
    // Thai comparison / upgrade phrases
    `(?:แรงกว่า|ดีกว่า|คุ้มกว่า|ถูกกว่า|เทียบเท่า|เหมือน|คล้าย|แทน|อัปเกรดจาก|อัพเกรดจาก|เปลี่ยนจาก)\\s*[^,.;\\n|()]+`,
  ].join('|'),
  'gi'
);

/**
 * Remove comparison/upgrade clauses (e.g., "better than RTX 3060") to prevent
 * unrelated models mentioned as benchmarks from triggering matches.
 *
 * @param {string} text
 * @returns {string}
 */
export function stripComparisonClauses(text) {
  if (!text) return '';
  return String(text).replace(COMPARISON_CLAUSE_RE, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Return true if two strings have Levenshtein edit distance <= 1.
 * Runs in O(n) time without matrix allocation.
 *
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function levenshtein1(a, b) {
  const s1 = String(a ?? '').toLowerCase();
  const s2 = String(b ?? '').toLowerCase();
  const len1 = s1.length;
  const len2 = s2.length;

  if (Math.abs(len1 - len2) > 1) return false;
  if (s1 === s2) return true;

  let i = 0;
  let j = 0;
  let edits = 0;

  while (i < len1 && j < len2) {
    if (s1[i] === s2[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;

    if (len1 > len2) {
      i += 1;
    } else if (len2 > len1) {
      j += 1;
    } else {
      i += 1;
      j += 1;
    }
  }

  if (i < len1 || j < len2) {
    edits += 1;
  }
  return edits <= 1;
}

const CLAUSE_BREAK_RE = /[,.;!\?\n\r|()\[\]\/]|(?<![a-z0-9])(?:but|and|with|plus|except)(?![a-z0-9])|แต่|และ|กับ|พร้อม|มีแค่|มีเพียง|ตำหนิ(?:คือ|มี)?|ส่วนที่เสีย/gi;
const THAI_NEGATION_WORDS =
  'ไม่เคย|ไม่ใช่(?:เครื่อง|ตัว|การ์ด)?|ไม่เอา|ไม่ได้|ไม่ติด|ไม่เป็น|ไม่มี(?:ตำหนิ|รอย)?|ไม่รวม|ไม่รับ|งด|ยกเว้น|นอกจาก|ห้าม|ไร้|ปราศจาก|ไม่';
const NEGATION_CUE_RE = new RegExp(
  `(?:${B_L}(?:not|no|without|except|excluding|unlike|never|instead\\s+of|rather\\s+than|non-?|isn['’]?t|aren['’]?t|don['’]?t|doesn['’]?t|won['’]?t)${B_R}|${THAI_NEGATION_WORDS})(?:\\s*(?:มี|เกิด|พบ|อาการ))?\\s*$`,
  'i'
);
const NEGATION_PREFIX_RE = new RegExp(
  `^(?:${B_L}(?:not|no|without|except|excluding|unlike|never|instead\\s+of|rather\\s+than|non-?|isn['’]?t|aren['’]?t|don['’]?t|doesn['’]?t|won['’]?t)${B_R}|${THAI_NEGATION_WORDS})`,
  'i'
);

/**
 * Determine whether a match starting at `index` in `text` is negated within
 * the same clause (e.g., "not RTX 4070", "ไม่ใช่ iPhone 15").
 *
 * @param {string} text
 * @param {number} index
 * @returns {boolean}
 */
export function isNegatedAt(text, index) {
  if (!text || typeof index !== 'number' || index <= 0) return false;
  const windowStart = Math.max(0, index - 40);
  let prefix = String(text).slice(windowStart, index);

  // Respect clause boundaries so "no box, iPhone 15" does not negate "iPhone 15".
  let lastBreakEnd = 0;
  CLAUSE_BREAK_RE.lastIndex = 0;
  let m;
  while ((m = CLAUSE_BREAK_RE.exec(prefix)) !== null) {
    lastBreakEnd = m.index + m[0].length;
  }
  prefix = prefix.slice(lastBreakEnd).trimStart();
  if (!prefix) return false;

  if (NEGATION_CUE_RE.test(prefix)) return true;

  // Also detect negation followed by 1-2 short filler words (e.g. "not the iPhone 15").
  const words = prefix.trim().split(/\s+/);
  if (words.length <= 3 && NEGATION_PREFIX_RE.test(words[0])) {
    return true;
  }
  return false;
}

/**
 * Check if a single regex match (RegExpExecArray, index number, or RegExp)
 * is negated in `text`.
 *
 * @param {string} text
 * @param {RegExpExecArray|number|RegExp} match
 * @returns {boolean}
 */
export function isNegatedMatch(text, match) {
  if (text == null || match == null) return false;
  if (typeof match === 'number') {
    return isNegatedAt(text, match);
  }
  if (typeof match.index === 'number') {
    return isNegatedAt(text, match.index);
  }
  if (match instanceof RegExp) {
    const re = new RegExp(match.source, match.flags.replace(/g/g, ''));
    const exec = re.exec(String(text));
    return exec ? isNegatedAt(text, exec.index) : false;
  }
  return false;
}

/**
 * Return true if `pattern` has at least one match in `text` that is NOT negated.
 *
 * @param {string} text
 * @param {RegExp|string} pattern
 * @returns {boolean}
 */
export function hasUnnegatedPattern(text, pattern) {
  if (!text || !pattern) return false;
  const source = pattern instanceof RegExp ? pattern.source : String(pattern);
  const baseFlags = pattern instanceof RegExp ? pattern.flags : 'i';
  const flags = baseFlags.includes('g') ? baseFlags : `${baseFlags}g`;
  const re = new RegExp(source, flags);
  const str = String(text);

  let m;
  while ((m = re.exec(str)) !== null) {
    if (!isNegatedAt(str, m.index)) {
      return true;
    }
    if (m[0].length === 0) {
      re.lastIndex += 1;
    }
  }
  return false;
}

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  hellip: '...',
  trade: '™',
  reg: '®',
  copy: '©',
  baht: '฿',
};

/**
 * Decode standard named, decimal, and hex HTML entities.
 *
 * @param {string} str
 * @returns {string}
 */
export function decodeHtmlEntities(str) {
  if (str == null) return '';
  return String(str).replace(
    /&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi,
    (full, entity) => {
      const lower = entity.toLowerCase();
      if (lower.startsWith('#x')) {
        const cp = Number.parseInt(lower.slice(2), 16);
        return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
      }
      if (lower.startsWith('#')) {
        const cp = Number.parseInt(lower.slice(1), 10);
        return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
      }
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, lower)
        ? NAMED_ENTITIES[lower]
        : full;
    }
  );
}

const META_TAG_RE = /<meta\b([^>]*?)>/gi;
const ATTR_RE = /([a-zA-Z_:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;

/**
 * Extract `<meta>` tag content regardless of attribute ordering or quote style.
 *
 * @param {string} html
 * @param {string|string[]} keys - Meta `property`, `name`, `itemprop`, or `http-equiv` value(s).
 * @returns {string|null}
 */
export function extractMetaContent(html, keys) {
  if (!html || !keys) return null;
  const targets = new Set(
    (Array.isArray(keys) ? keys : [keys]).map((k) => String(k).toLowerCase())
  );

  META_TAG_RE.lastIndex = 0;
  let tagMatch;
  while ((tagMatch = META_TAG_RE.exec(html)) !== null) {
    const attrsText = tagMatch[1];
    const attrs = {};
    ATTR_RE.lastIndex = 0;
    let attrMatch;
    while ((attrMatch = ATTR_RE.exec(attrsText)) !== null) {
      const key = attrMatch[1].toLowerCase();
      const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
      attrs[key] = val;
    }

    const metaKey = (
      attrs.property ||
      attrs.name ||
      attrs.itemprop ||
      attrs['http-equiv'] ||
      ''
    ).toLowerCase();

    if (metaKey && targets.has(metaKey) && typeof attrs.content === 'string') {
      return decodeHtmlEntities(attrs.content);
    }
  }
  return null;
}

/**
 * Safely unescape JSON string literal contents (including `\uXXXX` escapes)
 * without throwing on malformed escape sequences.
 *
 * @param {string} str
 * @returns {string}
 */
export function safeJsonStringUnescape(str) {
  if (str == null) return '';
  const raw = String(str);
  try {
    // Fast path for valid JSON string bodies (escaped quotes/control chars).
    if (!/[\u0000-\u001F]/.test(raw)) {
      return JSON.parse(`"${raw.replace(/(?<!\\)"/g, '\\"')}"`);
    }
  } catch {
    // Fall through to resilient character-by-character unescaping.
  }

  return raw.replace(
    /\\(u[0-9a-fA-F]{4}|["\\/bfnrt]|.)/g,
    (_, seq) => {
      switch (seq[0]) {
        case '"':
        case '\\':
        case '/':
          return seq[0];
        case 'b':
          return '\b';
        case 'f':
          return '\f';
        case 'n':
          return '\n';
        case 'r':
          return '\r';
        case 't':
          return '\t';
        case 'u':
          if (seq.length === 5) {
            const code = Number.parseInt(seq.slice(1), 16);
            if (!Number.isNaN(code)) return String.fromCharCode(code);
          }
          return `\\${seq}`;
        default:
          return seq;
      }
    }
  );
}

/**
 * Format an enum identifier (SNAKE_CASE, kebab-case, camelCase) into a readable label,
 * or look it up in an optional label map.
 *
 * @param {string} value
 * @param {Record<string, string>} [labels]
 * @returns {string}
 */
export function formatEnum(value, labels) {
  if (value == null) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  if (labels && Object.prototype.hasOwnProperty.call(labels, raw)) {
    return labels[raw];
  }
  return raw
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
