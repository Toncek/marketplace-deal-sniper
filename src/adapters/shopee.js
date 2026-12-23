import {
    normalizeText,
    extractMetaContent,
} from '../core/text.js';
import {
    PRICE_LINE_RE,
    parsePriceNumber,
    parsePriceRange,
} from '../core/pricing.js';

const SHOPEE_HOST_RE = /(?:^|\.)shopee\.(?:co\.th|sg|com\.my|ph|vn|co\.id|tw|com\.br)$/i;
const SHOPEE_PDP_PATH_RE = /(?:-i\.\d+\.\d+|\/product\/\d+\/\d+)/i;
const ITEM_SLUG_ID_RE = /-i\.(\d+)\.(\d+)/i;
const ITEM_PROD_ID_RE = /\/product\/(\d+)\/(\d+)/i;

const MALL_RE = /(?:\bshopee\s*mall\b|\bmall\b)/i;
const PREFERRED_RE = /(?:\bpreferred\+?\b|ร้านแนะนำ)/i;
const OVERSEAS_RE = /(?:\boverseas\b|ส่งจากต่างประเทศ|ต่างประเทศ|จีน|\bchina\b)/i;
const SOLD_RE = /(?:ขายแล้ว\s*([\d.,]+)\s*(พัน|หมื่น|แสน|ล้าน|[km])?\+?|([\d.,]+)\s*(k|m|พัน|หมื่น|rb|jt)?\+?\s*(?:sold|terjual|đã bán))/i;
const RATING_RE = /(?:^|\s)([0-4](?:\.\d)|5(?:\.0))(?:\s|$|\/5)/;
const NOISE_LINE_RE = /^(?:mall|shopee\s*mall|preferred\+?|ร้านแนะนำ|ขายแล้ว.*|[\d.,]+[km]?\+?\s*sold|-\d+%|โค้ดลด.*|ส่งฟรี.*|flash\s*sale)$/i;
const PRICE_CANDIDATE_RE = /(?:[฿$€£₫₱]|RM|Rp|NT\$|THB|USD)\s*\d[\d,.]*|\d[\d,.]*\s*(?:บาท|฿)/i;
const INLINE_BAHT_RE = /฿\s*[\d,]+(?:\.\d{1,2})?(?:\s*[-–~]\s*฿?\s*[\d,]+(?:\.\d{1,2})?)?/;
const VOUCHER_PHRASE_RE = /(?:รับ)?โค้ดส่วนลด\s*฿[\d,]+/gi;
const DISCOUNT_PHRASE_RE = /ส่วนลด\s*฿[\d,]+/gi;
const COMPACT_SOLD_RE = /^\s*([\d.,]+)\s*(พัน|หมื่น|แสน|ล้าน|[km]|rb|jt)?\s*\+?\s*$/i;

const SHOPEE_SEARCH_API_RE = /\/api\/v4\/(?:search\/search_items|recommend\/)/i;
const SHOPEE_PDP_API_RE = /\/api\/v(?:4\/(?:pdp\/get_pc|item\/get)|2\/item\/get)/i;
const SHOPEE_HOOK_KEY = '__mdsShopeeNetworkHook';

export const interceptedSearchMap = new Map();
export const interceptedPdpMap = new Map();
const xhrUrlMap = new WeakMap();

const NON_VARIATION_LABEL_RE = /^(?:close|share|like|chat|cart|add\s+to\s+cart|buy\s+now|back|next|prev(?:ious)?|increase|decrease|search|เพิ่มไปยังรถเข็น|ซื้อสินค้า|พูดคุย|ถูกใจ|แชร์|ถัดไป|ก่อนหน้า)$/i;

function getOrigin(doc) {
    if (doc && doc.location && doc.location.origin) return doc.location.origin;
    if (typeof location !== 'undefined' && location.origin) return location.origin;
    return 'https://shopee.co.th';
}

function resolveUrl(href, origin) {
    if (!href) return origin;
    try {
        return new URL(href, origin).href;
    } catch {
        return href;
    }
}

function getItemId(href) {
    if (!href) return null;
    const str = String(href);
    const m1 = str.match(ITEM_SLUG_ID_RE);
    if (m1) return `${m1[1]}_${m1[2]}`;
    const m2 = str.match(ITEM_PROD_ID_RE);
    if (m2) return `${m2[1]}_${m2[2]}`;
    return null;
}

function getItemUrl(id, origin) {
    const base = origin || getOrigin();
    const parts = String(id || '').split('_');
    if (parts.length === 2 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
        return `${base}/product/${parts[0]}/${parts[1]}`;
    }
    return `${base}/product/${encodeURIComponent(String(id || ''))}`;
}

function hasMultipleDistinctItems(container) {
    const links = container.querySelectorAll('a[href*="-i."], a[href*="/product/"]');
    let firstId = null;
    for (let i = 0; i < links.length; i++) {
        const id = getItemId(links[i].getAttribute('href'));
        if (!id) continue;
        if (firstId === null) firstId = id;
        else if (id !== firstId) return true;
    }
    return false;
}

function findCardContainer(anchor, root) {
    let cur = anchor;
    let steps = 0;
    while (cur && cur !== root && steps < 8) {
        if (cur.matches && cur.matches('[data-sqe="item"], .shopee-search-item-result__item')) {
            return cur;
        }
        const p = cur.parentElement;
        if (!p || p === root) break;
        if (hasMultipleDistinctItems(p)) return cur;
        if (p.tagName === 'UL' || p.tagName === 'SECTION') return cur;
        cur = p;
        steps++;
    }
    return cur || anchor;
}

function parseSoldCount(text) {
    if (!text) return null;
    const m = String(text).match(SOLD_RE);
    if (!m) return null;
    const rawNum = m[1] || m[3];
    const unit = (m[2] || m[4] || '').toLowerCase();
    if (!rawNum) return null;
    const num = parseFloat(rawNum.replace(/,/g, ''));
    if (!Number.isFinite(num)) return null;
    const multipliers = {
        k: 1000,
        rb: 1000,
        'พัน': 1000,
        'หมื่น': 10000,
        'แสน': 100000,
        m: 1000000,
        jt: 1000000,
        'ล้าน': 1000000,
    };
    return Math.round(num * (multipliers[unit] || 1));
}

