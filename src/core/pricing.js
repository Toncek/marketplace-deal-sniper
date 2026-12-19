/**
 * Price parsing, SKU bait-range detection, placeholder filtering,
 * and effective price resolution across marketplace listings.
 */

const CURRENCY_PREFIX = '(?:฿|THB|USD|SGD|EUR|GBP|RM|PHP|₱|Rp|₫|₩|¥|NT\\$|\\$|€|£)';
const CURRENCY_SUFFIX = '(?:บาท|บ\\.|baht|thb|฿|\\.-)';
const NUM_BODY = '\\d{1,3}(?:,\\d{3})*(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?';

/**
 * Regex source string matching a single currency-tagged price token
 * (e.g., `฿18,900`, `THB 15.5k`, `18,900 บาท`, `18,900.-`, `$599`).
 */
export const CURRENCY_PRICE_TOKEN =
  `(?:${CURRENCY_PREFIX}\\s*(?:${NUM_BODY})(?:\\s*k)?|(?:${NUM_BODY})(?:\\s*k)?\\s*${CURRENCY_SUFFIX})`;

/**
 * Regex matching a pure price line (single price, strikethrough old+new pair,
 * price range, or "Free"/"ฟรี") so feed scrapers do not mistake titles for prices.
 */
export const PRICE_LINE_RE = new RegExp(
  `^\\s*(?:${CURRENCY_PRICE_TOKEN}(?:\\s*(?:-|–|—|~|ถึง|to)?\\s*${CURRENCY_PRICE_TOKEN})?|ฟรี|free)\\s*$`,
  'i'
);

/**
 * Regex matching the first inline price expression (currency-tagged or preceded
 * by a Thai/English sale cue) inside listing title or description text.
 */
export const FIRST_PRICE_RE = new RegExp(
  `(?:(?:ราคา|ขาย(?:ที่|แค่)?|ปล่อย(?:ที่)?|ส่งต่อ|ลดเหลือ|เหลือ|พิเศษ|ค่าตัว|เปิดราคา|price|asking|sell(?:ing)?\\s*(?:for|at)?|only)\\s*[:：\\-]?\\s*(?:${CURRENCY_PREFIX}\\s*)?(?:${NUM_BODY})(?:\\s*k)?(?:\\s*${CURRENCY_SUFFIX})?|${CURRENCY_PRICE_TOKEN})`,
  'i'
);

const PRICE_RANGE_RE = new RegExp(
  `(?:(${CURRENCY_PREFIX})\\s*)?((?:${NUM_BODY})(?:\\s*k)?)\\s*(?:-|–|—|~|ถึง|to)\\s*(?:(${CURRENCY_PREFIX})\\s*)?((?:${NUM_BODY})(?:\\s*k)?)\\s*(${CURRENCY_SUFFIX})?`,
  'i'
);

const INSTALLMENT_CONTEXT_RE =
  /(?:ผ่อน|ดาวน์|งวดละ|ต่องวด|\/เดือน|ต่อเดือน|\/mo\b|\/month\b|per\s+month|installment|down\s*payment)/i;

const SEQUENTIAL_PLACEHOLDERS = new Set([
  '123',
  '1234',
  '12345',
  '123456',
  '1234567',
  '12345678',
  '123456789',
  '54321',
  '654321',
  '98765',
  '987654',
  '9876543',
]);

/**
 * Parse a price value or string (supporting commas, `.-`, and `k` suffix) into a finite number.
 *
 * @param {number|string|null|undefined} raw
 * @returns {number|null}
 */
export function parsePriceNumber(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  if (raw == null) return null;

  let str = String(raw).trim();
  if (!str) return null;

  str = str.replace(/\.-\s*$/, '');

  const match = str.match(/(\d[\d,]*(?:\.\d{1,2})?)\s*([kK])?/);
  if (!match) return null;

  const numeric = Number.parseFloat(match[1].replace(/,/g, ''));
  if (!Number.isFinite(numeric) || numeric < 0) return null;

  const multiplier = match[2] ? 1000 : 1;
  return numeric * multiplier;
}

