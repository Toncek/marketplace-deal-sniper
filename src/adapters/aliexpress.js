import {
    normalizeText,
    extractMetaContent,
} from '../core/text.js';
import {
    parsePriceNumber,
    parsePriceRange,
} from '../core/pricing.js';

const ALIEXPRESS_HOST_RE = /(?:^|\.)aliexpress\.(?:com|us|ru)$/i;
const ALIEXPRESS_PDP_PATH_RE = /\/(?:item|i)\/\d+(?:\.html)?/i;
const ITEM_PATH_ID_RE = /\/(?:item|i)\/(\d+)(?:\.html)?/i;
const ITEM_QUERY_ID_RE = /[?&](?:itemId|productId)=(\d+)/i;

const CARD_SELECTOR = '[class*="search-item-card" i], [class*="multi--container" i], .search-card-item';
const LINK_SELECTOR = 'a[href*="/item/"], a[href*="/i/"]';

const OFFICIAL_STORE_RE = /(?:\bofficial\s*store\b|\btop\s*brand\b|(?<![a-z0-9])brand\+(?![a-z0-9]))/i;
const CHOICE_BADGE_RE = /(?:\baliexpress\s*choice\b|\bchoice\b|\baliexpress\s*plus\b)/i;
const STANDALONE_PREFERRED_LINE_RE = /^(?:(?:aliexpress\s*)?(?:choice|plus))$/i;
const WELCOME_DEAL_RE = /(?:\bwelcome\s*deal\b|ดีลต้อนรับ)/i;
const LOCAL_SHIP_RE = /(?:\bships?\s*from\s*thailand\b|\blocal\b|ส่งจากไทย|ส่งจากประเทศไทย|ในประเทศ)/i;
const FREE_SHIPPING_RE = /(?:\bfree\s+shipping\b|\bshipping\s*:\s*free\b|ส่งฟรี)/i;
const SHIPPING_COST_RE = /(?:\+\s*)?(?:shipping|delivery|ค่าจัดส่ง|ค่าส่ง)\s*[:：]?\s*((?:[฿$€£₫₱]|US\s*\$|RM|Rp|THB|USD|EUR|GBP)?\s*\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:บาท|฿))?)/i;

const SOLD_RE = /(?:ขายแล้ว\s*([\d.,]+)\s*(พัน|หมื่น|แสน|ล้าน|[km])?\s*\+?|([\d.,]+)\s*(k|m|พัน|หมื่น|rb|jt)?\s*\+?\s*(?:sold|terjual|đã bán))/i;
const RATING_LINE_RE = /^\s*([0-4](?:\.\d)|5(?:\.0))(?:\s*\/\s*5)?\s*$/;
const RATING_RE = /(?:^|\s)([0-4](?:\.\d)|5(?:\.0))(?:\s|$|\/5)/;
const PRICE_CANDIDATE_RE = /(?:[฿$€£₫₱]|US\s*\$|RM|Rp|THB|USD|EUR|GBP)\s*\d[\d,.]*|\d[\d,.]*\s*(?:บาท|฿)/i;
const NOISE_LINE_RE = /^(?:official\s*store|top\s*brand|brand\+|choice|aliexpress\s*choice|plus|free\s*shipping|ส่งฟรี|-\d+%|extra\s*\d+%\s*off.*|flash\s*sale)$/i;

function getOrigin(doc) {
    if (doc && doc.location && doc.location.origin) return doc.location.origin;
    if (typeof location !== 'undefined' && location.origin) return location.origin;
    return 'https://www.aliexpress.com';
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
    const m1 = str.match(ITEM_PATH_ID_RE);
    if (m1) return m1[1];
    const m2 = str.match(ITEM_QUERY_ID_RE);
    return m2 ? m2[1] : null;
}

function getItemUrl(id, origin) {
    const base = origin || getOrigin();
    return `${base}/item/${encodeURIComponent(String(id || ''))}.html`;
}

