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
    const soldCount = parseSoldCount(rawText);
    const rating = extractRating(card, rawText);

    // Price extraction via explicit selector or price lines
    let priceText = '';
    let priceValue = null;
    let priceMax = null;
    let isBaitRange = false;

    const priceEl = card.querySelector('[data-sqe="price"]');
    if (priceEl) {
        priceText = (priceEl.innerText || priceEl.textContent || '').trim();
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

    const nameEl = card.querySelector('[data-sqe="name"]');
    const nonPriceLines = [];
    for (const line of lines) {
        if (PRICE_LINE_RE.test(line) || PRICE_CANDIDATE_RE.test(line)) continue;
        if (NOISE_LINE_RE.test(line)) continue;
        if (SOLD_RE.test(line) && line.length < 28) continue;
        nonPriceLines.push(line);
    }

    const imgEl = card.querySelector('img[alt]:not([alt=""])');
    const imgAlt = imgEl ? (imgEl.getAttribute('alt') || '').trim() : '';
    const title = normalizeText(
        (nameEl && (nameEl.innerText || nameEl.textContent)) ||
        nonPriceLines[0] ||
        imgAlt ||
        `Listing ${id}`
    ) || `Listing ${id}`;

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
        const existing = collectedPool.get(id);
        if (!existing) {
            collectedPool.set(id, {
                ...cardData,
                orderSeen: collectedPool.size,
            });
            newlyAdded++;
        } else {
            if (existing.priceValue === null && cardData.priceValue !== null) {
                existing.price = cardData.price;
                existing.priceValue = cardData.priceValue;
                existing.priceMax = cardData.priceMax;
                existing.isBaitRange = cardData.isBaitRange;
            }
            if (existing.title.startsWith('Listing ') && !cardData.title.startsWith('Listing ')) {
                existing.title = cardData.title;
                existing.nonPriceLines = cardData.nonPriceLines;
            }
            if (!existing.soldCount && cardData.soldCount) existing.soldCount = cardData.soldCount;
            if (!existing.rating && cardData.rating) existing.rating = cardData.rating;
            if (!existing.location && cardData.location) existing.location = cardData.location;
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

function parseCurrentPdp(doc = document) {
    const pathname = (doc && doc.location && doc.location.pathname) ||
        (typeof location !== 'undefined' ? location.pathname : '');
    if (shopeeAdapter.isFeedPage(pathname)) return null;

    const href = (doc && doc.location && doc.location.href) ||
        (typeof location !== 'undefined' ? location.href : pathname);
    const id = getItemId(href);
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

    const isOfficialMall = MALL_RE.test(pageText);
    const isPreferredSeller = PREFERRED_RE.test(pageText);
    const isOverseas = OVERSEAS_RE.test(pageText);
    const soldCount = parseSoldCount(pageText);

    return {
        ts: Date.now(),
        id,
        url: href,
        status: (title || description || priceAmount !== null) ? 'ok' : 'empty',
        title,
        price,
        priceAmount,
        priceMax,
        isBaitRange,
        location: isOverseas ? 'Overseas' : '',
        description,
        isSold: false,
        isPending: false,
        isOfficialMall,
        isPreferredSeller,
        isOverseas,
        soldCount,
        rating,
        specs,
    };
}

export const shopeeAdapter = {
    id: 'shopee',
    name: 'Shopee',
    badge: 'Shopee',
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
    parseCurrentPdp,
};