function extractRating(card, rawText) {
    const ratingEl = card.querySelector('[data-sqe="rating"], [class*="rating" i]');
    const ratingSrc = ratingEl ? (ratingEl.innerText || ratingEl.textContent || '') : rawText;
    const m = String(ratingSrc).match(RATING_RE);
    if (!m) return null;
    const val = parseFloat(m[1]);
    return Number.isFinite(val) && val >= 0 && val <= 5 ? val : null;
}

function extractShopeeCardSignals(card, link, id, origin) {
    const rawText = card.innerText || card.textContent || '';
    const lines = rawText
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean);

    const badgeImgs = Array.from(card.querySelectorAll('img[alt]'))
        .map(img => (img.getAttribute('alt') || '').trim())
        .filter(Boolean);
    const combinedBadgeText = `${rawText} ${badgeImgs.join(' ')}`;

    const isOfficialMall = Boolean(card.querySelector('[data-sqe="mall"], [class*="official-shop" i], [class*="mall-badge" i]')) ||
        MALL_RE.test(combinedBadgeText);
    const isPreferredSeller = Boolean(card.querySelector('[data-sqe="preferred"], [class*="preferred" i]')) ||
        PREFERRED_RE.test(combinedBadgeText);
    const isOverseas = OVERSEAS_RE.test(combinedBadgeText);
    const rating = extractRating(card, rawText);

    const nameEl = card.querySelector('[data-sqe="name"]');
    const nonPriceLines = [];
    for (const line of lines) {
        if (PRICE_LINE_RE.test(line) || PRICE_CANDIDATE_RE.test(line)) continue;
        if (NOISE_LINE_RE.test(line)) continue;
        if (SOLD_RE.test(line) && line.length < 28) continue;
        nonPriceLines.push(line);
    }

    const linkAria = typeof link.getAttribute === 'function'
        ? (link.getAttribute('aria-label') || '').replace(/^View product:\s*/i, '').trim()
        : '';
    const groupEl = card.querySelector('[role="group"][aria-label]');
    const groupAria = groupEl && typeof groupEl.getAttribute === 'function'
        ? (groupEl.getAttribute('aria-label') || '').replace(/^Product card:\s*/i, '').trim()
        : '';
    const nameText = nameEl ? (nameEl.innerText || nameEl.textContent || '').trim() : '';
    const imgEl = card.querySelector('img[alt]:not([alt=""])');
    const imgAlt = imgEl ? (imgEl.getAttribute('alt') || '').trim() : '';

    const rawTitle = linkAria || groupAria || nameText || imgAlt || nonPriceLines[0] || '';
    const title = normalizeText(rawTitle || `Listing ${id}`) || `Listing ${id}`;

    let afterTitleText = rawText;
    if (rawTitle && rawText.includes(rawTitle)) {
        afterTitleText = rawText.replace(rawTitle, ' ');
    } else if (title && rawText.includes(title)) {
        afterTitleText = rawText.replace(title, ' ');
    }

    const cleanedAfterTitle = afterTitleText
        .replace(VOUCHER_PHRASE_RE, ' ')
        .replace(DISCOUNT_PHRASE_RE, ' ');

    const soldCount = parseSoldCount(afterTitleText);

    // Price extraction via explicit selector or inline currency price/range
    let priceText = '';
    let priceValue = null;
    let priceMax = null;
    let isBaitRange = false;

    const priceEl = card.querySelector('[data-sqe="price"]');
    if (priceEl) {
        priceText = (priceEl.innerText || priceEl.textContent || '').trim();
    }
    if (!priceText) {
        const inlineMatch = INLINE_BAHT_RE.exec(cleanedAfterTitle);
        if (inlineMatch) {
            priceText = inlineMatch[0].trim();
        }
    }
    if (!priceText) {
        const candidateMatch = PRICE_CANDIDATE_RE.exec(cleanedAfterTitle);
        if (candidateMatch) {
            priceText = candidateMatch[0].trim();
        }
    }
    if (!priceText) {
        const priceLine = lines.find(l => PRICE_LINE_RE.test(l) || PRICE_CANDIDATE_RE.test(l));
        if (priceLine) priceText = priceLine;
    }

    if (priceText) {
        const range = typeof parsePriceRange === 'function' ? parsePriceRange(priceText) : null;
        if (range && Number.isFinite(range.min)) {
            priceValue = range.min;
            priceMax = Number.isFinite(range.max) ? range.max : range.min;
            isBaitRange = Boolean(range.isBaitRange);
        } else {
            const pVal = parsePriceNumber(priceText);
            if (pVal !== null) {
                priceValue = pVal;
                priceMax = pVal;
            }
        }
    }

    const locEl = card.querySelector('[data-sqe="location"], [class*="location" i]');
    let locationStr = locEl ? (locEl.innerText || locEl.textContent || '').trim() : '';
    if (!locationStr && nonPriceLines.length > 1) {
        const candidateLoc = nonPriceLines[nonPriceLines.length - 1];
        if (candidateLoc && candidateLoc !== title && !RATING_RE.test(candidateLoc)) {
            locationStr = candidateLoc;
        }
    }
    if (!locationStr && isOverseas) locationStr = 'Overseas';

    const href = link.getAttribute('href') || '';
    return {
        id,
        url: resolveUrl(href, origin),
        title,
        price: priceText || 'N/A',
        priceValue,
        priceMax,
        isBaitRange,
        oldPriceValue: null,
        cardSold: false,
        location: locationStr,
        nonPriceLines: nonPriceLines.length ? nonPriceLines : [title],
        isOfficialMall,
        isPreferredSeller,
        isOverseas,
        soldCount,
        rating,
    };
}

function firstPositiveNumber(...values) {
    for (const v of values) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
    }
    for (const v of values) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
    }
    return null;
}

function normalizeShopeePrice(raw, strictGreater = true) {
    if (raw === null || raw === undefined || raw === '') return null;
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) return null;
    if (strictGreater) return num > 100000 ? num / 100000 : num;
    return num >= 100000 ? num / 100000 : num;
}

function normalizeTierVariations(rawTiers) {
    if (!Array.isArray(rawTiers)) return [];
    return rawTiers
        .filter((tv) => tv && typeof tv === 'object')
        .map((tv) => ({
            name: String(tv.name || '').trim(),
            options: Array.isArray(tv.options)
                ? tv.options.map((o) => String(o ?? '').trim()).filter(Boolean)
                : [],
        }))
        .filter((tv) => tv.name || tv.options.length > 0);
}