function normalizeSplitPriceText(raw) {
    if (!raw) return '';
    return String(raw)
        .replace(/\r\n/g, '\n')
        // Join currency codes split across lines from digits (e.g. "THB\n15,490")
        .replace(/\b(THB|USD|EUR|GBP|RM|SGD)\s*\n+\s*(?=\d)/gi, '$1 ')
        // Join currency symbols split across lines from digits (e.g. "US $\n429")
        .replace(/([฿$€£₫₱])\s*\n+\s*(?=\d)/g, '$1')
        // Join split decimal point (e.g. "15,490\n.\n00" or "429\n.\n99")
        .replace(/(\d)[ \t]*\n+[ \t]*\.[ \t]*\n+[ \t]*(\d)/g, '$1.$2')
        .replace(/(\d)[ \t]*\n+[ \t]*(\.\d{1,2})/g, '$1$2')
        .replace(/(\d\.)[ \t]*\n+[ \t]*(\d{1,2})/g, '$1$2')
        // Join range separator split across lines
        .replace(/(\d)[ \t]*\n+[ \t]*(-|–|~|to)[ \t]*\n+[ \t]*((?:[฿$€£₫₱]|US\s*\$|THB|USD|EUR|GBP)?\s*\d)/gi, '$1 $2 $3');
}

function collapseInlineSplitPrice(raw) {
    if (!raw) return '';
    return normalizeSplitPriceText(raw)
        .replace(/[ \t]*\n+[ \t]*/g, ' ')
        .replace(/(\d)\s*\.\s*(\d{1,2})\b/g, '$1.$2')
        .replace(/\s+/g, ' ')
        .trim();
}