/**
 * Detect a price range (such as Shopee/Lazada SKU-bait `฿199 - ฿18,900`) and
 * flag whether it exhibits bait-range characteristics.
 *
 * @param {string|null|undefined} raw
 * @returns {{ min: number, max: number, isBaitRange: boolean, raw: string } | null}
 */
export function parsePriceRange(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const m = PRICE_RANGE_RE.exec(raw);
  if (!m) return null;

  const hasCurrency = Boolean(m[1] || m[3] || m[5]);
  if (!hasCurrency) return null;

  const min = parsePriceNumber(m[2]);
  const max = parsePriceNumber(m[4]);
  if (min == null || max == null || max <= min) return null;

  const isBaitRange = min > 0 && max >= min * 2.8 && (max - min) >= 1500;
  return {
    min,
    max,
    isBaitRange,
    raw: m[0].trim(),
  };
}

/**
 * Return true if `price` appears to be a missing, dummy, or placeholder price
 * (e.g., `< minPlausible`, `>= 888888`, `5555`, `9999`, `1234`, `12345`, `123456`, `54321`).
 *
 * @param {number|string|null|undefined} price
 * @param {number|{ minPlausible?: number }} [minPlausibleOrOpts=100]
 * @returns {boolean}
 */
export function isPlaceholderPrice(price, minPlausibleOrOpts = 100) {
  const minPlausible =
    typeof minPlausibleOrOpts === 'object' && minPlausibleOrOpts !== null
      ? (minPlausibleOrOpts.minPlausible ?? 100)
      : minPlausibleOrOpts;

  const num = typeof price === 'number' ? price : parsePriceNumber(price);
  if (num == null || !Number.isFinite(num) || num <= 0) return true;
  if (num < minPlausible) return true;
  if (num >= 888888) return true;

  const intStr = String(Math.round(num));
  if (/^(\d)\1{3,}$/.test(intStr)) return true;
  if (SEQUENTIAL_PLACEHOLDERS.has(intStr)) return true;

  return false;
}

/**
 * Extract plausible non-installment numeric prices from listing text.
 *
 * @param {string} text
 * @param {{ minPlausible?: number, maxPlausible?: number, includePlaceholders?: boolean }} [options]
 * @returns {number[]}
 */
export function extractPricesFromText(text, options = {}) {
  if (!text) return [];
  const minPlausible = options.minPlausible ?? 100;
  const maxPlausible = options.maxPlausible ?? 888888;
  const includePlaceholders = options.includePlaceholders ?? false;

  const str = String(text);
  const globalRe = new RegExp(FIRST_PRICE_RE.source, 'gi');
  const results = [];
  const seen = new Set();

  let m;
  while ((m = globalRe.exec(str)) !== null) {
    const ctxStart = Math.max(0, m.index - 24);
    const ctxEnd = Math.min(str.length, m.index + m[0].length + 24);
    const localCtx = str.slice(ctxStart, ctxEnd);
    if (INSTALLMENT_CONTEXT_RE.test(localCtx)) continue;

    if (/\b[48]\s*k\b/i.test(m[0]) && !new RegExp(`${CURRENCY_PREFIX}|${CURRENCY_SUFFIX}`, 'i').test(m[0])) {
      continue;
    }

    const parsed = parsePriceNumber(m[0]);
    if (parsed == null) continue;
    if (!includePlaceholders && (isPlaceholderPrice(parsed, minPlausible) || parsed > maxPlausible)) {
      continue;
    }
    if (!seen.has(parsed)) {
      seen.add(parsed);
      results.push(parsed);
    }
  }

  return results;
}