function parseApiRating(item, data) {
    const ratingObj = item && item.item_rating;
    const rawStar = (ratingObj && typeof ratingObj === 'object' ? ratingObj.rating_star : undefined) ??
        (data && data.product_review && data.product_review.rating_star) ??
        (item && (item.rating_star ?? item.rating));
    const star = Number(rawStar);
    if (!Number.isFinite(star) || star <= 0 || star > 5) return null;
    return Math.round(star * 100) / 100;
}

function parseApiSoldCount(item, data) {
    const candidates = [
        item && item.historical_sold,
        item && item.sold,
        item && item.item_card_display_sold_count && item.item_card_display_sold_count.historical_sold_count,
        data && data.product_review && data.product_review.sold_count_display,
        data && data.product_review && data.product_review.historical_sold,
    ];
    for (const c of candidates) {
        if (typeof c === 'number' && Number.isFinite(c) && c >= 0) return Math.round(c);
        if (typeof c === 'string' && c.trim()) {
            const parsed = parseSoldCount(c);
            if (parsed !== null) return parsed;
            const compact = c.match(COMPACT_SOLD_RE);
            if (compact) {
                const parsedCompact = parseSoldCount(`ขายแล้ว ${c.trim()}`);
                if (parsedCompact !== null) return parsedCompact;
            }
            const num = Number(c.replace(/,/g, ''));
            if (Number.isFinite(num) && num >= 0) return Math.round(num);
        }
    }
    return null;
}

function isBaitPriceRange(min, max) {
    return Boolean(
        min != null &&
        max != null &&
        min > 0 &&
        max >= min * 2.8 &&
        (max - min) >= 1500
    );
}

function collectSearchEntries(json) {
    const raw = [];
    if (!json || typeof json !== 'object') return raw;
    if (Array.isArray(json.items)) raw.push(...json.items);
    if (json.data && typeof json.data === 'object') {
        if (Array.isArray(json.data.items)) raw.push(...json.data.items);
        if (Array.isArray(json.data.units)) {
            for (const u of json.data.units) {
                if (u && typeof u === 'object') raw.push(u.item || (u.data && u.data.item) || u);
            }
        }
        if (Array.isArray(json.data.sections)) {
            for (const sec of json.data.sections) {
                if (!sec || typeof sec !== 'object') continue;
                if (sec.data && Array.isArray(sec.data.item)) raw.push(...sec.data.item);
                if (sec.data && Array.isArray(sec.data.items)) raw.push(...sec.data.items);
                if (Array.isArray(sec.items)) raw.push(...sec.items);
                if (Array.isArray(sec.units)) {
                    for (const u of sec.units) {
                        if (u && typeof u === 'object') raw.push(u.item || (u.data && u.data.item) || u);
                    }
                }
            }
        }
    }
    return raw;
}

export function parseSearchApiPayload(json, origin) {
    const entries = collectSearchEntries(json);
    const baseOrigin = origin || getOrigin();
    const out = [];
    const seen = new Set();

    for (const entry of entries) {
        if (!entry || typeof entry !== 'object') continue;
        const item = (entry.item_basic && typeof entry.item_basic === 'object')
            ? { ...entry, ...entry.item_basic }
            : entry;
        const shopid = item.shopid ?? entry.shopid ?? item.shop_id;
        const itemid = item.itemid ?? entry.itemid ?? item.item_id;
        if (!shopid || !itemid) continue;

        const id = `${shopid}_${itemid}`;
        if (seen.has(id)) continue;
        seen.add(id);

        const rawPrice = firstPositiveNumber(item.price, item.price_min, item.price_before_discount);
        const rawMin = firstPositiveNumber(item.price_min, rawPrice);
        const rawMax = firstPositiveNumber(item.price_max, rawMin);

        const priceValue = normalizeShopeePrice(rawPrice, true);
        const priceMin = normalizeShopeePrice(rawMin, true) ?? priceValue;
        let priceMax = normalizeShopeePrice(rawMax, true) ?? priceMin;
        if (priceMin != null && priceMax != null && priceMax < priceMin) {
            priceMax = priceMin;
        }

        const isBaitRange = isBaitPriceRange(priceMin, priceMax);
        const tierVariations = normalizeTierVariations(item.tier_variations);
        const hasVariations = tierVariations.some((tv) => tv.options.length > 0);

        const rawLocation = String(item.shop_location || item.location || '').trim();
        const isOfficialMall = Boolean(item.is_official_shop || item.show_official_shop_label);
        const isPreferredSeller = Boolean(
            item.shopee_verified ||
            item.is_preferred_plus_seller ||
            item.show_shopee_verified_label
        );
        const isOverseas = Boolean(
            item.cb_option === 1 ||
            item.is_overseas ||
            item.is_cross_border ||
            OVERSEAS_RE.test(rawLocation)
        );
        const location = rawLocation || (isOverseas ? 'Overseas' : '');
        const title = normalizeText(item.name || item.title || '') || `Listing ${id}`;

        out.push({
            id,
            url: getItemUrl(id, baseOrigin),
            title,
            priceValue,
            priceMin,
            priceMax,
            isBaitRange,
            soldCount: parseApiSoldCount(item),
            rating: parseApiRating(item),
            location,
            isOfficialMall,
            isPreferredSeller,
            isOverseas,
            tierVariations,
            hasVariations,
        });
    }

    return out;
}

