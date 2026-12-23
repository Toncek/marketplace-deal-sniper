import {
    normalizeText,
    extractMetaContent,
} from '../core/text.js';
import {
    parsePriceNumber,
    parsePriceRange,
} from '../core/pricing.js';

const LAZADA_HOST_RE = /(?:^|\.)lazada\.(?:co\.th|sg|com\.my|com\.ph|vn|co\.id)$/i;
const LAZADA_PDP_PATH_RE = /\/products\//i;
const ITEM_I_ID_RE = /-i(\d+)/i;
const ITEM_QUERY_ID_RE = /[?&](?:itemId|item_id)=(\d+)/i;
const ITEM_PATH_FALLBACK_RE = /\/products\/([^/?#]+?)(?:\.html)?(?:[?#]|$)/i;

const LAZMALL_RE = /\blazmall\b/i;
const OVERSEAS_RE = /(?:\boverseas\b|\bchina\b|ส่งจากต่างประเทศ|ต่างประเทศ|จีน)/i;
const SOLD_RE = /(?:ขายแล้ว\s*([\d.,]+)\s*(พัน|หมื่น|แสน|ล้าน|[km])?\+?|([\d.,]+)\s*(k|m|พัน|หมื่น|rb|jt)?\+?\s*(?:sold|terjual|đã bán))/i;
const RATING_RE = /(?:^|\s)([0-4](?:\.\d)|5(?:\.0))(?:\s|$|\/5)/;
const PRICE_CANDIDATE_RE = /(?:[฿$€£₫₱]|RM|Rp|THB|USD)\s*\d[\d,.]*|\d[\d,.]*\s*(?:บาท|฿)/i;
const NOISE_LINE_RE = /^(?:lazmall|-\d+%|ฟรีค่าส่ง|free\s*shipping|voucher.*|flash\s*sale)$/i;

function getOrigin(doc) {
    if (doc && doc.location && doc.location.origin) return doc.location.origin;
    if (typeof location !== 'undefined' && location.origin) return location.origin;
    return 'https://www.lazada.co.th';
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
    const m1 = str.match(ITEM_I_ID_RE);
    if (m1) return m1[1];
    const m2 = str.match(ITEM_QUERY_ID_RE);
    if (m2) return m2[1];
    const m3 = str.match(ITEM_PATH_FALLBACK_RE);
    return m3 ? m3[1] : null;
}

function getItemUrl(id, origin) {
    const base = origin || getOrigin();
    return `${base}/products/-i${encodeURIComponent(String(id || ''))}.html`;
}

function hasMultipleDistinctItems(container) {
    const links = container.querySelectorAll('a[href*="/products/"]');
    let firstId = null;
    for (let i = 0; i < links.length; i++) {
        const id = getItemId(links[i].getAttribute('href'));
        if (!id) continue;
        if (firstId === null) firstId = id;
        else if (id !== firstId) return true;
    }
    return false;
}

function findCardContainer(el, root) {
    if (el.matches && el.matches('[data-qa-locator="product-item"]')) {
        return el;
    }
    let cur = el;
    let steps = 0;
    while (cur && cur !== root && steps < 8) {
        if (cur.matches && cur.matches('[data-qa-locator="product-item"]')) {
            return cur;
        }
        const p = cur.parentElement;
        if (!p || p === root) break;
        if (hasMultipleDistinctItems(p)) return cur;
        cur = p;
        steps++;
    }
    return cur || el;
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
    const ratingEl = card.querySelector('[class*="rating" i], [class*="score" i]');
    const ratingSrc = ratingEl ? (ratingEl.innerText || ratingEl.textContent || '') : rawText;
    const m = String(ratingSrc).match(RATING_RE);
    if (!m) return null;
    const val = parseFloat(m[1]);
    return Number.isFinite(val) && val >= 0 && val <= 5 ? val : null;
}

function extractLazadaCardSignals(tile, link, id, origin) {
    const rawText = tile.innerText || tile.textContent || '';
    const lines = rawText
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean);

    const badgeImgs = Array.from(tile.querySelectorAll('img[alt]'))
        .map(img => (img.getAttribute('alt') || '').trim())
        .filter(Boolean);
    const combinedBadgeText = `${rawText} ${badgeImgs.join(' ')}`;

    const isOfficialMall = Boolean(tile.querySelector('[class*="lazmall" i], img[alt*="LazMall" i], img[src*="lazmall" i]')) ||
        LAZMALL_RE.test(combinedBadgeText);
    const isOverseas = OVERSEAS_RE.test(combinedBadgeText);
    const soldCount = parseSoldCount(rawText);
    const rating = extractRating(tile, rawText);

    let priceText = '';
    let priceValue = null;
    let priceMax = null;
    let isBaitRange = false;

    const priceEl = tile.querySelector('[class*="price" i] span, [class*="price" i]');
    if (priceEl) {
        priceText = (priceEl.innerText || priceEl.textContent || '').trim();
    }
    if (!priceText) {
        const priceLine = lines.find(l => PRICE_CANDIDATE_RE.test(l));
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

    const nonPriceLines = [];
    for (const line of lines) {
        if (PRICE_CANDIDATE_RE.test(line)) continue;
        if (NOISE_LINE_RE.test(line)) continue;
        if (SOLD_RE.test(line) && line.length < 28) continue;
        nonPriceLines.push(line);
    }

    const titleEl = tile.querySelector('[class*="title" i] a, [class*="title" i], a[title]');
    const titleAttr = (titleEl && titleEl.getAttribute && titleEl.getAttribute('title')) ||
        (link && link.getAttribute && link.getAttribute('title')) || '';
    const imgEl = tile.querySelector('img[alt]:not([alt=""])');
    const imgAlt = imgEl ? (imgEl.getAttribute('alt') || '').trim() : '';

    const title = normalizeText(
        titleAttr ||
        (titleEl && (titleEl.innerText || titleEl.textContent)) ||
        nonPriceLines[0] ||
        imgAlt ||
        `Listing ${id}`
    ) || `Listing ${id}`;

    const locEl = tile.querySelector('[class*="location" i], [class*="origin" i]');
    let locationStr = locEl ? (locEl.innerText || locEl.textContent || '').trim() : '';
    if (!locationStr && nonPriceLines.length > 1) {
        const candidateLoc = nonPriceLines[nonPriceLines.length - 1];
        if (candidateLoc && candidateLoc !== title && !RATING_RE.test(candidateLoc)) {
            locationStr = candidateLoc;
        }
    }
    if (!locationStr && isOverseas) locationStr = 'Overseas';

    const href = (link && link.getAttribute('href')) || '';
    return {
        id,
        url: href ? resolveUrl(href, origin) : getItemUrl(id, origin),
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
        isOverseas,
        soldCount,
        rating,
    };
}

function resolveCardEntry(el, root) {
    const isItemBox = el.matches && el.matches('[data-qa-locator="product-item"]');
    const link = isItemBox ? el.querySelector('a[href*="/products/"]') : el;
    if (!link) return null;
    const id = getItemId(link.getAttribute('href'));
    if (!id) return null;
    const tile = isItemBox ? el : findCardContainer(link, root);
    return tile ? { id, tile, link } : null;
}

function harvestVisibleCards(collectedPool, doc = document) {
    const root = doc.querySelector('[role="main"]') || doc.body || doc;
    const nodes = root.querySelectorAll('[data-qa-locator="product-item"], a[href*="/products/"]');
    const origin = getOrigin(doc);
    const seenInPass = new Set();
    let newlyAdded = 0;

    for (let i = 0; i < nodes.length; i++) {
        const resolved = resolveCardEntry(nodes[i], root);
        if (!resolved) continue;
        const { id, tile, link } = resolved;
        if (seenInPass.has(id)) continue;
        seenInPass.add(id);

        const cardData = extractLazadaCardSignals(tile, link, id, origin);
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
    const nodes = root.querySelectorAll('[data-qa-locator="product-item"], a[href*="/products/"]');
    for (let i = 0; i < nodes.length; i++) {
        const resolved = resolveCardEntry(nodes[i], root);
        if (!resolved || map.has(resolved.id)) continue;
        map.set(resolved.id, resolved.tile);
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
    if (lazadaAdapter.isFeedPage(pathname)) return null;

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

    const main = doc && doc.querySelector ? (doc.querySelector('#container, [role="main"], main') || doc.body) : null;
    const pageText = main ? (main.innerText || main.textContent || '') : '';

    if (!title && main) {
        const h1 = main.querySelector('h1, .pdp-mod-product-badge-title');
        if (h1) title = normalizeText(h1.innerText || h1.textContent || '');
    }
    if (!title && html) {
        title = normalizeText(extractMetaContent(html, 'og:title'));
    }

    if (!description && main) {
        const descEl = main.querySelector('.pdp-product-desc, .detail-content, [class*="description" i]');
        if (descEl) description = (descEl.innerText || descEl.textContent || '').trim();
    }
    if (!description && html) {
        description = extractMetaContent(html, 'og:description') || extractMetaContent(html, 'description');
    }

    if (priceAmount === null && main) {
        const priceEl = main.querySelector('.pdp-price_type_normal, .pdp-product-price, [class*="pdp-price" i]');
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

    const isOfficialMall = LAZMALL_RE.test(pageText);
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
        isOverseas,
        soldCount,
        rating,
        specs,
    };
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

function isPaginationDisabled(el) {
    if (!el) return true;
    if (el.disabled === true) return true;
    if (typeof el.getAttribute === 'function') {
        if (el.getAttribute('disabled') !== null) return true;
        if (el.getAttribute('aria-disabled') === 'true') return true;
        const cls = el.getAttribute('class') || '';
        if (/\b(?:disabled|ant-pagination-disabled)\b/i.test(cls)) return true;
    }
    if (el.classList && typeof el.classList.contains === 'function') {
        if (el.classList.contains('disabled') || el.classList.contains('ant-pagination-disabled')) {
            return true;
        }
    }
    return false;
}

function getCurrentPageNumber(doc = document, win = typeof window !== 'undefined' ? window : undefined) {
    const search = getLocationSearch(doc, win);
    if (search) {
        const pageParam = new URLSearchParams(search).get('page');
        if (pageParam !== null && /^\d+$/.test(pageParam)) {
            const parsed = parseInt(pageParam, 10);
            if (parsed >= 1) return parsed;
        }
    }
    if (doc && typeof doc.querySelector === 'function') {
        const activeBtn = doc.querySelector('.ant-pagination-item-active, [aria-current="page"]');
        if (activeBtn) {
            const num = parseInt(String(activeBtn.innerText || activeBtn.textContent || '').trim(), 10);
            if (Number.isFinite(num) && num >= 1) return num;
        }
    }
    return 1;
}

function goToNextPage(doc = document) {
    if (!doc || typeof doc.querySelector !== 'function') return false;
    const nextBtn = doc.querySelector(
        '.ant-pagination-next:not(.ant-pagination-disabled) button, .ant-pagination-next:not(.ant-pagination-disabled), [title="Next Page"]'
    );
    if (!nextBtn || isPaginationDisabled(nextBtn) || (nextBtn.parentElement && isPaginationDisabled(nextBtn.parentElement))) {
        return false;
    }
    if (typeof nextBtn.click === 'function') {
        nextBtn.click();
    }
    return true;
}

export const lazadaAdapter = {
    id: 'lazada',
    name: 'Lazada',
    badge: 'Lazada',
    paginationMode: 'paged',
    defaultHideNonMatches: true,
    supportsBackgroundFetch: false,

    matchesHost(hostname) {
        return LAZADA_HOST_RE.test(hostname || '');
    },

    isActivePage() {
        return true;
    },

    isFeedPage(pathname) {
        return !LAZADA_PDP_PATH_RE.test(pathname || '');
    },

    getItemId,
    getItemUrl,
    harvestVisibleCards,
    getLiveTileMap,
    getScrollTarget,
    getCurrentPageNumber,
    goToNextPage,
    parseCurrentPdp,
};
