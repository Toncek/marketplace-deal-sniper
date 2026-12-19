/**
 * Universal custom regex compiler, weighted target parser, and trimmed-median
 * market pricing utilities.
 */

import { B_L, B_R } from './text.js';

const RAW_REGEX_SYNTAX_RE = /\\|\.\*|\(\?:|\(\?=|\(\?!|[\[\]^$|{+?]/;
const REGEX_LITERAL_RE = /^\/([\s\S]*)\/([a-z]*)$/i;
const ASCII_TERM_RE = /^[\x20-\x7E]+$/;

function escapeRegexLiteral(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Compile user-supplied filter input into a safe RegExp.
 *
 * Supports:
 * - Empty/whitespace strings -> `{ regex: null, error: null, terms: [] }`
 * - `/pattern/flags` regex literals (enforcing `i`, stripping `g`/`y` unless `options.global`)
 * - Raw regex syntax (detected via regex metacharacters/escapes)
 * - Comma- or newline-separated keyword lists (escaped, whitespace-flexible, ASCII-bounded)
 *
 * @param {string|RegExp|null|undefined} raw
 * @param {{ global?: boolean }} [options={}]
 * @returns {{ regex: RegExp|null, error: string|null, terms: string[] }}
 */
export function compileUserPattern(raw, options = {}) {
  if (raw instanceof RegExp) {
    try {
      let flags = raw.flags || '';
      flags = options.global
        ? (flags.includes('g') ? flags : `${flags}g`).replace(/y/g, '')
        : flags.replace(/[gy]/g, '');
      if (!flags.includes('i')) flags += 'i';
      flags = [...new Set(flags.split(''))].join('');
      return {
        regex: new RegExp(raw.source, flags),
        error: null,
        terms: raw.source ? [raw.source] : [],
      };
    } catch (err) {
      return { regex: null, error: err?.message || 'Invalid regular expression', terms: [] };
    }
  }

  if (raw == null || typeof raw !== 'string') {
    return { regex: null, error: null, terms: [] };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { regex: null, error: null, terms: [] };
  }

  // 1. `/pattern/flags` literal syntax
  if (trimmed.startsWith('/')) {
    const literalMatch = trimmed.match(REGEX_LITERAL_RE);
    if (literalMatch) {
      const body = literalMatch[1];
      if (!body) {
        return { regex: null, error: null, terms: [] };
      }
      let flags = literalMatch[2] || '';
      if (options.global) {
        flags = flags.replace(/y/g, '');
        if (!flags.includes('g')) flags += 'g';
      } else {
        flags = flags.replace(/[gy]/g, '');
      }
      if (!flags.includes('i')) flags += 'i';
      flags = [...new Set(flags.split(''))].join('');

      try {
        return {
          regex: new RegExp(body, flags),
          error: null,
          terms: [trimmed],
        };
      } catch (err) {
        return { regex: null, error: err?.message || 'Invalid regular expression', terms: [] };
      }
    }
  }

  const baseFlags = options.global ? 'gi' : 'i';

  // 2. Raw regex syntax
  if (RAW_REGEX_SYNTAX_RE.test(trimmed)) {
    try {
      return {
        regex: new RegExp(trimmed, baseFlags),
        error: null,
        terms: [trimmed],
      };
    } catch (err) {
      return { regex: null, error: err?.message || 'Invalid regular expression', terms: [] };
    }
  }

  // 3. Comma- or newline-separated keywords
  const terms = trimmed
    .split(/[,\r\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (terms.length === 0) {
    return { regex: null, error: null, terms: [] };
  }

  const parts = terms.map((term) => {
    const escaped = escapeRegexLiteral(term).replace(/\s+/g, '\\s+');
    return ASCII_TERM_RE.test(term) ? `${B_L}${escaped}${B_R}` : escaped;
  });

  try {
    const source = parts.length === 1 ? parts[0] : `(?:${parts.join('|')})`;
    return {
      regex: new RegExp(source, baseFlags),
      error: null,
      terms,
    };
  } catch (err) {
    return { regex: null, error: err?.message || 'Invalid regular expression', terms: [] };
  }
}

function parseTargetFairPrice(rawPrice) {
  if (!rawPrice) return null;
  const cleaned = String(rawPrice)
    .trim()
    .replace(/[฿$,\s]|บาท|baht|thb/gi, '');
  if (!cleaned || /^auto$/i.test(cleaned)) return null;

  if (/^\d+(?:\.\d+)?k$/i.test(cleaned)) {
    const val = Number.parseFloat(cleaned.slice(0, -1)) * 1000;
    return Number.isFinite(val) && val > 0 ? Math.round(val) : null;
  }

  if (/^\d+(?:\.\d+)?$/.test(cleaned)) {
    const val = Number.parseFloat(cleaned);
    return Number.isFinite(val) && val > 0 ? Math.round(val) : null;
  }

  return null;
}

/**
 * Parse multiline target definitions (`pattern => fairPrice` or plain `pattern` lines).
 *
 * @param {string|null|undefined} raw
 * @returns {Array<{ id: string, label: string, regex: RegExp|null, fairPrice: number|null, error: string|null }>}
 */
export function parseWeightedTargets(raw) {
  if (!raw || typeof raw !== 'string') return [];

  const lines = raw.split(/\r?\n/);
  const targets = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    let patternPart = trimmed;
    let fairPrice = null;

    const arrowIdx = trimmed.lastIndexOf('=>');
    if (arrowIdx !== -1) {
      patternPart = trimmed.slice(0, arrowIdx).trim();
      const pricePart = trimmed.slice(arrowIdx + 2).trim();
      fairPrice = parseTargetFairPrice(pricePart);
    }

    if (!patternPart) continue;

    const compiled = compileUserPattern(patternPart);
    const slug =
      patternPart
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32) || 'rule';

    targets.push({
      id: `target_${targets.length + 1}_${slug}`,
      label: patternPart,
      regex: compiled.regex,
      fairPrice,
      error: compiled.error,
    });
  }

  return targets;
}

/**
 * Compute the 10%-trimmed median of positive finite prices (trimming applied when `len >= 6`).
 *
 * @param {Array<number>} prices
 * @returns {number|null}
 */
export function computeTrimmedMedian(prices) {
  if (!Array.isArray(prices) || prices.length === 0) return null;

  const sorted = prices
    .filter((p) => typeof p === 'number' && Number.isFinite(p) && p > 0)
    .sort((a, b) => a - b);

  const len = sorted.length;
  if (len === 0) return null;

  const trim = len >= 6 ? Math.floor(len * 0.1) : 0;
  const sliced = trim > 0 ? sorted.slice(trim, len - trim) : sorted;
  const n = sliced.length;
  if (n === 0) return null;

  const mid = Math.floor(n / 2);
  return n % 2 === 1 ? sliced[mid] : (sliced[mid - 1] + sliced[mid]) / 2;
}