export function parsePdpApiPayload(json, url) {
    if (!json || typeof json !== 'object') return null;
    const data = json.data && typeof json.data === 'object' ? json.data : json;
    const item = (data.item && typeof data.item === 'object')
        ? data.item
        : ((json.item && typeof json.item === 'object') ? json.item : data);
    const shop = (data.shop_detailed && typeof data.shop_detailed === 'object')
        ? data.shop_detailed
        : ((data.shop && typeof data.shop === 'object') ? data.shop : {});

    const shopid = item.shop_id ?? item.shopid ?? data.shop_id ?? data.shopid ?? shop.shop_id ?? shop.shopid;
    const itemid = item.item_id ?? item.itemid ?? data.item_id ?? data.itemid;
    let id = (shopid && itemid) ? `${shopid}_${itemid}` : getItemId(url);
    if (!id && url) {
        const sMatch = String(url).match(/[?&]shop_?id=(\d+)/i);
        const iMatch = String(url).match(/[?&]item_?id=(\d+)/i);
        if (sMatch && iMatch) id = `${sMatch[1]}_${iMatch[1]}`;
    }

    const title = normalizeText(item.title || item.name || '');
    const description = String(item.description || data.description || '').trim();
    if (!id && !title && !description) return null;

    const rawLocation = String(item.shop_location || shop.shop_location || shop.place || item.location || '').trim();
    const isOfficialMall = Boolean(item.is_official_shop || item.show_official_shop_label || shop.is_official_shop);
    const isPreferredSeller = Boolean(
        item.shopee_verified ||
        item.is_preferred_plus_seller ||
        item.show_shopee_verified_label ||
        shop.shopee_verified
    );
    const isOverseas = Boolean(
        item.cb_option === 1 ||
        item.is_overseas ||
        item.is_cross_border ||
        OVERSEAS_RE.test(rawLocation)
    );
    const location = rawLocation || (isOverseas ? 'Overseas' : '');

    const tierVariations = normalizeTierVariations(item.tier_variations || data.tier_variations);
    const rawModels = Array.isArray(item.models)
        ? item.models
        : (Array.isArray(data.models) ? data.models : []);

    const models = rawModels
        .filter((m) => m && typeof m === 'object')
        .map((m) => {
            const rawPrice = m.price ?? m.price_before_discount ?? null;
            const price = rawPrice !== null ? normalizeShopeePrice(rawPrice, false) : null;
            const tierIndex = Array.isArray(m.extinfo?.tier_index) ? m.extinfo.tier_index : null;
            const tierLabels = tierIndex
                ? tierIndex.map((idx, t) => tierVariations[t]?.options[idx]).filter(Boolean)
                : [];
            let name = String(m.name || '').trim();
            if (!name && tierLabels.length > 0) {
                name = tierLabels.join(', ');
            }
            const hasStockFlag = typeof m.has_stock === 'boolean' ? m.has_stock : null;
            const isUnavailable = hasStockFlag === false || m.is_grayout === true || m.is_clickable === false;
            const numericStock = (m.stock !== null && m.stock !== undefined)
                ? Number(m.stock)
                : ((m.normal_stock !== null && m.normal_stock !== undefined) ? Number(m.normal_stock) : NaN);
            const stock = isUnavailable
                ? 0
                : (Number.isFinite(numericStock) && numericStock > 0 ? numericStock : (hasStockFlag === true ? 1 : 0));
            return {
                modelId: m.modelid ?? m.model_id ?? m.id ?? null,
                name,
                price,
                stock,
                tierIndex,
                tierLabels,
            };
        });

    const modelPrices = models
        .map((m) => m.price)
        .filter((p) => typeof p === 'number' && Number.isFinite(p) && p > 0);

    let priceAmount = null;
    let priceMax = null;
    if (modelPrices.length > 0) {
        priceAmount = Math.min(...modelPrices);
        priceMax = Math.max(...modelPrices);
    } else {
        const rawMin = firstPositiveNumber(
            data.product_price?.price?.range_min,
            data.product_price?.price?.single_value,
            item.price_min,
            item.price,
            item.price_before_discount
        );
        const rawMax = firstPositiveNumber(
            data.product_price?.price?.range_max,
            item.price_max,
            rawMin
        );
        priceAmount = normalizeShopeePrice(rawMin, false);
        priceMax = normalizeShopeePrice(rawMax, false) ?? priceAmount;
    }
    if (priceAmount != null && priceMax != null && priceMax < priceAmount) {
        priceMax = priceAmount;
    }

    const itemStatus = String(item.item_status || '').toLowerCase();
    const isSold = Boolean(
        itemStatus === 'sold_out' ||
        itemStatus === 'deleted' ||
        (models.length > 0 && models.every((m) => m.stock <= 0)) ||
        (models.length === 0 && (item.has_stock === false || (typeof item.stock === 'number' && item.stock <= 0)))
    );

    const shopName = String(shop.name || item.shop_name || '').trim() || null;
    const rawShopCtime = shop.ctime ?? null;
    const shopCtime = typeof rawShopCtime === 'number' && Number.isFinite(rawShopCtime) && rawShopCtime > 0
        ? rawShopCtime
        : null;
    const rawShippingFee = data.product_shipping?.shipping_fee_info?.price?.single_value ?? null;
    const shippingFee = rawShippingFee !== null ? normalizeShopeePrice(rawShippingFee, false) : null;

    const specs = [];
    if (item.brand) specs.push(['Brand', String(item.brand).trim()]);
    const attrs = Array.isArray(item.attributes)
        ? item.attributes
        : (Array.isArray(data.attributes) ? data.attributes : []);
    for (const attr of attrs) {
        if (attr && attr.name && attr.value) {
            specs.push([String(attr.name).trim(), String(attr.value).trim()]);
        }
    }

    return {
        id,
        url: url || (id ? getItemUrl(id, getOrigin()) : ''),
        title,
        description,
        location,
        isOfficialMall,
        isPreferredSeller,
        isOverseas,
        isSold,
        models,
        tierVariations,
        priceAmount,
        priceMax,
        isBaitRange: isBaitPriceRange(priceAmount, priceMax),
        soldCount: parseApiSoldCount(item, data),
        rating: parseApiRating(item, data),
        shopName,
        shopCtime,
        shippingFee,
        specs,
    };
}

function isTrackedShopeeApiUrl(url) {
    return Boolean(url && (SHOPEE_SEARCH_API_RE.test(url) || SHOPEE_PDP_API_RE.test(url)));
}

function handleInterceptedApiResponse(url, json, win) {
    if (!json || typeof json !== 'object') return;
    let origin = getOrigin();
    let resolvedUrl = url;
    try {
        const base = (win && win.location && win.location.origin) || origin;
        const parsed = new URL(url, base);
        origin = parsed.origin;
        resolvedUrl = parsed.href;
    } catch {}

    const state = win && win[SHOPEE_HOOK_KEY];
    const callbacks = (state && state.callbacks) || {};

    if (SHOPEE_SEARCH_API_RE.test(url)) {
        const items = parseSearchApiPayload(json, origin);
        for (const item of items) {
            interceptedSearchMap.set(item.id, item);
        }
        if (items.length > 0 && typeof callbacks.onSearchItems === 'function') {
            try { callbacks.onSearchItems(items); } catch {}
        }
    } else if (SHOPEE_PDP_API_RE.test(url)) {
        const pdp = parsePdpApiPayload(json, resolvedUrl);
        if (pdp && pdp.id) {
            interceptedPdpMap.set(pdp.id, pdp);
            if (typeof callbacks.onPdpData === 'function') {
                try { callbacks.onPdpData(pdp); } catch {}
            }
        }
    }
}