/**
 * Resolve the most reliable effective price for a listing candidate, handling
 * SKU bait ranges, placeholder listed prices (`฿1`, `฿1,234`, `฿999,999`),
 * and fallback extraction from title/description text.
 *
 * @param {object} candidate
 * @param {{ minPlausible?: number, maxPlausible?: number }} [options]
 * @returns {{
 *   price: number|null,
 *   effectivePrice: number|null,
 *   listedPrice: number|null,
 *   source: 'listed'|'text'|'range'|'bait-range'|'none',
 *   isPlaceholder: boolean,
 *   isBaitRange: boolean,
 *   replacedPlaceholder: boolean,
 *   priceRange: { min: number, max: number, isBaitRange: boolean, raw: string } | null,
 *   extractedPrices: number[],
 * }}
 */
export function resolveEffectivePrice(candidate, options = {}) {
  const minPlausible = options.minPlausible ?? 100;
  const maxPlausible = options.maxPlausible ?? 888888;
  const item = candidate || {};

  const priceText =
    item.priceText ??
    item.rawPriceText ??
    (typeof item.price === 'string' ? item.price : '');
  const bodyText = [item.title, item.description, item.bodyText].filter(Boolean).join('\n');

  let priceRange =
    parsePriceRange(String(priceText || '')) ||
    parsePriceRange(String(item.title || ''));

  const listedRaw =
    item.priceValue ??
    item.priceAmount ??
    (typeof item.price === 'number' ? item.price : parsePriceNumber(priceText));
  const listedPrice = parsePriceNumber(listedRaw);

  // Support adapters (e.g. Shopee/Lazada) that pre-attach `isBaitRange` and `priceMax`.
  if (
    !priceRange &&
    item.isBaitRange &&
    listedPrice != null &&
    typeof item.priceMax === 'number' &&
    item.priceMax > listedPrice
  ) {
    priceRange = {
      min: listedPrice,
      max: item.priceMax,
      isBaitRange: true,
      raw: String(priceText || `${listedPrice} - ${item.priceMax}`),
    };
  }

  const extractedPrices = extractPricesFromText(bodyText, { minPlausible, maxPlausible });

  if (priceRange && priceRange.isBaitRange) {
    const upperValid =
      !isPlaceholderPrice(priceRange.max, minPlausible) && priceRange.max <= maxPlausible;
    const effective = upperValid ? priceRange.max : null;
    return {
      price: effective,
      effectivePrice: effective,
      listedPrice,
      source: 'bait-range',
      isPlaceholder: listedPrice != null ? isPlaceholderPrice(listedPrice, minPlausible) : false,
      isBaitRange: true,
      replacedPlaceholder: false,
      priceRange,
      extractedPrices,
    };
  }

  if (priceRange && !isPlaceholderPrice(priceRange.min, minPlausible) && priceRange.min <= maxPlausible) {
    return {
      price: priceRange.min,
      effectivePrice: priceRange.min,
      listedPrice,
      source: 'range',
      isPlaceholder: false,
      isBaitRange: false,
      replacedPlaceholder: false,
      priceRange,
      extractedPrices,
    };
  }

  const listedIsPlaceholder = isPlaceholderPrice(listedPrice, minPlausible);
  if (listedPrice != null && !listedIsPlaceholder && listedPrice <= maxPlausible) {
    return {
      price: listedPrice,
      effectivePrice: listedPrice,
      listedPrice,
      source: 'listed',
      isPlaceholder: false,
      isBaitRange: false,
      replacedPlaceholder: false,
      priceRange,
      extractedPrices,
    };
  }

  if (extractedPrices.length > 0) {
    const fallback = extractedPrices[0];
    return {
      price: fallback,
      effectivePrice: fallback,
      listedPrice,
      source: 'text',
      isPlaceholder: listedIsPlaceholder,
      isBaitRange: false,
      replacedPlaceholder: listedPrice != null && listedIsPlaceholder,
      priceRange,
      extractedPrices,
    };
  }

  return {
    price: null,
    effectivePrice: null,
    listedPrice,
    source: 'none',
    isPlaceholder: listedIsPlaceholder,
    isBaitRange: Boolean(item.isBaitRange),
    replacedPlaceholder: false,
    priceRange,
    extractedPrices,
  };
}