function hasMultipleDistinctItems(container) {
    const links = container.querySelectorAll(LINK_SELECTOR);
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
    if (el.matches && el.matches(CARD_SELECTOR)) {
        return el;
    }
    let cur = el;
    let steps = 0;
    while (cur && cur !== root && steps < 8) {
        if (cur.matches && cur.matches(CARD_SELECTOR)) {
            return cur;
        }
        const p = cur.parentElement;
        if (!p || p === root) break;
        if (hasMultipleDistinctItems(p)) return cur;
        if (p.tagName === 'UL' || p.tagName === 'SECTION') return cur;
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

function extractRating(card, rawText, lines) {
    const ratingEl = card.querySelector('[class*="rating" i], [class*="score" i], [class*="star" i]');
    if (ratingEl) {
        const ratingSrc = ratingEl.innerText || ratingEl.textContent || '';
        const m = String(ratingSrc).match(RATING_RE);
        if (m) {
            const val = parseFloat(m[1]);
            if (Number.isFinite(val) && val >= 0 && val <= 5) return val;
        }
    }
    if (Array.isArray(lines)) {
        for (const line of lines) {
            const lm = line.match(RATING_LINE_RE);
            if (lm) {
                const val = parseFloat(lm[1]);
                if (Number.isFinite(val) && val >= 0 && val <= 5) return val;
            }
        }
    }
    const m = String(rawText).match(RATING_RE);
    if (!m) return null;
    const val = parseFloat(m[1]);
    return Number.isFinite(val) && val >= 0 && val <= 5 ? val : null;
}

function extractShippingCost(tile, lines, normalizedRawText) {
    const shipEl = tile && tile.querySelector
        ? tile.querySelector('[class*="shipping" i], [class*="logistics" i], [class*="delivery" i]')
        : null;
    if (shipEl) {
        const shipTxt = collapseInlineSplitPrice(shipEl.innerText || shipEl.textContent || '');
        if (shipTxt && !FREE_SHIPPING_RE.test(shipTxt)) {
            const m = shipTxt.match(SHIPPING_COST_RE);
            if (m) {
                const val = parsePriceNumber(m[1]);
                if (val !== null && val > 0) return val;
            }
        }
    }

    const candidates = Array.isArray(lines) && lines.length ? lines : String(normalizedRawText || '').split('\n');
    for (const line of candidates) {
        if (!line || FREE_SHIPPING_RE.test(line)) continue;
        const m = line.match(SHIPPING_COST_RE);
        if (m) {
            const val = parsePriceNumber(m[1]);
            if (val !== null && val > 0) return val;
        }
    }
    return 0;
}

function addLandedShipping(base, shippingCost) {
    if (base === null || !Number.isFinite(base)) return null;
    if (!shippingCost || !Number.isFinite(shippingCost) || shippingCost <= 0) return base;
    return Math.round((base + shippingCost) * 100) / 100;
}

function extractAliExpressCardSignals(tile, link, id, origin) {
    const rawText = tile.innerText || tile.textContent || '';
    const normalizedRaw = normalizeSplitPriceText(rawText);
    const lines = normalizedRaw
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean);

    const badgeImgs = Array.from(tile.querySelectorAll('img[alt]'))
        .map(img => (img.getAttribute('alt') || '').trim())
        .filter(Boolean);
    const combinedBadgeText = `${normalizedRaw} ${badgeImgs.join(' ')}`;

    const isOfficialMall =
        Boolean(tile.querySelector('[class*="official" i], [class*="top-brand" i], [class*="brand-plus" i], img[alt*="Official" i], img[alt*="Top Brand" i]')) ||
        OFFICIAL_STORE_RE.test(combinedBadgeText);

    const isPreferredSeller =
        Boolean(tile.querySelector('[class*="choice" i], [class*="plus-tag" i], img[alt*="Choice" i], img[alt*="Plus" i]')) ||
        CHOICE_BADGE_RE.test(combinedBadgeText) ||
        lines.some(l => STANDALONE_PREFERRED_LINE_RE.test(l));

    const isOverseas = !LOCAL_SHIP_RE.test(combinedBadgeText);
    const soldCount = parseSoldCount(normalizedRaw);
    const rating = extractRating(tile, normalizedRaw, lines);

    let priceText = '';
    let priceValue = null;
    let priceMax = null;
    let isBaitRange = false;
    let oldPriceValue = null;

    const priceEl = tile.querySelector(
        '[class*="price-sale" i], [class*="price-current" i], [class*="price--current" i], [class*="price" i]'
    );
    if (priceEl) {
        priceText = collapseInlineSplitPrice(priceEl.innerText || priceEl.textContent || '');
    }
    if (!priceText) {
        const priceLine = lines.find(l => !SHIPPING_COST_RE.test(l) && PRICE_CANDIDATE_RE.test(l));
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

    const oldPriceEl = tile.querySelector('[class*="price-original" i], [class*="price-del" i], del, s');
    if (oldPriceEl) {
        const oldTxt = collapseInlineSplitPrice(oldPriceEl.innerText || oldPriceEl.textContent || '');
        const oldVal = parsePriceNumber(oldTxt);
        if (oldVal !== null && (priceValue === null || oldVal > priceValue)) {
            oldPriceValue = oldVal;
        }
    }

    const shippingCost = extractShippingCost(tile, lines, normalizedRaw);
    if (shippingCost > 0 && priceValue !== null) {
        priceValue = addLandedShipping(priceValue, shippingCost);
        priceMax = addLandedShipping(priceMax, shippingCost);
    }

    const nonPriceLines = [];
    for (const line of lines) {
        if (SHIPPING_COST_RE.test(line) && !WELCOME_DEAL_RE.test(line)) continue;
        if (PRICE_CANDIDATE_RE.test(line) && !WELCOME_DEAL_RE.test(line)) continue;
        if (NOISE_LINE_RE.test(line) || STANDALONE_PREFERRED_LINE_RE.test(line)) continue;
        if (SOLD_RE.test(line) && line.length < 28) continue;
        if (RATING_LINE_RE.test(line)) continue;
        nonPriceLines.push(line);
    }

    const welcomeMatch = combinedBadgeText.match(WELCOME_DEAL_RE);
    if (welcomeMatch && !nonPriceLines.some(l => WELCOME_DEAL_RE.test(l))) {
        nonPriceLines.push(welcomeMatch[0]);
    }

    const titleEl = tile.querySelector('[class*="title" i] a, [class*="title" i], h1, h2, h3, a[title]');
    const titleAttr = (titleEl && titleEl.getAttribute && titleEl.getAttribute('title')) ||
        (link && link.getAttribute && link.getAttribute('title')) || '';
    const imgEl = tile.querySelector('img[alt]:not([alt=""])');
    const imgAlt = imgEl ? (imgEl.getAttribute('alt') || '').trim() : '';

    const candidateTitleLine = nonPriceLines.find(l => !WELCOME_DEAL_RE.test(l) && !LOCAL_SHIP_RE.test(l));
    const title = normalizeText(
        titleAttr ||
        (titleEl && (titleEl.innerText || titleEl.textContent)) ||
        candidateTitleLine ||
        nonPriceLines[0] ||
        imgAlt ||
        `Listing ${id}`
    ) || `Listing ${id}`;

    const locEl = tile.querySelector('[class*="location" i], [class*="origin" i]');
    let locationStr = locEl ? (locEl.innerText || locEl.textContent || '').trim() : '';
    if (!locationStr) {
        const localLine = nonPriceLines.find(l => LOCAL_SHIP_RE.test(l));
        if (localLine) locationStr = localLine;
    }
    if (!locationStr) {
        locationStr = isOverseas ? 'Overseas' : 'Local';
    }

    const href = (link && link.getAttribute('href')) || '';
    return {
        id,
        url: href ? resolveUrl(href, origin) : getItemUrl(id, origin),
        title,
        price: priceText || 'N/A',
        priceValue,
        priceMax,
        isBaitRange,
        oldPriceValue,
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

function resolveCardEntry(el, root) {
    const isCard = el.matches && el.matches(CARD_SELECTOR);
    const link = isCard ? el.querySelector(LINK_SELECTOR) : el;
    if (!link) return null;
    const id = getItemId(link.getAttribute('href'));
    if (!id) return null;
    const tile = isCard ? el : findCardContainer(link, root);
    return tile ? { id, tile, link } : null;
}

function harvestVisibleCards(collectedPool, doc = document) {
    const root = doc.querySelector('[role="main"], main') || doc.body || doc;
    const nodes = root.querySelectorAll(`${CARD_SELECTOR}, ${LINK_SELECTOR}`);
    const origin = getOrigin(doc);
    const seenInPass = new Set();
    let newlyAdded = 0;

    for (let i = 0; i < nodes.length; i++) {
        const resolved = resolveCardEntry(nodes[i], root);
        if (!resolved) continue;
        const { id, tile, link } = resolved;
        if (seenInPass.has(id)) continue;
        seenInPass.add(id);

        const cardData = extractAliExpressCardSignals(tile, link, id, origin);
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
    const root = doc.querySelector('[role="main"], main') || doc.body || doc;
    const nodes = root.querySelectorAll(`${CARD_SELECTOR}, ${LINK_SELECTOR}`);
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

function collectJsonLdEntities(doc) {
    const products = [];
    const offers = [];
    const scripts = doc && doc.querySelectorAll ? doc.querySelectorAll('script[type="application/ld+json"]') : [];

    const visit = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        if (Array.isArray(obj)) {
            obj.forEach(visit);
            return;
        }
        const t = obj['@type'];
        const types = Array.isArray(t) ? t : (t ? [t] : []);
        if (types.includes('Product')) products.push(obj);
        if (types.includes('Offer') || types.includes('AggregateOffer')) offers.push(obj);
        if (Array.isArray(obj['@graph'])) obj['@graph'].forEach(visit);
    };

    for (let i = 0; i < scripts.length; i++) {
        const txt = (scripts[i].textContent || '').trim();
        if (!txt) continue;
        try {
            visit(JSON.parse(txt));
        } catch {}
    }
    return { products, offers };
}

function parseCurrentPdp(doc = document) {
    const pathname = (doc && doc.location && doc.location.pathname) ||
        (typeof location !== 'undefined' ? location.pathname : '');
    if (aliexpressAdapter.isFeedPage(pathname)) return null;

    const href = (doc && doc.location && doc.location.href) ||
        (typeof location !== 'undefined' ? location.href : pathname);
    const id = getItemId(href);
    const html = doc && doc.documentElement ? doc.documentElement.outerHTML : '';
    const { products, offers: standaloneOffers } = collectJsonLdEntities(doc);

    let title = '';
    let description = '';
    let price = '';
    let priceAmount = null;
    let priceMax = null;
    let isBaitRange = false;
    let rating = null;
    const specs = [];

    const applyOffer = (offerObj) => {
        if (!offerObj || typeof offerObj !== 'object' || priceAmount !== null) return;
        const low = parseFloat(offerObj.lowPrice ?? offerObj.price);
        const high = parseFloat(offerObj.highPrice ?? offerObj.price);
        if (Number.isFinite(low)) {
            priceAmount = low;
            priceMax = Number.isFinite(high) ? high : low;
            isBaitRange = priceMax > priceAmount * 1.35;
            price = price || `${offerObj.priceCurrency ? `${offerObj.priceCurrency} ` : ''}${offerObj.lowPrice ?? offerObj.price}`.trim();
        }
    };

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
        const prodOffers = Array.isArray(prod.offers) ? prod.offers : (prod.offers ? [prod.offers] : []);
        for (const o of prodOffers) applyOffer(o);
    }

    for (const offer of standaloneOffers) {
        applyOffer(offer);
    }

    const main = doc && doc.querySelector ? (doc.querySelector('[role="main"], main, #root') || doc.body) : null;
    const rawPageText = main ? (main.innerText || main.textContent || '') : '';
    const pageText = normalizeSplitPriceText(rawPageText);

    if (!title && main) {
        const h1 = main.querySelector('h1, [data-pl="product-title"], [class*="product-title" i], [class*="title--wrap" i]');
        if (h1) title = normalizeText(h1.innerText || h1.textContent || '');
    }
    if (!title && html) {
        title = normalizeText(extractMetaContent(html, 'og:title'));
    }

    if (!description && main) {
        const descEl = main.querySelector('[class*="product-description" i], [class*="detail-desc" i], [id*="description" i]');
        if (descEl) description = (descEl.innerText || descEl.textContent || '').trim();
    }
    if (!description && html) {
        description = extractMetaContent(html, ['og:description', 'description']) || '';
    }

    if (priceAmount === null && main) {
        const priceEl = main.querySelector(
            '[class*="price--current" i], [class*="product-price-current" i], [class*="uniform-banner-box-price" i], [class*="price" i]'
        );
        const priceSrc = priceEl ? collapseInlineSplitPrice(priceEl.innerText || priceEl.textContent || '') : '';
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

    if (priceAmount === null && html) {
        const metaPrice = extractMetaContent(html, ['product:price:amount', 'og:price:amount']);
        const parsedMeta = parsePriceNumber(metaPrice);
        if (parsedMeta !== null) {
            priceAmount = parsedMeta;
            priceMax = parsedMeta;
            price = price || String(metaPrice).trim();
        }
    }

    const shippingCost = extractShippingCost(main, pageText.split('\n').map(l => l.trim()).filter(Boolean), pageText);
    if (shippingCost > 0 && priceAmount !== null) {
        priceAmount = addLandedShipping(priceAmount, shippingCost);
        priceMax = addLandedShipping(priceMax, shippingCost);
    }

    if (main && main.querySelectorAll) {
        const specNodes = main.querySelectorAll(
            '[class*="specification" i] li, [class*="specification" i] tr, [class*="product-prop" i] li'
        );
        for (let i = 0; i < specNodes.length; i++) {
            const txt = (specNodes[i].innerText || specNodes[i].textContent || '').trim();
            const colonIdx = txt.indexOf(':');
            if (colonIdx > 0) {
                const k = txt.slice(0, colonIdx).trim();
                const v = txt.slice(colonIdx + 1).trim();
                if (k && v) specs.push([k, v]);
            }
        }
    }

    const isOfficialMall = OFFICIAL_STORE_RE.test(pageText);
    const isPreferredSeller = CHOICE_BADGE_RE.test(pageText);
    const isOverseas = !LOCAL_SHIP_RE.test(pageText);
    const soldCount = parseSoldCount(pageText);
    if (rating === null) rating = extractRating(main || { querySelector: () => null }, pageText, pageText.split('\n').map(l => l.trim()));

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
        location: isOverseas ? 'Overseas' : 'Local',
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
        if (/\b(?:disabled|comet-pagination-disabled)\b/i.test(cls)) return true;
    }
    if (el.classList && typeof el.classList.contains === 'function') {
        if (el.classList.contains('disabled') || el.classList.contains('comet-pagination-disabled')) {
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
        const activeBtn = doc.querySelector('.comet-pagination-item-active, [aria-current="page"]');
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
        '.comet-pagination-next:not(.comet-pagination-disabled), button[aria-label*="next" i], a[aria-label*="next" i]'
    );
    if (!nextBtn || isPaginationDisabled(nextBtn) || (nextBtn.parentElement && isPaginationDisabled(nextBtn.parentElement))) {
        return false;
    }
    if (typeof nextBtn.click === 'function') {
        nextBtn.click();
    }
    return true;
}

export const aliexpressAdapter = {
    id: 'aliexpress',
    name: 'AliExpress',
    badge: 'AliExpress',
    paginationMode: 'paged',
    defaultHideNonMatches: true,
    supportsBackgroundFetch: false,

    matchesHost(hostname) {
        return ALIEXPRESS_HOST_RE.test(hostname || '');
    },

    isActivePage() {
        return true;
    },

    isFeedPage(pathname) {
        return !ALIEXPRESS_PDP_PATH_RE.test(pathname || '');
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