export function installNetworkHook(onSearchItems, onPdpData) {
    const win = typeof unsafeWindow !== 'undefined' ? unsafeWindow : globalThis;
    if (!win) return;

    const state = win[SHOPEE_HOOK_KEY] || (win[SHOPEE_HOOK_KEY] = { callbacks: {} });
    state.callbacks = { onSearchItems, onPdpData };

    if (typeof win.fetch === 'function' && !win.fetch.__mdsShopeeHooked) {
        const origFetch = win.fetch;
        const hookedFetch = function shopeePassiveFetch(input) {
            const url = typeof input === 'string'
                ? input
                : (input && typeof input.url === 'string' ? input.url : '');
            const promise = origFetch.apply(this, arguments);
            if (url && isTrackedShopeeApiUrl(url) && promise && typeof promise.then === 'function') {
                promise.then((resp) => {
                    if (!resp || !resp.ok || typeof resp.clone !== 'function') return;
                    resp.clone().json()
                        .then((json) => handleInterceptedApiResponse(url, json, win))
                        .catch(() => {});
                }).catch(() => {});
            }
            return promise;
        };
        hookedFetch.__mdsShopeeHooked = true;
        win.fetch = hookedFetch;
    }

    const XHR = win.XMLHttpRequest || (typeof XMLHttpRequest !== 'undefined' ? XMLHttpRequest : null);
    if (XHR && XHR.prototype && !XHR.prototype.__mdsShopeeHooked) {
        const origOpen = XHR.prototype.open;
        const origSend = XHR.prototype.send;
        XHR.prototype.open = function shopeePassiveXhrOpen(_method, url) {
            try {
                xhrUrlMap.set(this, typeof url === 'string' ? url : String(url || ''));
            } catch {}
            return origOpen.apply(this, arguments);
        };
        XHR.prototype.send = function shopeePassiveXhrSend() {
            try {
                const url = xhrUrlMap.get(this) || '';
                if (url && isTrackedShopeeApiUrl(url) && typeof this.addEventListener === 'function') {
                    this.addEventListener('load', () => {
                        try {
                            if (this.status < 200 || this.status >= 300) return;
                            let json = null;
                            if (this.responseType === 'json' && this.response && typeof this.response === 'object') {
                                json = this.response;
                            } else if (
                                (!this.responseType || this.responseType === 'text') &&
                                typeof this.responseText === 'string' &&
                                this.responseText
                            ) {
                                json = JSON.parse(this.responseText);
                            }
                            if (json) handleInterceptedApiResponse(url, json, win);
                        } catch {}
                    });
                }
            } catch {}
            return origSend.apply(this, arguments);
        };
        XHR.prototype.__mdsShopeeHooked = true;
    }
}

function getLocationSearch(doc, win) {
    if (doc && doc.location && typeof doc.location.search === 'string' && doc.location.search) {
        return doc.location.search;
    }
    const href = (doc && doc.location && doc.location.href) || (win && win.location && win.location.href) || '';
    if (href) {
        try { return new URL(href).search; } catch {}
    }
    if (win && win.location && typeof win.location.search === 'string') {
        return win.location.search;
    }
    return '';
}

function isElementDisabled(el) {
    if (!el) return true;
    if (el.disabled === true) return true;
    if (typeof el.getAttribute === 'function') {
        if (el.getAttribute('disabled') !== null) return true;
        if (String(el.getAttribute('aria-disabled') || '').toLowerCase() === 'true') return true;
        const cls = el.getAttribute('class') || '';
        if (/\b(?:disabled|shopee-button-solid--disabled|shopee-button-outline--disabled)\b/i.test(cls)) return true;
    }
    if (el.classList && typeof el.classList.contains === 'function') {
        if (
            el.classList.contains('disabled') ||
            el.classList.contains('shopee-button-solid--disabled') ||
            el.classList.contains('shopee-button-outline--disabled')
        ) {
            return true;
        }
    }
    return false;
}

function getCurrentPageNumber(doc = document, win = typeof window !== 'undefined' ? window : undefined) {
    if (doc && typeof doc.querySelector === 'function') {
        const miniCur = doc.querySelector('.shopee-mini-page-controller__current');
        if (miniCur) {
            const num = parseInt(String(miniCur.innerText || miniCur.textContent || '').trim(), 10);
            if (Number.isFinite(num) && num >= 1) return num;
        }
    }
    const search = getLocationSearch(doc, win);
    if (search) {
        const pageParam = new URLSearchParams(search).get('page');
        if (pageParam !== null && /^\d+$/.test(pageParam)) {
            return parseInt(pageParam, 10) + 1;
        }
    }
    if (doc && typeof doc.querySelector === 'function') {
        const activeBtn = doc.querySelector(
            'nav.shopee-page-controller .shopee-button-solid--primary, .shopee-button-solid--primary, [aria-current="page"], .shopee-page-controller button[aria-current="true"], .shopee-page-controller a[aria-current="true"]'
        );
        if (activeBtn) {
            const num = parseInt(String(activeBtn.innerText || activeBtn.textContent || '').trim(), 10);
            if (Number.isFinite(num) && num >= 1) return num;
        }
    }
    return 1;
}

export function getTotalPages(doc = document) {
    if (!doc || typeof doc.querySelector !== 'function') return null;
    const totalEl = doc.querySelector('.shopee-mini-page-controller__total');
    if (!totalEl) return null;
    const match = String(totalEl.innerText || totalEl.textContent || '').match(/\d+/);
    if (!match) return null;
    const num = parseInt(match[0], 10);
    return Number.isFinite(num) && num >= 1 ? num : null;
}

function goToNextPage(doc = document) {
    if (!doc || typeof doc.querySelector !== 'function') return false;
    const selectors = [
        'a.shopee-mini-page-controller__next-btn',
        'button.shopee-mini-page-controller__next-btn',
        'a.shopee-icon-button--right',
        'button.shopee-icon-button--right',
        'button.shopee-button-outline--next',
        'nav.shopee-page-controller a:last-child',
        'nav.shopee-page-controller button:last-child',
        '[aria-label*="next" i]',
        '[aria-label*="ถัดไป"]',
    ];
    let nextBtn = null;
    for (const sel of selectors) {
        const candidate = doc.querySelector(sel);
        if (candidate) {
            nextBtn = candidate;
            break;
        }
    }
    if (!nextBtn || isElementDisabled(nextBtn)) return false;
    if (typeof nextBtn.click === 'function') {
        nextBtn.click();
    }
    return true;
}

function harvestVisibleCards(collectedPool, doc = document) {
    const root = doc.querySelector('[role="main"]') || doc.body || doc;
    const links = root.querySelectorAll('a[href*="-i."], a[href*="/product/"]');
    const origin = getOrigin(doc);
    let newlyAdded = 0;

    for (let i = 0; i < links.length; i++) {
        const link = links[i];
        const id = getItemId(link.getAttribute('href'));
        if (!id) continue;

        const tile = findCardContainer(link, root);
        if (!tile) continue;

        const cardData = extractShopeeCardSignals(tile, link, id, origin);
        const apiItem = interceptedSearchMap.get(id);

        if (apiItem) {
            if (apiItem.priceValue != null) {
                cardData.priceValue = apiItem.priceValue;
                cardData.priceMin = apiItem.priceMin;
                cardData.priceMax = apiItem.priceMax;
                cardData.isBaitRange = apiItem.isBaitRange;
                if (cardData.price === 'N/A') {
                    cardData.price = apiItem.priceMax != null && apiItem.priceMax > apiItem.priceValue
                        ? `฿${apiItem.priceValue} - ฿${apiItem.priceMax}`
                        : `฿${apiItem.priceValue}`;
                }
            }
            if (apiItem.title && (!cardData.title || cardData.title.startsWith('Listing '))) {
                cardData.title = apiItem.title;
                cardData.nonPriceLines = [apiItem.title];
            }
            if (apiItem.soldCount != null) cardData.soldCount = apiItem.soldCount;
            if (apiItem.rating != null) cardData.rating = apiItem.rating;
            if (apiItem.location) cardData.location = apiItem.location;
            if (apiItem.isOfficialMall) cardData.isOfficialMall = true;
            if (apiItem.isPreferredSeller) cardData.isPreferredSeller = true;
            if (apiItem.isOverseas) cardData.isOverseas = true;
            cardData.tierVariations = apiItem.tierVariations || [];
            cardData.hasVariations = Boolean(apiItem.hasVariations);
        } else {
            cardData.priceMin = cardData.priceValue;
            cardData.tierVariations = [];
            cardData.hasVariations = Boolean(
                cardData.priceMin != null &&
                cardData.priceMax != null &&
                cardData.priceMin < cardData.priceMax
            );
        }

        const hasRange = cardData.priceMin != null && cardData.priceMax != null && cardData.priceMin < cardData.priceMax;
        cardData.needsOptionCheck = Boolean(hasRange || cardData.hasVariations);

        const existing = collectedPool.get(id);
        if (!existing) {
            collectedPool.set(id, {
                ...cardData,
                orderSeen: collectedPool.size,
            });
            newlyAdded++;
        } else {
            if (apiItem && apiItem.priceValue != null) {
                existing.price = cardData.price;
                existing.priceValue = cardData.priceValue;
                existing.priceMin = cardData.priceMin;
                existing.priceMax = cardData.priceMax;
                existing.isBaitRange = cardData.isBaitRange;
            } else if (existing.priceValue === null && cardData.priceValue !== null) {
                existing.price = cardData.price;
                existing.priceValue = cardData.priceValue;
                existing.priceMin = cardData.priceMin;
                existing.priceMax = cardData.priceMax;
                existing.isBaitRange = cardData.isBaitRange;
            }
            if (existing.priceMin === undefined) existing.priceMin = existing.priceValue;
            if (existing.title.startsWith('Listing ') && !cardData.title.startsWith('Listing ')) {
                existing.title = cardData.title;
                existing.nonPriceLines = cardData.nonPriceLines;
            }
            if (cardData.soldCount != null && (!existing.soldCount || apiItem)) existing.soldCount = cardData.soldCount;
            if (cardData.rating != null && (!existing.rating || apiItem)) existing.rating = cardData.rating;
            if (cardData.location && (!existing.location || apiItem)) existing.location = cardData.location;
            if (cardData.isOfficialMall) existing.isOfficialMall = true;
            if (cardData.isPreferredSeller) existing.isPreferredSeller = true;
            if (cardData.isOverseas) existing.isOverseas = true;
            if (cardData.hasVariations) {
                existing.hasVariations = true;
                existing.tierVariations = cardData.tierVariations;
            }
            existing.needsOptionCheck = Boolean(existing.needsOptionCheck || cardData.needsOptionCheck);
        }
    }
    return newlyAdded;
}

function getLiveTileMap(doc = document) {
    const map = new Map();
    const root = doc.querySelector('[role="main"]') || doc.body || doc;
    const links = root.querySelectorAll('a[href*="-i."], a[href*="/product/"]');
    for (let i = 0; i < links.length; i++) {
        const id = getItemId(links[i].getAttribute('href'));
        if (!id || map.has(id)) continue;
        const tile = findCardContainer(links[i], root);
        if (tile) map.set(id, tile);
    }
    return map;
}

function getScrollTarget(doc = document, win = window) {
    return doc.scrollingElement || doc.documentElement || doc.body || win;
}

function collectJsonLdProducts(doc) {
    const out = [];
    const scripts = doc.querySelectorAll ? doc.querySelectorAll('script[type="application/ld+json"]') : [];
    const pushIfProduct = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        if (Array.isArray(obj)) {
            obj.forEach(pushIfProduct);
            return;
        }
        const t = obj['@type'];
        const isProduct = t === 'Product' || (Array.isArray(t) && t.includes('Product'));
        if (isProduct) out.push(obj);
        if (Array.isArray(obj['@graph'])) obj['@graph'].forEach(pushIfProduct);
    };

    for (let i = 0; i < scripts.length; i++) {
        const txt = (scripts[i].textContent || '').trim();
        if (!txt) continue;
        try {
            pushIfProduct(JSON.parse(txt));
        } catch {}
    }
    return out;
}

function extractDomVariations(main) {
    if (!main || typeof main.querySelectorAll !== 'function') return [];
    const primary = Array.from(main.querySelectorAll(
        'button.selection-box-unselected, button.selection-box-selected, [role="radiogroup"] button, .product-variation'
    ));
    const ariaBtns = Array.from(main.querySelectorAll('button[aria-label]'));
    const seenEl = new Set();
    const seenNames = new Set();
    const models = [];

    const collectBtn = (btn, isPrimary) => {
        if (!btn || seenEl.has(btn)) return;
        seenEl.add(btn);

        const ariaLabel = typeof btn.getAttribute === 'function' ? (btn.getAttribute('aria-label') || '').trim() : '';
        const textLabel = (btn.innerText || btn.textContent || '').trim();
        const name = (ariaLabel || textLabel).replace(/\s+/g, ' ').trim();
        if (!name) return;
        if (!isPrimary && NON_VARIATION_LABEL_RE.test(name)) return;

        const key = name.toLowerCase();
        if (seenNames.has(key)) return;
        seenNames.add(key);

        const cls = typeof btn.getAttribute === 'function' ? (btn.getAttribute('class') || '') : '';
        const isDisabled = Boolean(
            btn.disabled === true ||
            (typeof btn.getAttribute === 'function' && (
                btn.getAttribute('disabled') !== null ||
                btn.getAttribute('aria-disabled') === 'true'
            )) ||
            /(?:disabled|sold-?out|out-of-stock|unavailable|product-variation--disabled)/i.test(cls)
        );

        models.push({
            modelId: null,
            name,
            price: null,
            stock: isDisabled ? 0 : 1,
        });
    };

    for (const btn of primary) collectBtn(btn, true);
    for (const btn of ariaBtns) collectBtn(btn, false);
    return models;
}

function parseCurrentPdp(doc = document) {
    const pathname = (doc && doc.location && doc.location.pathname) ||
        (typeof location !== 'undefined' ? location.pathname : '');
    if (shopeeAdapter.isFeedPage(pathname)) return null;

    const href = (doc && doc.location && doc.location.href) ||
        (typeof location !== 'undefined' ? location.href : pathname);
    const id = getItemId(href);
    const apiPdp = id ? interceptedPdpMap.get(id) : null;
    const html = doc && doc.documentElement ? doc.documentElement.outerHTML : '';
    const products = collectJsonLdProducts(doc);

    let title = '';
    let description = '';
    let price = '';
    let priceAmount = null;
    let priceMax = null;
    let isBaitRange = false;
    let rating = null;
    const specs = [];

    for (const prod of products) {
        if (!title && prod.name) title = normalizeText(prod.name);
        if (!description && prod.description) description = String(prod.description).trim();
        if (prod.brand) {
            const bName = typeof prod.brand === 'string' ? prod.brand : prod.brand.name;
            if (bName) specs.push(['Brand', String(bName).trim()]);
        }
        if (prod.aggregateRating && rating === null) {
            const r = parseFloat(prod.aggregateRating.ratingValue);
            if (Number.isFinite(r)) rating = r;
        }
        const offers = Array.isArray(prod.offers) ? prod.offers[0] : prod.offers;
        if (offers && typeof offers === 'object') {
            const low = parseFloat(offers.lowPrice ?? offers.price);
            const high = parseFloat(offers.highPrice ?? offers.price);
            if (Number.isFinite(low)) {
                priceAmount = low;
                priceMax = Number.isFinite(high) ? high : low;
                isBaitRange = priceMax > priceAmount * 1.35;
                price = price || String(offers.lowPrice ?? offers.price);
            }
        }
    }

    const main = doc && doc.querySelector ? (doc.querySelector('[role="main"], main') || doc.body) : null;
    const pageText = main ? (main.innerText || main.textContent || '') : '';

    if (!title && main) {
        const h1 = main.querySelector('h1');
        if (h1) title = normalizeText(h1.innerText || h1.textContent || '');
    }
    if (!title && html) {
        title = normalizeText(extractMetaContent(html, 'og:title'));
    }

    if (!description && main) {
        const descEl = main.querySelector('[class*="product-detail" i], [class*="description" i]');
        if (descEl) description = (descEl.innerText || descEl.textContent || '').trim();
    }
    if (!description && html) {
        description = extractMetaContent(html, 'og:description') || extractMetaContent(html, 'description');
    }

    if (priceAmount === null && main) {
        const priceEl = main.querySelector('[class*="price" i]');
        const priceSrc = priceEl ? (priceEl.innerText || priceEl.textContent || '').trim() : '';
        if (priceSrc) {
            const range = parsePriceRange(priceSrc);
            if (range && Number.isFinite(range.min)) {
                price = priceSrc;
                priceAmount = range.min;
                priceMax = range.max ?? range.min;
                isBaitRange = Boolean(range.isBaitRange);
            } else {
                const pVal = parsePriceNumber(priceSrc);
                if (pVal !== null) {
                    price = priceSrc;
                    priceAmount = pVal;
                    priceMax = pVal;
                }
            }
        }
    }

    const domModels = extractDomVariations(main);
    const isOfficialMall = MALL_RE.test(pageText);
    const isPreferredSeller = PREFERRED_RE.test(pageText);
    const isOverseas = OVERSEAS_RE.test(pageText);
    const soldCount = parseSoldCount(pageText);

    if (apiPdp) {
        const finalTitle = apiPdp.title || title;
        const finalDesc = apiPdp.description || description;
        const finalAmount = apiPdp.priceAmount !== null ? apiPdp.priceAmount : priceAmount;
        const finalMax = apiPdp.priceMax !== null ? apiPdp.priceMax : (priceMax ?? finalAmount);
        const finalModels = apiPdp.models && apiPdp.models.length > 0 ? apiPdp.models : domModels;
        const finalTiers = apiPdp.tierVariations && apiPdp.tierVariations.length > 0
            ? apiPdp.tierVariations
            : (finalModels.length > 0 ? [{ name: 'Option', options: finalModels.map((m) => m.name) }] : []);
        const finalPrice = price || (finalAmount !== null
            ? (finalMax !== null && finalMax > finalAmount ? `฿${finalAmount} - ฿${finalMax}` : `฿${finalAmount}`)
            : '');

        return {
            ts: Date.now(),
            id: apiPdp.id || id,
            url: href,
            status: (finalTitle || finalDesc || finalAmount !== null || finalModels.length > 0) ? 'ok' : 'empty',
            title: finalTitle,
            price: finalPrice,
            priceAmount: finalAmount,
            priceMax: finalMax,
            isBaitRange: apiPdp.isBaitRange || isBaitPriceRange(finalAmount, finalMax),
            location: apiPdp.location || (isOverseas ? 'Overseas' : ''),
            description: finalDesc,
            isSold: Boolean(apiPdp.isSold),
            isPending: false,
            isOfficialMall: Boolean(apiPdp.isOfficialMall || isOfficialMall),
            isPreferredSeller: Boolean(apiPdp.isPreferredSeller || isPreferredSeller),
            isOverseas: Boolean(apiPdp.isOverseas || isOverseas),
            soldCount: apiPdp.soldCount !== null ? apiPdp.soldCount : soldCount,
            rating: apiPdp.rating !== null ? apiPdp.rating : rating,
            specs: apiPdp.specs && apiPdp.specs.length > 0 ? apiPdp.specs : specs,
            models: finalModels,
            tierVariations: finalTiers,
            hasVariations: Boolean(finalTiers.length > 0 || finalModels.length > 1),
            shopName: apiPdp.shopName ?? null,
            shopCtime: apiPdp.shopCtime ?? null,
            shippingFee: apiPdp.shippingFee ?? null,
        };
    }

    const domTierVariations = domModels.length > 0
        ? [{ name: 'Option', options: domModels.map((m) => m.name) }]
        : [];
    const domAllOutOfStock = domModels.length > 0 && domModels.every((m) => m.stock <= 0);

    return {
        ts: Date.now(),
        id,
        url: href,
        status: (title || description || priceAmount !== null || domModels.length > 0) ? 'ok' : 'empty',
        title,
        price,
        priceAmount,
        priceMax,
        isBaitRange,
        location: isOverseas ? 'Overseas' : '',
        description,
        isSold: domAllOutOfStock,
        isPending: false,
        isOfficialMall,
        isPreferredSeller,
        isOverseas,
        soldCount,
        rating,
        specs,
        models: domModels,
        tierVariations: domTierVariations,
        hasVariations: Boolean(domModels.length > 0),
    };
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function autoSelectVariationOnPdp(bestOption, tierVariations, doc = document) {
    const clicked = [];
    const alreadySelected = [];
    const failed = [];

    if (!bestOption || !doc || typeof doc.querySelectorAll !== 'function') {
        return { clicked, alreadySelected, failed };
    }

    let targetLabels = Array.isArray(bestOption.tierLabels) && bestOption.tierLabels.length > 0
        ? bestOption.tierLabels.map((s) => String(s ?? '').trim()).filter(Boolean)
        : String(bestOption.name || '').split(',').map((s) => s.trim()).filter(Boolean);

    if (targetLabels.length === 0 && Array.isArray(bestOption.tierIndex) && Array.isArray(tierVariations)) {
        targetLabels = bestOption.tierIndex
            .map((idx, t) => tierVariations[t]?.options?.[idx])
            .map((s) => String(s ?? '').trim())
            .filter(Boolean);
    }

    if (targetLabels.length === 0) {
        return { clicked, alreadySelected, failed };
    }

    const selector = 'button.selection-box-unselected, button.selection-box-selected';
    const deadline = Date.now() + 4000;
    let buttons = Array.from(doc.querySelectorAll(selector));
    while (buttons.length === 0 && Date.now() < deadline) {
        await sleep(250);
        buttons = Array.from(doc.querySelectorAll(selector));
    }

    if (buttons.length === 0) {
        return { clicked, alreadySelected, failed: targetLabels.slice() };
    }

    for (let i = 0; i < targetLabels.length; i++) {
        const label = targetLabels[i];
        const lowerLabel = label.toLowerCase();
        const currentButtons = Array.from(doc.querySelectorAll(selector));

        const match = currentButtons.find((btn) => {
            if (!btn) return false;
            const ariaDisabled = typeof btn.getAttribute === 'function'
                ? String(btn.getAttribute('aria-disabled') || '').toLowerCase() === 'true'
                : false;
            const hasDisabledAttr = typeof btn.getAttribute === 'function' && btn.getAttribute('disabled') !== null;
            if (btn.disabled === true || hasDisabledAttr || ariaDisabled) return false;

            const textVal = String(btn.innerText || btn.textContent || '').trim().toLowerCase();
            const ariaVal = typeof btn.getAttribute === 'function'
                ? String(btn.getAttribute('aria-label') || '').trim().toLowerCase()
                : '';
            return textVal === lowerLabel || ariaVal === lowerLabel;
        });

        if (!match) {
            failed.push(label);
            continue;
        }

        const cls = typeof match.getAttribute === 'function' ? (match.getAttribute('class') || '') : '';
        const isSelected = Boolean(
            (match.classList && typeof match.classList.contains === 'function' && match.classList.contains('selection-box-selected')) ||
            /\bselection-box-selected\b/.test(cls)
        );

        if (isSelected) {
            alreadySelected.push(label);
        } else {
            if (typeof match.click === 'function') {
                match.click();
            }
            clicked.push(label);
            if (i < targetLabels.length - 1) {
                await sleep(180);
            }
        }
    }

    return { clicked, alreadySelected, failed };
}

export const shopeeAdapter = {
    id: 'shopee',
    name: 'Shopee',
    badge: 'Shopee',
    paginationMode: 'paged',
    defaultHideNonMatches: true,
    supportsOptionVerification: true,
    supportsBackgroundFetch: false,

    matchesHost(hostname) {
        return SHOPEE_HOST_RE.test(hostname || '');
    },

    isActivePage() {
        return true;
    },

    isFeedPage(pathname) {
        return !SHOPEE_PDP_PATH_RE.test(pathname || '');
    },

    getItemId,
    getItemUrl,
    harvestVisibleCards,
    getLiveTileMap,
    getScrollTarget,
    getCurrentPageNumber,
    getTotalPages,
    goToNextPage,
    installNetworkHook,
    parseSearchApiPayload,
    parsePdpApiPayload,
    parseCurrentPdp,
    autoSelectVariationOnPdp,
};
