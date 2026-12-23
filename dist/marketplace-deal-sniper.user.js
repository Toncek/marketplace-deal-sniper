// ==UserScript==
// @name         Marketplace Deal Sniper
// @namespace    marketplace-deal-sniper
// @version      3.0.0
// @description  Modular deal-valuation sniper for Facebook Marketplace, Shopee, Lazada, AliExpress, Kaidee, Carousell & eBay.
// @author       Anton Skapik
// @license      MIT
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_openInTab
// @grant        unsafeWindow
// @run-at       document-start
// @downloadURL  https://raw.githubusercontent.com/Toncek/marketplace-deal-sniper/main/dist/marketplace-deal-sniper.user.js
// @updateURL    https://raw.githubusercontent.com/Toncek/marketplace-deal-sniper/main/dist/marketplace-deal-sniper.user.js
// @match        https://www.facebook.com/*
// @match        https://m.facebook.com/*
// @match        https://facebook.com/*
// @match        https://web.facebook.com/*
// @match        https://*.shopee.co.th/*
// @match        https://shopee.co.th/*
// @match        https://*.shopee.sg/*
// @match        https://shopee.sg/*
// @match        https://*.shopee.com.my/*
// @match        https://shopee.com.my/*
// @match        https://*.shopee.ph/*
// @match        https://shopee.ph/*
// @match        https://*.shopee.vn/*
// @match        https://shopee.vn/*
// @match        https://*.shopee.co.id/*
// @match        https://shopee.co.id/*
// @match        https://*.lazada.co.th/*
// @match        https://lazada.co.th/*
// @match        https://*.lazada.sg/*
// @match        https://lazada.sg/*
// @match        https://*.lazada.com.my/*
// @match        https://lazada.com.my/*
// @match        https://*.lazada.com.ph/*
// @match        https://lazada.com.ph/*
// @match        https://*.lazada.vn/*
// @match        https://lazada.vn/*
// @match        https://*.lazada.co.id/*
// @match        https://lazada.co.id/*
// @match        https://*.aliexpress.com/*
// @match        https://aliexpress.com/*
// @match        https://*.aliexpress.us/*
// @match        https://aliexpress.us/*
// @match        https://*.kaidee.com/*
// @match        https://kaidee.com/*
// @match        https://*.carousell.com/*
// @match        https://carousell.com/*
// @match        https://*.carousell.sg/*
// @match        https://carousell.sg/*
// @match        https://*.ebay.com/*
// @match        https://ebay.com/*
// @match        https://*.ebay.co.uk/*
// @match        https://ebay.co.uk/*
// @match        https://*.ebay.de/*
// @match        https://ebay.de/*
// ==/UserScript==

(() => {
  'use strict';
  const __modules = {
  "adapters/aliexpress.js": function (__require, exports, module) {
Object.defineProperty(exports, "aliexpressAdapter", { enumerable: true, get: () => aliexpressAdapter });
const { normalizeText, extractMetaContent } = __require("core/text.js");
const { parsePriceNumber, parsePriceRange } = __require("core/pricing.js");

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

const aliexpressAdapter = {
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

  },
  "adapters/facebook-marketplace.js": function (__require, exports, module) {
Object.defineProperty(exports, "facebookMarketplaceAdapter", { enumerable: true, get: () => facebookMarketplaceAdapter });
const { decodeHtmlEntities, extractMetaContent, formatEnum, safeJsonStringUnescape } = __require("core/text.js");
const { PRICE_LINE_RE, parsePriceNumber } = __require("core/pricing.js");

const ITEM_PATH_RE = /\/marketplace\/item\/(\d+)/;
const CARD_SOLD_LINE_RE = /^(?:sold|pending|ขายแล้ว|รอดำเนินการ|ติดจอง)$/i;
const BADGE_LINE_RE = /^(?:just listed|sponsored|ships to you|available|new|promot(?:ed|ion)|เพิ่งลงขาย|ได้รับการสนับสนุน|จัดส่งให้คุณได้|ใหม่)$/i;

function getOrigin(doc) {
    if (doc && doc.location && doc.location.origin) return doc.location.origin;
    if (typeof location !== 'undefined' && location.origin) return location.origin;
    return 'https://www.facebook.com';
}

function getItemId(href) {
    const m = href && String(href).match(ITEM_PATH_RE);
    return m ? m[1] : null;
}

function getItemUrl(id, origin) {
    const base = origin || getOrigin();
    return `${base}/marketplace/item/${encodeURIComponent(String(id))}/`;
}

function hasMultipleDistinctItems(container) {
    const links = container.querySelectorAll('a[href*="/marketplace/item/"]');
    let firstId = null;
    for (let i = 0; i < links.length; i++) {
        const id = getItemId(links[i].getAttribute('href'));
        if (!id) continue;
        if (firstId === null) firstId = id;
        else if (id !== firstId) return true;
    }
    return false;
}

function findTileContainer(anchor, root) {
    let cur = anchor;
    let steps = 0;
    while (cur && cur !== root && steps < 10) {
        const p = cur.parentElement;
        if (!p || p === root) break;
        // Never walk up into a wide multi-column section wrapper
        if (p.offsetWidth > 580 && cur.offsetWidth > 0 && cur.offsetWidth <= 460 && hasMultipleDistinctItems(p)) {
            return cur;
        }
        if (hasMultipleDistinctItems(p)) return cur;
        if (p.offsetWidth > 620 && p.offsetHeight > 680) return cur;
        cur = p;
        steps++;
    }
    return anchor;
}

function harvestVisibleCards(collectedPool, doc = document) {
    const root = doc.querySelector('[role="main"]') || doc.body || doc;
    const links = root.querySelectorAll('a[href*="/marketplace/item/"]');
    const origin = getOrigin(doc);
    let newlyAdded = 0;

    for (let i = 0; i < links.length; i++) {
        const link = links[i];
        const id = getItemId(link.getAttribute('href'));
        if (!id) continue;

        const tile = findTileContainer(link, root);
        if (!tile) continue;

        const rawText = tile.innerText || tile.textContent || '';
        const lines = rawText
            .split('\n')
            .map(l => l.trim())
            .filter(l => l && !l.startsWith('★ ') && !l.startsWith('🔍 '));

        let priceText = '';
        let priceValue = null;
        let oldPriceValue = null;
        let cardSold = false;
        const nonPriceLines = [];

        for (const line of lines) {
            if (CARD_SOLD_LINE_RE.test(line)) {
                cardSold = true;
                continue;
            }
            // Consume ALL pure price lines so strikethrough previous prices never become cardTitle!
            if (PRICE_LINE_RE.test(line)) {
                const pVal = parsePriceNumber(line);
                if (!priceText) {
                    priceText = line.split(/\s{2,}/)[0];
                    priceValue = pVal;
                } else if (pVal !== null && (oldPriceValue === null || pVal > oldPriceValue)) {
                    oldPriceValue = pVal;
                }
                continue;
            }
            if (BADGE_LINE_RE.test(line)) continue;
            nonPriceLines.push(line);
        }

        // Fallback to aria-label / img[alt] if FB virtualized or hid text lines
        if (nonPriceLines.length === 0) {
            const aria = (link.getAttribute('aria-label') || '').trim();
            const img = tile.querySelector('img[alt]');
            const alt = img ? (img.getAttribute('alt') || '').trim() : '';
            const fbText = aria || alt;
            if (fbText) nonPriceLines.push(fbText);
        }

        const cardTitle = nonPriceLines[0] || `Listing ${id}`;
        const cardLocation = nonPriceLines.length > 1 ? nonPriceLines[nonPriceLines.length - 1] : '';
        const itemUrl = `${origin}/marketplace/item/${id}/`;

        const existing = collectedPool.get(id);
        if (!existing) {
            collectedPool.set(id, {
                id,
                url: itemUrl,
                title: cardTitle,
                price: priceText || 'N/A',
                priceValue,
                oldPriceValue,
                cardSold,
                location: cardLocation,
                nonPriceLines,
                orderSeen: collectedPool.size,
            });
            newlyAdded++;
        } else {
            if (existing.priceValue === null && priceValue !== null) {
                existing.price = priceText;
                existing.priceValue = priceValue;
            }
            if (cardSold) existing.cardSold = true;
            if (existing.title.startsWith('Listing ') && !cardTitle.startsWith('Listing ')) {
                existing.title = cardTitle;
                existing.nonPriceLines = nonPriceLines;
            }
        }
    }
    return newlyAdded;
}

function getLiveTileMap(doc = document) {
    const map = new Map();
    const root = doc.querySelector('[role="main"]') || doc.body || doc;
    const links = root.querySelectorAll('a[href*="/marketplace/item/"]');
    for (let i = 0; i < links.length; i++) {
        const id = getItemId(links[i].getAttribute('href'));
        if (!id || map.has(id)) continue;
        const tile = findTileContainer(links[i], root);
        if (tile) map.set(id, tile);
    }
    return map;
}

function getScrollTarget(doc = document, win = window) {
    const main = doc.querySelector('[role="main"]');
    let cur = main;
    while (cur && cur !== doc.body && cur !== doc.documentElement) {
        if (win && typeof win.getComputedStyle === 'function') {
            const st = win.getComputedStyle(cur);
            if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && cur.scrollHeight > cur.clientHeight + 200) {
                return cur;
            }
        }
        cur = cur.parentElement;
    }
    return doc.scrollingElement || doc.documentElement || win;
}

function parseListingHtml(html, itemId) {
    const idStr = String(itemId || '');
    const candidates = [];
    const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
    let match;

    // Iterative stack walk so 45+ level Comet __bbox Relay trees are never truncated
    function walkIterative(rootObj) {
        const stack = [rootObj];
        const seen = new Set();
        let visited = 0;

        while (stack.length > 0 && visited < 350000) {
            const node = stack.pop();
            if (!node || typeof node !== 'object') continue;
            if (seen.has(node)) continue;
            seen.add(node);
            visited++;

            if (Array.isArray(node)) {
                for (let i = node.length - 1; i >= 0; i--) {
                    const el = node[i];
                    if (el && typeof el === 'object') stack.push(el);
                }
                continue;
            }

            const idMatch = idStr !== '' && (String(node.id || '') === idStr || String(node.listing_id || '') === idStr);
            const hasDesc = Boolean(
                (node.redacted_description && typeof node.redacted_description.text === 'string') ||
                (node.description && typeof node.description.text === 'string' && (node.listing_price || node.marketplace_listing_title))
            );
            const hasTitle = typeof node.marketplace_listing_title === 'string' || typeof node.base_marketplace_listing_title === 'string';
            const hasPdp = Boolean(node.pdp_display_sections || node.attribute_data);
            const hasState = typeof node.is_sold === 'boolean' || typeof node.is_pending === 'boolean';

            if (idMatch || hasDesc || hasTitle || (hasPdp && node.listing_price)) {
                let score = 0;
                if (idMatch) score += 100;
                if (hasDesc) score += 90;
                if (hasTitle) score += 50;
                if (hasPdp) score += 40;
                if (hasState) score += 25;
                if (node.listing_price) score += 25;
                if (node.creation_time) score += 15;
                if (score >= 70) candidates.push({ score, node });
            }

            const keys = Object.keys(node);
            for (let i = keys.length - 1; i >= 0; i--) {
                const v = node[keys[i]];
                if (v && typeof v === 'object') stack.push(v);
            }
        }
    }

    while ((match = scriptRe.exec(html)) !== null) {
        const raw = match[1];
        if (!raw || raw.length < 40) continue;
        if (
            (!idStr || !raw.includes(idStr)) &&
            !raw.includes('redacted_description') &&
            !raw.includes('marketplace_listing_title') &&
            !raw.includes('pdp_display_sections')
        ) {
            continue;
        }
        const trimmed = raw.trim();
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try { walkIterative(JSON.parse(trimmed)); } catch {}
        }
    }

    candidates.sort((a, b) => b.score - a.score);

    const result = {
        ts: Date.now(),
        status: 'empty',
        title: '',
        price: '',
        priceAmount: null,
        prevPriceAmount: null,
        location: '',
        description: '',
        isSold: false,
        isPending: false,
        creationTime: null,
        sellerName: '',
        sellerJoinTime: null,
        photoCount: null,
        specs: [],
    };

    const specMap = new Map();
    const addSpec = (k, v) => {
        if (!k || v === null || v === undefined) return;
        const ks = String(k).trim();
        const vs = String(v).trim();
        if (ks && vs && !specMap.has(ks.toLowerCase())) specMap.set(ks.toLowerCase(), [ks, vs]);
    };

    let foundListingNode = false;

    for (const { node } of candidates.slice(0, 12)) {
        foundListingNode = true;
        if (!result.title) {
            result.title = node.marketplace_listing_title || node.base_marketplace_listing_title || node.custom_title || '';
        }
        if (node.listing_price) {
            if (!result.price && node.listing_price.formatted_amount) {
                result.price = node.listing_price.formatted_amount;
            }
            if (result.priceAmount === null && node.listing_price.amount !== undefined) {
                const amt = parseFloat(node.listing_price.amount);
                if (Number.isFinite(amt)) result.priceAmount = amt;
            }
        }
        if (!result.price && node.formatted_price && node.formatted_price.text) {
            result.price = node.formatted_price.text;
        }
        if (result.prevPriceAmount === null && node.strikethrough_price && node.strikethrough_price.amount !== undefined) {
            const pAmt = parseFloat(node.strikethrough_price.amount);
            if (Number.isFinite(pAmt)) result.prevPriceAmount = pAmt;
        }
        if (node.is_sold === true) result.isSold = true;
        if (node.is_pending === true) result.isPending = true;
        if (node.is_live === false) result.isSold = true;

        if (!result.creationTime && typeof node.creation_time === 'number' && node.creation_time > 1500000000) {
            result.creationTime = node.creation_time;
        }
        if (result.photoCount === null && Array.isArray(node.listing_photos)) {
            result.photoCount = node.listing_photos.length;
        }
        if (node.marketplace_listing_seller && typeof node.marketplace_listing_seller === 'object') {
            const s = node.marketplace_listing_seller;
            if (!result.sellerName && s.name) result.sellerName = String(s.name);
            const jt = s.join_time || s.created_time;
            if (!result.sellerJoinTime && typeof jt === 'number' && jt > 1100000000) {
                result.sellerJoinTime = jt;
            }
        }
        if (!result.location) {
            const rg = node.location && node.location.reverse_geocode;
            result.location =
                (node.location_text && node.location_text.text) ||
                (rg && rg.city_page && rg.city_page.display_name) ||
                (rg && rg.city ? [rg.city, rg.state].filter(Boolean).join(', ') : '') ||
                '';
        }
        if (!result.description) {
            if (node.redacted_description && typeof node.redacted_description.text === 'string') {
                result.description = node.redacted_description.text.trim();
            } else if (node.description && typeof node.description.text === 'string') {
                result.description = node.description.text.trim();
            }
        }
        if (Array.isArray(node.attribute_data)) {
            for (const attr of node.attribute_data) {
                if (attr && (attr.attribute_name || attr.label) && (attr.value || attr.display_value)) {
                    addSpec(attr.attribute_name || attr.label, attr.value || attr.display_value);
                }
            }
        }
        if (Array.isArray(node.pdp_display_sections)) {
            for (const sec of node.pdp_display_sections) {
                if (!sec || typeof sec !== 'object') continue;
                if (Array.isArray(sec.pdp_fields)) {
                    for (const f of sec.pdp_fields) {
                        if (f && f.display_label && f.display_value) addSpec(f.display_label, f.display_value);
                    }
                }
            }
        }
        if (Array.isArray(node.delivery_types) && node.delivery_types.length) {
            addSpec('Delivery', node.delivery_types.map(formatEnum).join(', '));
        }
        for (const [prop, label] of [['condition', 'Condition'], ['item_condition', 'Condition'], ['brand', 'Brand'], ['model', 'Model'], ['color', 'Color']]) {
            const v = node[prop];
            if (v && typeof v !== 'object') addSpec(label, /^[A-Z0-9_]+$/.test(String(v)) ? formatEnum(String(v)) : String(v));
        }
    }

    // Raw JSON regex fallback in case FB wrapped JSON inside JS calls or split chunks
    if (!result.description) {
        const rawDesc = html.match(/"redacted_description"\s*:\s*\{\s*"text"\s*:\s*"((?:\\.|[^"\\])*)"/);
        if (rawDesc && rawDesc[1]) {
            result.description = safeJsonStringUnescape(rawDesc[1]).trim();
            foundListingNode = true;
        }
    }
    if (!result.title) {
        const rawTitle = html.match(/"marketplace_listing_title"\s*:\s*"((?:\\.|[^"\\])*)"/);
        if (rawTitle && rawTitle[1]) {
            result.title = safeJsonStringUnescape(rawTitle[1]).trim();
            foundListingNode = true;
        }
    }
    if (result.priceAmount === null) {
        const rawAmt = html.match(/"listing_price"\s*:\s*\{[^{}]*"amount"\s*:\s*"([\d.]+)"/);
        if (rawAmt && rawAmt[1]) {
            const amt = parseFloat(rawAmt[1]);
            if (Number.isFinite(amt)) result.priceAmount = amt;
        }
    }
    if (!result.creationTime) {
        const rawCt = html.match(/"creation_time"\s*:\s*(1[6-9]\d{8})\b/);
        if (rawCt) result.creationTime = parseInt(rawCt[1], 10);
    }
    if (!result.isSold && /"is_sold"\s*:\s*true\b/.test(html)) result.isSold = true;
    if (!result.isPending && /"is_pending"\s*:\s*true\b/.test(html)) result.isPending = true;

    // Order-independent OpenGraph meta fallback
    if (!result.description) {
        const ogDesc = extractMetaContent(html, 'og:description') || extractMetaContent(html, 'description');
        if (ogDesc) result.description = ogDesc;
    }
    if (!result.title) {
        const ogTitle = extractMetaContent(html, 'og:title');
        if (ogTitle) result.title = ogTitle.replace(/\s*[|\-–]\s*Facebook.*$/i, '').trim();
    }

    if (result.title) result.title = decodeHtmlEntities(result.title);
    if (result.description) result.description = decodeHtmlEntities(result.description);

    result.specs = Array.from(specMap.values());
    // Mark 'ok' even when seller left description blank, as long as we parsed the listing page
    result.status = (foundListingNode || result.title || result.description || result.specs.length > 0) ? 'ok' : 'empty';
    return result;
}

async function fetchListing(snap) {
    const id = typeof snap === 'string' ? snap : snap && snap.id;
    if (!id) {
        return {
            ts: Date.now(),
            status: 'error',
            error: 'Missing listing id',
            title: '',
            price: '',
            priceAmount: null,
            location: '',
            description: '',
            specs: [],
        };
    }

    const fetchUrl = getItemUrl(id);
    try {
        const resp = await fetch(fetchUrl, {
            credentials: 'include',
            headers: { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
        });
        if (resp.status === 429) {
            return {
                ts: Date.now(),
                status: 'error',
                error: 'RATE_LIMIT',
                rateLimited: true,
                title: '',
                price: '',
                priceAmount: null,
                location: '',
                description: '',
                specs: [],
            };
        }
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const html = await resp.text();
        return parseListingHtml(html, id);
    } catch (err) {
        return {
            ts: Date.now(),
            status: 'error',
            error: (err && err.message) || 'Fetch failed',
            title: '',
            price: '',
            priceAmount: null,
            location: '',
            description: '',
            specs: [],
        };
    }
}

function parseCurrentPdp(doc = document) {
    const pathname = (doc && doc.location && doc.location.pathname) ||
        (typeof location !== 'undefined' ? location.pathname : '');
    if (!pathname.startsWith('/marketplace/item/')) return null;

    const href = (doc && doc.location && doc.location.href) ||
        (typeof location !== 'undefined' ? location.href : pathname);
    const itemId = getItemId(href);
    const html = doc && doc.documentElement ? doc.documentElement.outerHTML : '';
    const parsed = html ? parseListingHtml(html, itemId || '') : {
        ts: Date.now(),
        status: 'empty',
        title: '',
        price: '',
        priceAmount: null,
        prevPriceAmount: null,
        location: '',
        description: '',
        isSold: false,
        isPending: false,
        creationTime: null,
        sellerName: '',
        sellerJoinTime: null,
        photoCount: null,
        specs: [],
    };

    // Supplement with live SPA DOM if Relay hydration replaced script content
    const main = doc && doc.querySelector ? (doc.querySelector('[role="main"]') || doc.body) : null;
    if (main) {
        if (!parsed.title) {
            const h1 = main.querySelector('h1');
            if (h1) parsed.title = (h1.innerText || h1.textContent || '').trim();
        }
        if (parsed.priceAmount === null) {
            const rawLines = (main.innerText || main.textContent || '').split('\n').map(l => l.trim());
            for (const line of rawLines) {
                if (PRICE_LINE_RE.test(line)) {
                    const pVal = parsePriceNumber(line);
                    if (pVal !== null) {
                        parsed.price = parsed.price || line;
                        parsed.priceAmount = pVal;
                        break;
                    }
                }
            }
        }
        if (parsed.title || parsed.description || parsed.priceAmount !== null) {
            parsed.status = 'ok';
        }
    }

    return {
        id: itemId,
        url: itemId ? getItemUrl(itemId, getOrigin(doc)) : href,
        ...parsed,
    };
}

const facebookMarketplaceAdapter = {
    id: 'facebook_marketplace',
    name: 'Facebook Marketplace',
    badge: 'FB Marketplace',
    paginationMode: 'scroll',
    defaultHideNonMatches: false,
    supportsBackgroundFetch: true,

    matchesHost(hostname) {
        return /^(?:www\.|web\.|m\.)?facebook\.com$/i.test(hostname || '');
    },

    isActivePage(pathname) {
        return typeof pathname === 'string' && pathname.startsWith('/marketplace');
    },

    isFeedPage(pathname) {
        return typeof pathname === 'string' &&
            pathname.startsWith('/marketplace') &&
            !pathname.startsWith('/marketplace/item/');
    },

    getItemId,
    getItemUrl,
    harvestVisibleCards,
    getLiveTileMap,
    getScrollTarget,
    parseListingHtml,
    fetchListing,
    parseCurrentPdp,
};

  },
  "adapters/generic-classifieds.js": function (__require, exports, module) {
Object.defineProperty(exports, "genericClassifiedsAdapter", { enumerable: true, get: () => genericClassifiedsAdapter });
const { decodeHtmlEntities, extractMetaContent, normalizeText } = __require("core/text.js");
const { PRICE_LINE_RE, parsePriceNumber, parsePriceRange } = __require("core/pricing.js");

const GENERIC_HOST_RE = /(?:^|\.)(?:kaidee\.com|carousell\.(?:com|sg|com\.my|ph)|ebay\.(?:com|co\.uk|de|com\.au))$/i;
const GENERIC_PDP_PATH_RE = /(?:^|\/)(?:product(?:[-/]|$)|p\/|itm\/)/i;

const EBAY_ITM_RE = /\/itm\/(?:[^/?#]+\/)?(\d+)/i;
const CAROUSELL_P_RE = /\/p\/([^/?#]+)/i;
const KAIDEE_PROD_RE = /\/product[-/]([a-z0-9_-]+)/i;
const ITEM_LINK_SELECTOR = 'a[href*="/product/"], a[href*="/product-"], a[href*="/p/"], a[href*="/itm/"]';
const PRICE_CANDIDATE_RE = /(?:[฿$€£]|US\s*\$|S\$|RM|AU\s*\$|THB|USD|GBP|EUR)\s*\d[\d,.]*|\d[\d,.]*\s*(?:บาท|฿)/i;
const SOLD_LINE_RE = /^(?:sold|reserved|ขายแล้ว|ปิดการขาย)$/i;

function getOrigin(doc) {
    if (doc && doc.location && doc.location.origin) return doc.location.origin;
    if (typeof location !== 'undefined' && location.origin) return location.origin;
    return 'https://www.kaidee.com';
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

    const ebayMatch = str.match(EBAY_ITM_RE);
    if (ebayMatch) return ebayMatch[1];

    const kaideeMatch = str.match(KAIDEE_PROD_RE);
    if (kaideeMatch) return kaideeMatch[1];

    const carousellMatch = str.match(CAROUSELL_P_RE);
    if (carousellMatch) {
        const slug = carousellMatch[1].replace(/\/$/, '');
        const trailingId = slug.match(/-(\d+)$/);
        return trailingId ? trailingId[1] : slug;
    }

    return null;
}

function getItemUrl(id, origin) {
    const base = origin || getOrigin();
    const sId = String(id || '');
    if (/ebay\./i.test(base)) return `${base}/itm/${encodeURIComponent(sId)}`;
    if (/carousell\./i.test(base)) return `${base}/p/${encodeURIComponent(sId)}/`;
    return `${base}/product/${encodeURIComponent(sId)}`;
}

function hasMultipleDistinctItems(container) {
    const links = container.querySelectorAll(ITEM_LINK_SELECTOR);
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
        if (cur.matches && cur.matches('.s-item, [data-testid*="listing-card" i], [data-testid*="product" i]')) {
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

function harvestVisibleCards(collectedPool, doc = document) {
    const root = doc.querySelector('[role="main"], main') || doc.body || doc;
    const links = root.querySelectorAll(ITEM_LINK_SELECTOR);
    const origin = getOrigin(doc);
    let newlyAdded = 0;

    for (let i = 0; i < links.length; i++) {
        const link = links[i];
        const href = link.getAttribute('href') || '';
        const id = getItemId(href);
        if (!id) continue;

        const tile = findCardContainer(link, root);
        if (!tile) continue;

        const rawText = tile.innerText || tile.textContent || '';
        const lines = rawText
            .split('\n')
            .map(l => l.trim())
            .filter(Boolean);

        let priceText = '';
        let priceValue = null;
        let priceMax = null;
        let isBaitRange = false;
        let cardSold = false;
        const nonPriceLines = [];

        for (const line of lines) {
            if (SOLD_LINE_RE.test(line)) {
                cardSold = true;
                continue;
            }
            if (PRICE_LINE_RE.test(line) || PRICE_CANDIDATE_RE.test(line)) {
                if (!priceText) {
                    priceText = line;
                    const range = typeof parsePriceRange === 'function' ? parsePriceRange(line) : null;
                    if (range && Number.isFinite(range.min)) {
                        priceValue = range.min;
                        priceMax = Number.isFinite(range.max) ? range.max : range.min;
                        isBaitRange = Boolean(range.isBaitRange);
                    } else {
                        const pVal = parsePriceNumber(line);
                        if (pVal !== null) {
                            priceValue = pVal;
                            priceMax = pVal;
                        }
                    }
                }
                continue;
            }
            nonPriceLines.push(line);
        }

        const titleEl = tile.querySelector('.s-item__title, h2, h3, [data-testid*="title" i]');
        const imgEl = tile.querySelector('img[alt]:not([alt=""])');
        const imgAlt = imgEl ? (imgEl.getAttribute('alt') || '').trim() : '';
        const title = normalizeText(
            (titleEl && (titleEl.innerText || titleEl.textContent)) ||
            nonPriceLines[0] ||
            imgAlt ||
            `Listing ${id}`
        ) || `Listing ${id}`;

        const locEl = tile.querySelector('.s-item__location, [class*="location" i]');
        let cardLocation = locEl ? (locEl.innerText || locEl.textContent || '').trim() : '';
        if (!cardLocation && nonPriceLines.length > 1) {
            const tail = nonPriceLines[nonPriceLines.length - 1];
            if (tail && tail !== title) cardLocation = tail;
        }

        const existing = collectedPool.get(id);
        if (!existing) {
            collectedPool.set(id, {
                id,
                url: resolveUrl(href, origin),
                title,
                price: priceText || 'N/A',
                priceValue,
                priceMax,
                isBaitRange,
                oldPriceValue: null,
                cardSold,
                location: cardLocation,
                nonPriceLines: nonPriceLines.length ? nonPriceLines : [title],
                orderSeen: collectedPool.size,
            });
            newlyAdded++;
        } else {
            if (existing.priceValue === null && priceValue !== null) {
                existing.price = priceText;
                existing.priceValue = priceValue;
                existing.priceMax = priceMax;
                existing.isBaitRange = isBaitRange;
            }
            if (cardSold) existing.cardSold = true;
            if (existing.title.startsWith('Listing ') && !title.startsWith('Listing ')) {
                existing.title = title;
                existing.nonPriceLines = nonPriceLines.length ? nonPriceLines : [title];
            }
        }
    }
    return newlyAdded;
}

function getLiveTileMap(doc = document) {
    const map = new Map();
    const root = doc.querySelector('[role="main"], main') || doc.body || doc;
    const links = root.querySelectorAll(ITEM_LINK_SELECTOR);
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

function collectJsonLdNodes(rawScripts) {
    const products = [];
    const offersList = [];

    const visit = (node) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
            node.forEach(visit);
            return;
        }
        const t = node['@type'];
        const types = Array.isArray(t) ? t : (t ? [t] : []);
        if (types.includes('Product')) products.push(node);
        if (types.includes('Offer') || types.includes('AggregateOffer')) offersList.push(node);
        if (Array.isArray(node['@graph'])) node['@graph'].forEach(visit);
    };

    for (const raw of rawScripts) {
        const txt = (raw || '').trim();
        if (!txt) continue;
        try {
            visit(JSON.parse(txt));
        } catch {}
    }

    return { products, offersList };
}

function parseJsonLdProduct(htmlOrDoc) {
    const isHtmlString = typeof htmlOrDoc === 'string';
    const html = isHtmlString
        ? htmlOrDoc
        : (htmlOrDoc && htmlOrDoc.documentElement ? htmlOrDoc.documentElement.outerHTML : '');

    const rawScripts = [];
    if (isHtmlString) {
        const scriptRe = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
        let m;
        while ((m = scriptRe.exec(htmlOrDoc)) !== null) {
            rawScripts.push(m[1]);
        }
    } else if (htmlOrDoc && typeof htmlOrDoc.querySelectorAll === 'function') {
        const els = htmlOrDoc.querySelectorAll('script[type="application/ld+json"]');
        for (let i = 0; i < els.length; i++) {
            rawScripts.push(els[i].textContent || '');
        }
    }

    const { products, offersList } = collectJsonLdNodes(rawScripts);

    const result = {
        ts: Date.now(),
        status: 'empty',
        title: '',
        price: '',
        priceAmount: null,
        priceMax: null,
        isBaitRange: false,
        currency: '',
        location: '',
        description: '',
        isSold: false,
        isPending: false,
        sellerName: '',
        specs: [],
    };

    const specMap = new Map();
    const addSpec = (k, v) => {
        if (!k || v === null || v === undefined) return;
        const ks = String(k).trim();
        const vs = String(v).trim();
        if (ks && vs && !specMap.has(ks.toLowerCase())) specMap.set(ks.toLowerCase(), [ks, vs]);
    };

    const applyOffer = (offer) => {
        if (!offer || typeof offer !== 'object') return;
        if (!result.currency && offer.priceCurrency) {
            result.currency = String(offer.priceCurrency);
        }
        const lowRaw = offer.lowPrice ?? offer.price;
        const highRaw = offer.highPrice ?? offer.price;
        const low = lowRaw !== undefined ? parseFloat(String(lowRaw).replace(/,/g, '')) : NaN;
        const high = highRaw !== undefined ? parseFloat(String(highRaw).replace(/,/g, '')) : NaN;
        if (result.priceAmount === null && Number.isFinite(low)) {
            result.priceAmount = low;
            result.priceMax = Number.isFinite(high) ? high : low;
            result.isBaitRange = result.priceMax > result.priceAmount * 1.35;
            result.price = result.price || `${result.currency ? result.currency + ' ' : ''}${lowRaw}`;
        }
        if (offer.availability && /OutOfStock|SoldOut|Discontinued/i.test(String(offer.availability))) {
            result.isSold = true;
        }
        if (offer.itemCondition) {
            addSpec('Condition', String(offer.itemCondition).replace(/^https?:\/\/schema\.org\//i, '').replace(/Condition$/i, ''));
        }
        if (!result.sellerName && offer.seller && offer.seller.name) {
            result.sellerName = String(offer.seller.name).trim();
        }
    };

    for (const prod of products) {
        if (!result.title && prod.name) result.title = decodeHtmlEntities(String(prod.name)).trim();
        if (!result.description && prod.description) result.description = decodeHtmlEntities(String(prod.description)).trim();
        if (prod.brand) {
            const bName = typeof prod.brand === 'string' ? prod.brand : prod.brand.name;
            if (bName) addSpec('Brand', bName);
        }
        if (prod.model) addSpec('Model', typeof prod.model === 'string' ? prod.model : prod.model.name);
        if (prod.color) addSpec('Color', prod.color);
        if (prod.itemCondition) {
            addSpec('Condition', String(prod.itemCondition).replace(/^https?:\/\/schema\.org\//i, '').replace(/Condition$/i, ''));
        }
        const offers = Array.isArray(prod.offers) ? prod.offers : (prod.offers ? [prod.offers] : []);
        for (const o of offers) applyOffer(o);
    }

    if (result.priceAmount === null) {
        for (const o of offersList) applyOffer(o);
    }

    // OpenGraph meta fallback
    if (html) {
        if (!result.title) {
            const ogTitle = extractMetaContent(html, 'og:title');
            if (ogTitle) result.title = ogTitle;
        }
        if (!result.description) {
            const ogDesc = extractMetaContent(html, 'og:description') || extractMetaContent(html, 'description');
            if (ogDesc) result.description = ogDesc;
        }
        if (result.priceAmount === null) {
            const metaPrice = extractMetaContent(html, 'product:price:amount') ||
                extractMetaContent(html, 'og:price:amount');
            if (metaPrice) {
                const amt = parseFloat(metaPrice.replace(/,/g, ''));
                if (Number.isFinite(amt)) {
                    result.priceAmount = amt;
                    result.priceMax = amt;
                    const metaCurr = extractMetaContent(html, 'product:price:currency') ||
                        extractMetaContent(html, 'og:price:currency');
                    if (metaCurr) result.currency = metaCurr;
                    result.price = `${metaCurr ? metaCurr + ' ' : ''}${metaPrice}`;
                }
            }
        }
    }

    result.specs = Array.from(specMap.values());
    result.status = (result.title || result.description || result.priceAmount !== null) ? 'ok' : 'empty';
    return result;
}

function parseCurrentPdp(doc = document) {
    const pathname = (doc && doc.location && doc.location.pathname) ||
        (typeof location !== 'undefined' ? location.pathname : '');
    if (genericClassifiedsAdapter.isFeedPage(pathname)) return null;

    const href = (doc && doc.location && doc.location.href) ||
        (typeof location !== 'undefined' ? location.href : pathname);
    const id = getItemId(href);
    const parsed = parseJsonLdProduct(doc);

    const main = doc && doc.querySelector ? (doc.querySelector('[role="main"], main') || doc.body) : null;
    if (main) {
        if (!parsed.title) {
            const h1 = main.querySelector('h1');
            if (h1) parsed.title = normalizeText(h1.innerText || h1.textContent || '');
        }
        if (parsed.priceAmount === null) {
            const priceEl = main.querySelector('[class*="price" i], [data-testid*="price" i]');
            const priceSrc = priceEl ? (priceEl.innerText || priceEl.textContent || '').trim() : '';
            if (priceSrc) {
                const range = parsePriceRange(priceSrc);
                if (range && Number.isFinite(range.min)) {
                    parsed.price = priceSrc;
                    parsed.priceAmount = range.min;
                    parsed.priceMax = range.max ?? range.min;
                    parsed.isBaitRange = Boolean(range.isBaitRange);
                } else {
                    const pVal = parsePriceNumber(priceSrc);
                    if (pVal !== null) {
                        parsed.price = priceSrc;
                        parsed.priceAmount = pVal;
                        parsed.priceMax = pVal;
                    }
                }
            }
        }
        if (parsed.title || parsed.description || parsed.priceAmount !== null) {
            parsed.status = 'ok';
        }
    }

    return {
        id,
        url: href,
        ...parsed,
    };
}

const genericClassifiedsAdapter = {
    id: 'generic_classifieds',
    name: 'Classifieds (Kaidee / Carousell / eBay)',
    badge: 'Classifieds',
    supportsBackgroundFetch: false,

    matchesHost(hostname) {
        return GENERIC_HOST_RE.test(hostname || '');
    },

    isActivePage() {
        return true;
    },

    isFeedPage(pathname) {
        return !GENERIC_PDP_PATH_RE.test(pathname || '');
    },

    getItemId,
    getItemUrl,
    harvestVisibleCards,
    getLiveTileMap,
    getScrollTarget,
    parseJsonLdProduct,
    parseCurrentPdp,
};

  },
  "adapters/index.js": function (__require, exports, module) {
Object.defineProperty(exports, "ADAPTERS", { enumerable: true, get: () => ADAPTERS });
Object.defineProperty(exports, "detectAdapter", { enumerable: true, get: () => detectAdapter });
Object.defineProperty(exports, "facebookMarketplaceAdapter", { enumerable: true, get: () => facebookMarketplaceAdapter });
Object.defineProperty(exports, "shopeeAdapter", { enumerable: true, get: () => shopeeAdapter });
Object.defineProperty(exports, "lazadaAdapter", { enumerable: true, get: () => lazadaAdapter });
Object.defineProperty(exports, "aliexpressAdapter", { enumerable: true, get: () => aliexpressAdapter });
Object.defineProperty(exports, "genericClassifiedsAdapter", { enumerable: true, get: () => genericClassifiedsAdapter });
const { facebookMarketplaceAdapter } = __require("adapters/facebook-marketplace.js");
const { shopeeAdapter } = __require("adapters/shopee.js");
const { lazadaAdapter } = __require("adapters/lazada.js");
const { aliexpressAdapter } = __require("adapters/aliexpress.js");
const { genericClassifiedsAdapter } = __require("adapters/generic-classifieds.js");

const ADAPTERS = [
    facebookMarketplaceAdapter,
    shopeeAdapter,
    lazadaAdapter,
    aliexpressAdapter,
    genericClassifiedsAdapter,
];

function detectAdapter(hostname = (typeof location !== 'undefined' ? location.hostname : '')) {
    const host = String(hostname || '').trim();
    if (!host) return null;
    for (const adapter of ADAPTERS) {
        if (adapter.matchesHost(host)) return adapter;
    }
    return null;
}



  },
  "adapters/lazada.js": function (__require, exports, module) {
Object.defineProperty(exports, "lazadaAdapter", { enumerable: true, get: () => lazadaAdapter });
const { normalizeText, extractMetaContent } = __require("core/text.js");
const { parsePriceNumber, parsePriceRange } = __require("core/pricing.js");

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

const lazadaAdapter = {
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

  },
  "adapters/shopee.js": function (__require, exports, module) {
Object.defineProperty(exports, "interceptedSearchMap", { enumerable: true, get: () => interceptedSearchMap });
Object.defineProperty(exports, "interceptedPdpMap", { enumerable: true, get: () => interceptedPdpMap });
Object.defineProperty(exports, "parseSearchApiPayload", { enumerable: true, get: () => parseSearchApiPayload });
Object.defineProperty(exports, "parsePdpApiPayload", { enumerable: true, get: () => parsePdpApiPayload });
Object.defineProperty(exports, "installNetworkHook", { enumerable: true, get: () => installNetworkHook });
Object.defineProperty(exports, "getTotalPages", { enumerable: true, get: () => getTotalPages });
Object.defineProperty(exports, "autoSelectVariationOnPdp", { enumerable: true, get: () => autoSelectVariationOnPdp });
Object.defineProperty(exports, "shopeeAdapter", { enumerable: true, get: () => shopeeAdapter });
const { normalizeText, extractMetaContent } = __require("core/text.js");
const { PRICE_LINE_RE, parsePriceNumber, parsePriceRange } = __require("core/pricing.js");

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

const interceptedSearchMap = new Map();
const interceptedPdpMap = new Map();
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

function parseSearchApiPayload(json, origin) {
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

function parsePdpApiPayload(json, url) {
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

function installNetworkHook(onSearchItems, onPdpData) {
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

function getTotalPages(doc = document) {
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

async function autoSelectVariationOnPdp(bestOption, tierVariations, doc = document) {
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

const shopeeAdapter = {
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

  },
  "core/matcher.js": function (__require, exports, module) {
Object.defineProperty(exports, "matchCatalogItem", { enumerable: true, get: () => matchCatalogItem });
/**
 * Catalog item matcher with earliest-position matching, same-span tier tie-breaking,
 * fuzzy adjacent brand matching, exclude-context guards, and ambiguous variant hooks.
 */

const { normalizeText, stripHashtagFooter, stripComparisonClauses, levenshtein1, isNegatedAt, hasUnnegatedPattern } = __require("core/text.js");

const SAME_SPAN_THRESHOLD = 8;

const TIER_LABELS = {
  flagship: 4,
  ultra: 4,
  high: 3,
  pro: 3,
  mid: 2,
  standard: 2,
  entry: 1,
  budget: 1,
};

function resolveTierRank(tier) {
  if (typeof tier === 'number' && Number.isFinite(tier)) return tier;
  if (typeof tier === 'string') {
    const key = tier.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(TIER_LABELS, key)) {
      return TIER_LABELS[key];
    }
  }
  return 0;
}

function toGlobalRegexList(item) {
  const raw = item.re ?? item.regex ?? item.patterns ?? item.pattern;
  if (!raw) return [];
  const arr = Array.isArray(raw) ? raw : [raw];
  return arr
    .filter(Boolean)
    .map((pat) => {
      if (pat instanceof RegExp) {
        const flags = pat.flags.includes('g') ? pat.flags : `${pat.flags}g`;
        return new RegExp(pat.source, flags);
      }
      return new RegExp(String(pat), 'gi');
    });
}

function extractAsciiTokens(text) {
  const tokens = [];
  const re = /[a-z0-9]+/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    tokens.push({
      word: m[0].toLowerCase(),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return tokens;
}

function getItemBrands(item, profileBrands) {
  const raw = item.fuzzyBrand ?? item.brand;
  if (Array.isArray(raw)) {
    return raw.map((b) => String(b).toLowerCase()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return [raw.trim().toLowerCase()];
  }
  return profileBrands.map((b) => String(b).toLowerCase()).filter(Boolean);
}

function checkAdjacentBrand(tokens, matchStart, matchEnd, brandLower) {
  if (!brandLower) return { brandMatched: false, fuzzyBrand: false };

  for (const tok of tokens) {
    const isNearBefore = tok.end <= matchStart && matchStart - tok.end <= 16;
    const isInside = tok.start >= matchStart && tok.end <= matchEnd;
    const isNearAfter = tok.start >= matchEnd && tok.start - matchEnd <= 16;

    if (!isNearBefore && !isInside && !isNearAfter) continue;

    if (tok.word === brandLower) {
      return { brandMatched: true, fuzzyBrand: false };
    }
    if (brandLower.length >= 4 && tok.word.length >= 3 && levenshtein1(tok.word, brandLower)) {
      return { brandMatched: true, fuzzyBrand: true };
    }
  }
  return { brandMatched: false, fuzzyBrand: false };
}

function findFuzzyBrandMatches(text, tokens, item, regexes, brandLower) {
  if (!brandLower || brandLower.length < 3) return [];
  const matches = [];

  for (const tok of tokens) {
    if (tok.word === brandLower || tok.word.length < 3) continue;
    // Avoid noisy 1-edit matches on very short 2-3 char tokens unless brand is >= 4 chars.
    if (brandLower.length < 4 && tok.word.length !== brandLower.length) continue;
    if (!levenshtein1(tok.word, brandLower)) continue;

    // 1. Profile-supplied `adjacentModelRe` immediately following the fuzzy brand token.
    if (item.adjacentModelRe instanceof RegExp) {
      const tail = text.slice(tok.end).replace(/^\s+/, '');
      const adj = item.adjacentModelRe.exec(tail);
      if (adj && !isNegatedAt(text, tok.start)) {
        const leadingSpaces = text.slice(tok.end).length - tail.length;
        const matchLen = tok.end - tok.start + leadingSpaces + adj[0].length;
        matches.push({
          index: tok.start,
          matchLength: matchLen,
          matchText: text.slice(tok.start, tok.start + matchLen),
          brandMatched: true,
          fuzzyBrand: true,
        });
        continue;
      }
    }

    // 2. General brand-token repair inside `text` when `brandLower` is >= 4 chars.
    if (brandLower.length < 4) continue;
    const repaired =
      text.slice(0, tok.start) + brandLower + text.slice(tok.end);
    const delta = brandLower.length - tok.word.length;

    for (const re of regexes) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(repaired)) !== null) {
        const repairedEnd = tok.start + brandLower.length;
        const matchEnd = m.index + m[0].length;
        const touchesBrand =
          m.index <= repairedEnd + 2 && matchEnd >= tok.start - 2;

        if (touchesBrand) {
          const origIndex =
            m.index > repairedEnd ? m.index - delta : m.index;
          if (!isNegatedAt(text, Math.max(0, origIndex))) {
            matches.push({
              index: Math.max(0, origIndex),
              matchLength: m[0].length,
              matchText: m[0],
              brandMatched: true,
              fuzzyBrand: true,
            });
          }
        }
        if (m[0].length === 0) re.lastIndex += 1;
      }
    }
  }
  return matches;
}

function isExcludedByProfile(text, excludeContextRe) {
  if (!excludeContextRe) return false;
  const list = Array.isArray(excludeContextRe)
    ? excludeContextRe
    : [excludeContextRe];
  return list.some((re) => re && hasUnnegatedPattern(text, re));
}

function isVariantRejected(profile, cleaned, item, candidate) {
  if (
    typeof profile.isAmbiguousRejectedVariant === 'function' &&
    profile.isAmbiguousRejectedVariant(cleaned, item, candidate)
  ) {
    return true;
  }
  if (
    typeof profile.isRejectedVariantCollision === 'function' &&
    profile.isRejectedVariantCollision(item, cleaned)
  ) {
    return true;
  }
  if (profile.rejectedVariantRe && hasUnnegatedPattern(cleaned, profile.rejectedVariantRe)) {
    return true;
  }
  return false;
}

/**
 * Match a raw listing string against a category profile catalog.
 *
 * Applies:
 * - Hashtag footer and comparison-clause stripping + Unicode normalization
 * - `profile.excludeContextRe` guard (negation-aware)
 * - Direct and fuzzy adjacent brand matching (`item.fuzzyBrand` / `item.brand` + `item.adjacentModelRe`)
 * - `profile.isAmbiguousRejectedVariant` and `profile.isRejectedVariantCollision` hooks
 * - Earliest-position selection with same-span (<= 8 chars) `tier` tie-breaking
 *
 * @param {string} rawText
 * @param {object} profile
 * @returns {object|null}
 */
function matchCatalogItem(rawText, profile) {
  if (!rawText || !profile) return null;

  const cleaned = normalizeText(
    stripComparisonClauses(stripHashtagFooter(rawText))
  );
  if (!cleaned) return null;

  if (isExcludedByProfile(cleaned, profile.excludeContextRe)) {
    return null;
  }

  const catalog = profile.catalog || profile.items || profile.models || [];
  if (!Array.isArray(catalog) || catalog.length === 0) return null;

  const tokens = extractAsciiTokens(cleaned);
  const profileBrands = Array.isArray(profile.brands) ? profile.brands : [];
  const candidates = [];

  for (const item of catalog) {
    if (!item) continue;
    const regexes = toGlobalRegexList(item);
    if (regexes.length === 0) continue;

    const itemBrands = getItemBrands(item, profileBrands);
    let foundDirect = false;

    for (const re of regexes) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(cleaned)) !== null) {
        if (!isNegatedAt(cleaned, m.index)) {
          foundDirect = true;
          const matchEnd = m.index + m[0].length;
          let brandInfo = { brandMatched: false, fuzzyBrand: false };
          for (const b of itemBrands) {
            const info = checkAdjacentBrand(tokens, m.index, matchEnd, b);
            if (info.brandMatched) {
              brandInfo = info;
              break;
            }
          }

          const candidate = {
            item,
            index: m.index,
            matchLength: m[0].length,
            matchText: m[0],
            tier: item.tier ?? 0,
            brandMatched: brandInfo.brandMatched,
            fuzzyBrand: brandInfo.fuzzyBrand,
            rawText,
            text: cleaned,
          };

          if (isVariantRejected(profile, cleaned, item, candidate)) {
            if (m[0].length === 0) re.lastIndex += 1;
            continue;
          }

          candidates.push(candidate);
        }
        if (m[0].length === 0) re.lastIndex += 1;
      }
    }

    if (!foundDirect && itemBrands.length > 0) {
      for (const b of itemBrands) {
        const fuzzyMatches = findFuzzyBrandMatches(
          cleaned,
          tokens,
          item,
          regexes,
          b
        );
        for (const fm of fuzzyMatches) {
          const candidate = {
            item,
            index: fm.index,
            matchLength: fm.matchLength,
            matchText: fm.matchText,
            tier: item.tier ?? 0,
            brandMatched: fm.brandMatched,
            fuzzyBrand: fm.fuzzyBrand,
            rawText,
            text: cleaned,
          };

          if (isVariantRejected(profile, cleaned, item, candidate)) {
            continue;
          }
          candidates.push(candidate);
        }
      }
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => a.index - b.index);
  const earliestIndex = candidates[0].index;
  const sameSpan = candidates.filter(
    (c) => c.index - earliestIndex <= SAME_SPAN_THRESHOLD
  );

  sameSpan.sort((a, b) => {
    const tierDiff = resolveTierRank(b.tier) - resolveTierRank(a.tier);
    if (tierDiff !== 0) return tierDiff;
    const lenDiff = b.matchLength - a.matchLength;
    if (lenDiff !== 0) return lenDiff;
    const idxDiff = a.index - b.index;
    if (idxDiff !== 0) return idxDiff;
    return Number(a.fuzzyBrand) - Number(b.fuzzyBrand);
  });

  const winner = sameSpan[0];
  return {
    ...winner.item,
    item: winner.item,
    model: winner.item,
    name:
      winner.item.name ??
      winner.item.model ??
      winner.item.label ??
      winner.matchText,
    index: winner.index,
    matchLength: winner.matchLength,
    matchText: winner.matchText,
    tier: winner.item.tier ?? 0,
    brandMatched: winner.brandMatched,
    fuzzyBrand: winner.fuzzyBrand,
    normalizedText: cleaned,
  };
}

  },
  "core/pricing.js": function (__require, exports, module) {
Object.defineProperty(exports, "CURRENCY_PRICE_TOKEN", { enumerable: true, get: () => CURRENCY_PRICE_TOKEN });
Object.defineProperty(exports, "PRICE_LINE_RE", { enumerable: true, get: () => PRICE_LINE_RE });
Object.defineProperty(exports, "FIRST_PRICE_RE", { enumerable: true, get: () => FIRST_PRICE_RE });
Object.defineProperty(exports, "parsePriceNumber", { enumerable: true, get: () => parsePriceNumber });
Object.defineProperty(exports, "parsePriceRange", { enumerable: true, get: () => parsePriceRange });
Object.defineProperty(exports, "isPlaceholderPrice", { enumerable: true, get: () => isPlaceholderPrice });
Object.defineProperty(exports, "extractPricesFromText", { enumerable: true, get: () => extractPricesFromText });
Object.defineProperty(exports, "resolveEffectivePrice", { enumerable: true, get: () => resolveEffectivePrice });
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
const CURRENCY_PRICE_TOKEN =
  `(?:${CURRENCY_PREFIX}\\s*(?:${NUM_BODY})(?:\\s*k)?|(?:${NUM_BODY})(?:\\s*k)?\\s*${CURRENCY_SUFFIX})`;

/**
 * Regex matching a pure price line (single price, strikethrough old+new pair,
 * price range, or "Free"/"ฟรี") so feed scrapers do not mistake titles for prices.
 */
const PRICE_LINE_RE = new RegExp(
  `^\\s*(?:${CURRENCY_PRICE_TOKEN}(?:\\s*(?:-|–|—|~|ถึง|to)?\\s*${CURRENCY_PRICE_TOKEN})?|ฟรี|free)\\s*$`,
  'i'
);

/**
 * Regex matching the first inline price expression (currency-tagged or preceded
 * by a Thai/English sale cue) inside listing title or description text.
 */
const FIRST_PRICE_RE = new RegExp(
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
function parsePriceNumber(raw) {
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
function parsePriceRange(raw) {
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
function isPlaceholderPrice(price, minPlausibleOrOpts = 100) {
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
function extractPricesFromText(text, options = {}) {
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
function resolveEffectivePrice(candidate, options = {}) {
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

  },
  "core/rules.js": function (__require, exports, module) {
Object.defineProperty(exports, "compileUserPattern", { enumerable: true, get: () => compileUserPattern });
Object.defineProperty(exports, "parseWeightedTargets", { enumerable: true, get: () => parseWeightedTargets });
Object.defineProperty(exports, "computeTrimmedMedian", { enumerable: true, get: () => computeTrimmedMedian });
/**
 * Universal custom regex compiler, weighted target parser, and trimmed-median
 * market pricing utilities.
 */

const { B_L, B_R } = __require("core/text.js");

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
function compileUserPattern(raw, options = {}) {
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
function parseWeightedTargets(raw) {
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
function computeTrimmedMedian(prices) {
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

  },
  "core/scorer.js": function (__require, exports, module) {
Object.defineProperty(exports, "buildLocalZoneRegex", { enumerable: true, get: () => buildLocalZoneRegex });
Object.defineProperty(exports, "findCommonRejection", { enumerable: true, get: () => findCommonRejection });
Object.defineProperty(exports, "classifyCandidate", { enumerable: true, get: () => classifyCandidate });
Object.defineProperty(exports, "estimatePrelimPriority", { enumerable: true, get: () => estimatePrelimPriority });
Object.defineProperty(exports, "evaluateCandidate", { enumerable: true, get: () => evaluateCandidate });
Object.defineProperty(exports, "sortEvaluated", { enumerable: true, get: () => sortEvaluated });
Object.defineProperty(exports, "dedupeEvaluated", { enumerable: true, get: () => dedupeEvaluated });
Object.defineProperty(exports, "evaluatePool", { enumerable: true, get: () => evaluatePool });
Object.defineProperty(exports, "generateTopMarkdown", { enumerable: true, get: () => generateTopMarkdown });
/**
 * Deal scoring, rejection filtering, classification, deduplication,
 * background-fetch prioritization, dynamic market-median pool evaluation,
 * and Markdown reporting.
 */

const { B_L, B_R, normalizeText, hasUnnegatedPattern, formatEnum } = __require("core/text.js");
const { resolveEffectivePrice, isPlaceholderPrice } = __require("core/pricing.js");
const { matchCatalogItem } = __require("core/matcher.js");
const { compileUserPattern, computeTrimmedMedian } = __require("core/rules.js");
const { resolveMatchingVariations } = __require("core/variations.js");

const TIER_RANK = {
  STEAL: 6,
  HOT: 5,
  GOOD: 4,
  CAUTION: 3,
  FAIR: 2,
  UNKNOWN: 1,
  OVERPRICED: 0,
  REJECT: -1,
};

const WTB_RE = new RegExp(
  `(?:${B_L}(?:wtb|looking\\s+to\\s+buy|want\\s+to\\s+buy|iso)${B_R}|รับซื้อ|ตามหา|หาซื้อ|ตั้งรับ)`,
  'i'
);
const SWAP_ONLY_RE = new RegExp(
  `(?:${B_L}(?:swap\\s+only|trade\\s+only|wtb\\/wtt)${B_R}|แลกอย่างเดียว|ขอแลกอย่างเดียว)`,
  'i'
);
const RENT_RE = new RegExp(
  `(?:${B_L}(?:for\\s+rent|rental|lease)${B_R}|ให้เช่า|เช่ารายวัน|เช่ารายเดือน)`,
  'i'
);
const REPAIR_RE = new RegExp(
  `(?:${B_L}(?:repair\\s+service|screen\\s+replacement)${B_R}|รับซ่อม|รับเปลี่ยนจอ)`,
  'i'
);
const DAMAGED_RE = new RegExp(
  `(?:${B_L}(?:for\\s+parts|parts\\s+only|broken|not\\s+working|dead\\s+board|icloud\\s+locked)${B_R}|ขายซาก|ซาก|เปิดไม่ติด|จอแตก|ติดไอคลาวด์|อะไหล่)`,
  'i'
);
const INSTALLMENT_ONLY_RE = /(?:ผ่อนอย่างเดียว|รับผ่อน|เปิดบิลผ่อน|ผ่อนไปใช้ไป)/i;
const OVERSEAS_RE = new RegExp(
  `(?:${B_L}(?:ships?\\s+from\\s+(?:overseas|china|hong\\s*kong|abroad)|overseas|mainland\\s+china|international\\s+shipping)${B_R}|จากต่างประเทศ|ส่งจากต่างประเทศ|สินค้าต่างประเทศ)`,
  'i'
);
const SHIPPING_ONLY_RISK_RE = new RegExp(
  `(?:${B_L}(?:shipping\\s+only|no\\s+meetup|deposit\\s+first)${B_R}|ส่งอย่างเดียว|ไม่นัดรับ|งดนัดรับ|โอนก่อน|มัดจำก่อน)`,
  'i'
);

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'spm',
  'xptdk',
  'ref',
  'tracking_id',
  '__tn__',
]);

const compiledPatternCache = new Map();

function getCachedCompiledPattern(raw) {
  if (!raw || typeof raw !== 'string') return { regex: null, error: null, terms: [] };
  const key = raw.trim();
  if (!key) return { regex: null, error: null, terms: [] };
  if (compiledPatternCache.has(key)) {
    return compiledPatternCache.get(key);
  }
  const compiled = compileUserPattern(key);
  if (compiledPatternCache.size >= 64) {
    const firstKey = compiledPatternCache.keys().next().value;
    compiledPatternCache.delete(firstKey);
  }
  compiledPatternCache.set(key, compiled);
  return compiled;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Build a case-insensitive RegExp from user-configured `localZones`.
 * Never hardcodes personal locations; returns `null` if none are configured.
 *
 * @param {string|Array<string|RegExp>|null|undefined} localZones
 * @returns {RegExp|null}
 */
function buildLocalZoneRegex(localZones) {
  if (!localZones) return null;
  const rawList = Array.isArray(localZones)
    ? localZones
    : String(localZones).split(/[,\n]+/);

  const parts = [];
  for (const entry of rawList) {
    if (!entry) continue;
    if (entry instanceof RegExp) {
      parts.push(`(?:${entry.source})`);
      continue;
    }
    const trimmed = String(entry).trim();
    if (!trimmed) continue;
    const escaped = escapeRegex(trimmed);
    const isAscii = /^[a-z0-9\s-]+$/i.test(trimmed);
    parts.push(isAscii ? `${B_L}${escaped}${B_R}` : escaped);
  }

  if (parts.length === 0) return null;
  return new RegExp(`(?:${parts.join('|')})`, 'i');
}

function toTimestampMs(val) {
  if (val == null) return null;
  if (typeof val === 'number' && Number.isFinite(val)) {
    // Convert epoch seconds to milliseconds.
    return val < 1e12 ? val * 1000 : val;
  }
  if (val instanceof Date) {
    const ms = val.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof val === 'string' && val.trim()) {
    const num = Number(val);
    if (Number.isFinite(num)) {
      return num < 1e12 ? num * 1000 : num;
    }
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function resolveSellerAgeDays(candidate, now) {
  if (typeof candidate.sellerAgeDays === 'number' && Number.isFinite(candidate.sellerAgeDays)) {
    return Math.max(0, candidate.sellerAgeDays);
  }
  const joinMs = toTimestampMs(
    candidate.sellerJoinTime ?? candidate.sellerCreatedAt
  );
  if (joinMs != null) {
    return Math.max(0, (now - joinMs) / 86400000);
  }
  if (typeof candidate.sellerJoinYear === 'number' && Number.isFinite(candidate.sellerJoinYear)) {
    const currentYear = new Date(now).getUTCFullYear();
    const yearDiff = Math.max(0, currentYear - candidate.sellerJoinYear);
    return yearDiff * 365;
  }
  return null;
}

function formatSpecsText(specs) {
  if (!specs) return '';
  if (typeof specs === 'string') return specs;
  if (!Array.isArray(specs)) return '';
  return specs
    .map((entry) => {
      if (Array.isArray(entry)) {
        return entry.filter(Boolean).join(': ');
      }
      if (entry && typeof entry === 'object') {
        const k = entry.label ?? entry.name ?? entry.key ?? '';
        const v = entry.value ?? entry.val ?? '';
        return [k, v].filter(Boolean).join(': ');
      }
      return entry ? String(entry) : '';
    })
    .filter(Boolean)
    .join('\n');
}

function getCombinedText(candidate) {
  if (!candidate || typeof candidate !== 'object') return '';
  const nonPriceText = Array.isArray(candidate.nonPriceLines)
    ? candidate.nonPriceLines.join('\n')
    : '';
  const specsText = formatSpecsText(candidate.specs);
  return [
    candidate.title,
    candidate.description,
    candidate.bodyText,
    nonPriceText,
    specsText,
  ]
    .filter(Boolean)
    .join('\n');
}

function isProfileObject(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (
    obj.status === 'ok' ||
    obj.status === 'empty' ||
    'priceAmount' in obj ||
    'specs' in obj ||
    'description' in obj ||
    'needsOptionCheck' in obj
  ) {
    return false;
  }
  const hasCatalogModels =
    Array.isArray(obj.models) &&
    (obj.models.length === 0 ||
      Boolean(
        obj.models[0]?.patterns ||
        obj.models[0]?.re ||
        obj.models[0]?.regex ||
        obj.models[0]?.pattern
      ));
  return (
    hasCatalogModels ||
    Array.isArray(obj.catalog) ||
    Array.isArray(obj.items) ||
    typeof obj.analyzeSignals === 'function' ||
    typeof obj.buildInquiryMessage === 'function' ||
    Boolean(obj.isCustomProfile || obj.isDynamicPricing)
  );
}

function isEnrichObject(obj) {
  if (!obj || typeof obj !== 'object') return false;
  return (
    'description' in obj ||
    'specs' in obj ||
    'priceAmount' in obj ||
    'models' in obj ||
    'needsOptionCheck' in obj ||
    'isPending' in obj ||
    'sellerJoinTime' in obj ||
    'photoCount' in obj ||
    obj.status === 'ok' ||
    obj.status === 'empty'
  );
}

function mergeSnapAndEnr(snap, enr) {
  if (!snap && !enr) return {};
  if (!enr) return snap;
  const s = snap || {};
  const title =
    s.title && !/^Listing\s+\d+$/i.test(String(s.title).trim())
      ? s.title
      : (enr.title || s.title || '');
  const mergedDesc = [s.description, enr.description].filter(Boolean).join('\n');

  const snapPrice = s.priceValue ?? s.priceAmount ?? null;
  const enrPrice =
    typeof enr.priceAmount === 'number' && Number.isFinite(enr.priceAmount)
      ? enr.priceAmount
      : null;
  const effectivePriceValue =
    enrPrice != null &&
    (!isPlaceholderPrice(enrPrice, 100) || snapPrice == null || isPlaceholderPrice(snapPrice, 100))
      ? enrPrice
      : snapPrice;

  const mergedModels =
    Array.isArray(enr.models) && enr.models.length > 0
      ? enr.models
      : (Array.isArray(s.models) ? s.models : null);

  const hasUsefulEnr = Boolean(
    enr.status !== 'empty' &&
    (enr.description ||
      (Array.isArray(enr.specs) && enr.specs.length > 0) ||
      (Array.isArray(enr.models) && enr.models.length > 0) ||
      enrPrice != null ||
      enr.creationTime != null)
  );

  return {
    ...s,
    title,
    description: mergedDesc,
    priceText: enr.price || s.priceText || (typeof s.price === 'string' ? s.price : ''),
    priceValue: effectivePriceValue,
    priceAmount: enrPrice ?? s.priceAmount ?? snapPrice,
    priceMax: enr.priceMax ?? s.priceMax ?? null,
    isBaitRange: Boolean(enr.isBaitRange || s.isBaitRange),
    needsOptionCheck: Boolean(enr.needsOptionCheck ?? s.needsOptionCheck),
    models: mergedModels,
    oldPriceValue: enr.prevPriceAmount ?? s.oldPriceValue ?? null,
    location: enr.location || s.location || '',
    isSold: Boolean(s.cardSold || s.isSold || enr.isSold),
    isPending: Boolean(s.isPending || enr.isPending),
    creationTime: enr.creationTime ?? s.creationTime ?? s.createdAt ?? null,
    sellerName: enr.sellerName || s.sellerName || '',
    sellerJoinTime: enr.sellerJoinTime ?? s.sellerJoinTime ?? s.sellerCreatedAt ?? null,
    photoCount: enr.photoCount ?? s.photoCount ?? null,
    specs: enr.specs ?? s.specs ?? [],
    enriched: Boolean(s.enriched || hasUsefulEnr),
  };
}

/**
 * Check universal non-sale, blocked-seller, global quick-filter overrides,
 * damaged-item, and overseas-import rejections.
 *
 * @param {object} candidate
 * @param {object} [profile={}]
 * @param {object} [state={}]
 * @returns {string|null} Rejection reason key, or `null` if acceptable.
 */
function findCommonRejection(candidate, profile = {}, state = {}) {
  if (!candidate || typeof candidate !== 'object') return 'invalid-candidate';

  const title = String(candidate.title || '').trim();
  const body = getCombinedText(candidate);
  if (!title && !body) return 'missing-title';

  if (candidate.cardSold === true || candidate.isSold === true) {
    return 'sold';
  }
  if (candidate.isPending === true && !profile.allowPending) {
    return 'pending';
  }

  const id = candidate.id ?? candidate.listingId;
  if (id != null && Array.isArray(state.dismissedIds) && state.dismissedIds.includes(id)) {
    return 'dismissed';
  }
  const sellerId = candidate.sellerId ?? candidate.seller;
  if (
    sellerId != null &&
    Array.isArray(state.blockedSellers) &&
    state.blockedSellers.includes(sellerId)
  ) {
    return 'blocked-seller';
  }

  const normalized = normalizeText(body);

  // Global quick-filter overrides across all profiles.
  if (state?.extraExclude) {
    const extraEx = getCachedCompiledPattern(state.extraExclude);
    if (extraEx.regex && hasUnnegatedPattern(normalized, extraEx.regex)) {
      return 'extra-exclude';
    }
  }
  if (state?.extraInclude) {
    const extraInc = getCachedCompiledPattern(state.extraInclude);
    if (extraInc.regex) {
      const matchesBody = hasUnnegatedPattern(normalized, extraInc.regex);
      const matchesModels =
        Array.isArray(candidate.models) &&
        candidate.models.some(
          (m) => m?.name && hasUnnegatedPattern(normalizeText(m.name), extraInc.regex)
        );
      if (!matchesBody && !matchesModels) {
        return 'missing-extra-include';
      }
    }
  }

  if (
    profile.accessoryOnlyTitleRe &&
    title &&
    hasUnnegatedPattern(normalizeText(title), profile.accessoryOnlyTitleRe)
  ) {
    return 'accessory-only';
  }

  if (hasUnnegatedPattern(normalized, WTB_RE)) return 'wtb-wanted';
  if (hasUnnegatedPattern(normalized, SWAP_ONLY_RE)) return 'swap-only';
  if (hasUnnegatedPattern(normalized, RENT_RE)) return 'rental-listing';
  if (hasUnnegatedPattern(normalized, REPAIR_RE)) return 'repair-service';
  if (hasUnnegatedPattern(normalized, INSTALLMENT_ONLY_RE)) return 'installment-only';

  if (!profile.allowDamaged && hasUnnegatedPattern(normalized, DAMAGED_RE)) {
    return 'damaged-or-parts';
  }

  const allowImport = Boolean(state.allowImport ?? profile.allowImport ?? false);
  if (!allowImport) {
    const locationAndShip = [
      candidate.location,
      candidate.shippingFrom,
      candidate.origin,
      body,
    ]
      .filter(Boolean)
      .join(' ');
    const profileImport =
      typeof profile.isImportItem === 'function' && profile.isImportItem(normalized, null);
    if (candidate.isOverseas === true || OVERSEAS_RE.test(locationAndShip) || profileImport) {
      return 'overseas-import';
    }
  }

  if (Array.isArray(profile.rejectionRules)) {
    for (const rule of profile.rejectionRules) {
      if (rule && rule.re && hasUnnegatedPattern(normalized, rule.re)) {
        return rule.reason || 'profile-rejected';
      }
    }
  }

  if (profile.rejectRe && hasUnnegatedPattern(normalized, profile.rejectRe)) {
    return 'profile-rejected';
  }
  if (profile.excludeContextRe && hasUnnegatedPattern(normalized, profile.excludeContextRe)) {
    return 'excluded-context';
  }

  return null;
}

/**
 * Classify a candidate into a deal tier based on price vs market value and risk signals.
 *
 * @param {object} candidateOrMetrics
 * @param {object} [match]
 * @param {object} [priceInfo]
 * @param {object} [context={}]
 * @returns {{ tier: string, discountPct: number|null, savings: number|null, dampened: boolean }}
 */
function classifyCandidate(candidateOrMetrics, match, priceInfo, context = {}) {
  // Support single-object call form as well as (candidate, match, priceInfo, context).
  const isSingleArg =
    match === undefined &&
    priceInfo === undefined &&
    candidateOrMetrics &&
    ('marketPrice' in candidateOrMetrics || 'discountPct' in candidateOrMetrics);

  const price = isSingleArg
    ? candidateOrMetrics.price
    : (priceInfo?.price ?? candidateOrMetrics?.price ?? null);
  const marketPrice = isSingleArg
    ? candidateOrMetrics.marketPrice
    : (context.marketPrice ?? match?.marketPrice ?? match?.fairPrice ?? match?.targetPrice ?? null);
  const rejected = isSingleArg
    ? Boolean(candidateOrMetrics.rejected)
    : Boolean(context.rejected);
  const scamDampened = isSingleArg
    ? Boolean(candidateOrMetrics.scamDampened)
    : Boolean(context.scamDampened);
  const isBaitRange = isSingleArg
    ? Boolean(candidateOrMetrics.isBaitRange)
    : Boolean(priceInfo?.isBaitRange);

  if (rejected || price == null || !Number.isFinite(price) || price <= 0) {
    return { tier: 'REJECT', discountPct: null, savings: null, dampened: false };
  }

  if (marketPrice == null || !Number.isFinite(marketPrice) || marketPrice <= 0) {
    return { tier: 'UNKNOWN', discountPct: null, savings: null, dampened: false };
  }

  const savings = marketPrice - price;
  const discountPct = savings / marketPrice;

  let tier;
  if (discountPct >= 0.4) {
    tier = 'STEAL';
  } else if (discountPct >= 0.25) {
    tier = 'HOT';
  } else if (discountPct >= 0.12) {
    tier = 'GOOD';
  } else if (discountPct >= -0.05) {
    tier = 'FAIR';
  } else {
    tier = 'OVERPRICED';
  }

  let dampened = false;
  if ((scamDampened || isBaitRange) && (tier === 'STEAL' || tier === 'HOT')) {
    tier = 'CAUTION';
    dampened = true;
  }

  return {
    tier,
    discountPct,
    savings,
    dampened,
  };
}

/**
 * Estimate preliminary fetch priority for a listing card before background
 * detail enrichment runs (used when `adapterCapabilities.supportsBackgroundFetch` is true).
 *
 * @param {object} snap
 * @param {object} [profile={}]
 * @param {object} [state={}]
 * @returns {number}
 */
function estimatePrelimPriority(snap, profile = {}, state = {}) {
  const rejection = findCommonRejection(snap, profile, state);
  if (rejection) return -100;

  let priority = 0;
  const rawText = getCombinedText(snap);
  const match = matchCatalogItem(rawText, profile);
  if (match) {
    priority += 30 + (typeof match.tier === 'number' ? Math.min(match.tier * 3, 12) : 0);
  }

  const priceInfo = resolveEffectivePrice(snap, {
    minPlausible:
      match?.minClean ??
      match?.minPlausible ??
      profile.minPlausiblePrice ??
      profile.minPlausible,
    maxPlausible: match?.maxPlausible ?? profile.maxPlausible,
  });

  const minBudget = Number(state?.minPrice);
  const maxBudget = Number(state?.maxPrice);
  if (priceInfo.price != null && !priceInfo.isPlaceholder) {
    if (Number.isFinite(minBudget) && minBudget > 0 && priceInfo.price < minBudget) {
      return -100;
    }
    if (Number.isFinite(maxBudget) && maxBudget > 0 && priceInfo.price > maxBudget) {
      return -100;
    }
  }

  const prelimMarket =
    match?.marketPrice ?? match?.fairPrice ?? match?.fair256 ?? match?.targetPrice;
  if (priceInfo.isBaitRange) {
    priority -= 25;
  } else if (priceInfo.price != null && prelimMarket) {
    const disc = (prelimMarket - priceInfo.price) / prelimMarket;
    if (disc > 0) {
      priority += Math.min(40, Math.round(disc * 60));
    }
  } else if (priceInfo.isPlaceholder) {
    // Placeholder card price may hide the true price inside the full description.
    priority += 5;
  }

  const localZoneRe = buildLocalZoneRegex(state.localZones ?? profile.localZones);
  if (localZoneRe && snap?.location && localZoneRe.test(String(snap.location))) {
    priority += 15;
  }

  const createdMs = toTimestampMs(snap?.creationTime ?? snap?.createdAt);
  if (createdMs != null) {
    const ageHours = (Date.now() - createdMs) / 3600000;
    if (ageHours <= 6) priority += 12;
    else if (ageHours <= 24) priority += 6;
  }

  if (snap?.isMall || snap?.isOfficial || snap?.isOfficialMall) priority += 8;
  return priority;
}

/**
 * Fully evaluate a listing candidate against a category profile, state settings,
 * and adapter capabilities.
 *
 * Supports both:
 * - 4-arg form: `evaluateCandidate(candidate, profile, state, options)`
 * - 5-arg pipeline form: `evaluateCandidate(snap, enr, profile, state, adapterCapabilities)`
 *
 * @param {object} snapOrCandidate
 * @param {object} [enrOrProfile={}]
 * @param {object} [profileOrState={}]
 * @param {object} [stateOrOptions={}]
 * @param {object} [adapterCapabilitiesArg]
 * @returns {object}
 */
function evaluateCandidate(
  snapOrCandidate,
  enrOrProfile = {},
  profileOrState = {},
  stateOrOptions = {},
  adapterCapabilitiesArg
) {
  const useFiveArg =
    adapterCapabilitiesArg !== undefined ||
    (enrOrProfile != null && isEnrichObject(enrOrProfile) && !isProfileObject(enrOrProfile)) ||
    (isProfileObject(profileOrState) && !isProfileObject(enrOrProfile)) ||
    (enrOrProfile === null && stateOrOptions !== undefined);

  const snapObj = snapOrCandidate ?? {};
  const enrObj = useFiveArg ? (enrOrProfile ?? null) : (snapOrCandidate?.enr ?? null);
  const profile = useFiveArg ? (profileOrState || {}) : (enrOrProfile || {});
  const state = useFiveArg ? (stateOrOptions || {}) : (profileOrState || {});
  const options = useFiveArg ? {} : (stateOrOptions || {});

  const candidate = useFiveArg ? mergeSnapAndEnr(snapObj, enrObj) : snapObj;
  const now = options.now ?? Date.now();
  const adapterCapabilities =
    adapterCapabilitiesArg ??
    options.adapterCapabilities ??
    state.adapterCapabilities ??
    candidate?.adapterCapabilities ??
    {};
  const supportsBackgroundFetch = Boolean(adapterCapabilities.supportsBackgroundFetch);
  const marketMedians = options.marketMedians ?? adapterCapabilities.marketMedians ?? null;

  const isMall = Boolean(
    candidate?.isMall ||
    candidate?.isOfficial ||
    candidate?.isOfficialMall ||
    candidate?.isLazMall ||
    candidate?.isShopeeMall
  );
  const isPreferred = Boolean(
    candidate?.isPreferred ||
    candidate?.isPreferredSeller ||
    candidate?.isPreferredPlus
  );

  const buildPriceText = (priceInfo) => {
    if (priceInfo?.source === 'variation' && priceInfo?.price != null) {
      return `฿${priceInfo.price.toLocaleString('en-US')}`;
    }
    if (candidate?.priceText && String(candidate.priceText).trim()) {
      return String(candidate.priceText).trim();
    }
    if (typeof candidate?.price === 'string' && candidate.price.trim() && candidate.price !== 'N/A') {
      return candidate.price.trim();
    }
    if (priceInfo?.price != null) {
      return `฿${priceInfo.price.toLocaleString('en-US')}`;
    }
    return 'N/A';
  };

  const rejectBase = (reason, extra = {}) => {
    const priceInfo = extra.priceInfo ?? null;
    const priceVal = priceInfo?.price ?? candidate?.priceValue ?? null;
    const modelObj = extra.model ?? extra.match?.model ?? extra.match?.item ?? null;
    const marketVal = extra.marketPrice ?? null;
    return {
      id: candidate?.id ?? candidate?.listingId ?? null,
      url: candidate?.url ?? null,
      title: candidate?.title ?? '',
      status: extra.status ?? 'REJECTED',
      candidate,
      snap: snapObj,
      enr: enrObj,
      match: extra.match ?? null,
      model: modelObj,
      priceInfo,
      price: priceVal,
      priceValue: priceVal,
      priceText: buildPriceText(priceInfo),
      fairPrice: marketVal,
      marketPrice: marketVal,
      discountPct: null,
      savings: null,
      savedBaht: null,
      hwScore: extra.hwScore ?? modelObj?.specScore ?? modelObj?.hwScore ?? 0,
      tags: extra.tags ?? [],
      tier: 'REJECT',
      score: -Infinity,
      rejected: true,
      rejectReason: reason,
      isLocal: false,
      isReachable: false,
      isSafeChannel: false,
      isImport: Boolean(candidate?.isOverseas),
      isMall,
      isPreferred,
      scamDampened: false,
      needsEnrichment: false,
      needsOptionCheck: false,
      matchedOption: extra.matchedOption ?? null,
      matchedVariantName: extra.matchedVariantName ?? null,
      isBaitCard: false,
      cheapestOverallPrice: null,
      availableSummary: extra.availableSummary ?? null,
      warnings: extra.warnings ?? [],
      signals: {},
      evaluatedAt: now,
    };
  };

  const commonRejection = findCommonRejection(candidate, profile, state);
  if (commonRejection) {
    return rejectBase(commonRejection, { status: 'REJECTED' });
  }

  const rawText = getCombinedText(candidate);
  let match = options.match ?? matchCatalogItem(rawText, profile);
  if (!match) {
    return rejectBase('no-catalog-match', { status: 'NOT_TARGET' });
  }

  let modelObj = match.model ?? match.item ?? match;
  const normalizedText = match.normalizedText || normalizeText(rawText);

  const isProfileImport =
    typeof profile.isImportItem === 'function' && profile.isImportItem(normalizedText, modelObj);
  const allowImport = Boolean(state.allowImport ?? profile.allowImport ?? false);
  if (!allowImport && isProfileImport) {
    return rejectBase('overseas-import', { match, model: modelObj, status: 'REJECTED' });
  }

  const varRes = resolveMatchingVariations(
    candidate.models,
    profile,
    state,
    modelObj,
    candidate.title
  );
  if (varRes.status === 'bait_no_match') {
    return rejectBase('bait-options-no-match', {
      match,
      model: modelObj,
      warnings: ['bait-no-match'],
      availableSummary: varRes.availableSummary,
      status: 'REJECTED',
    });
  }

  if (varRes.status === 'matched') {
    const searchQuery =
      typeof state?.lastSearchQuery === 'string' ? state.lastSearchQuery.trim() : '';
    const searchTarget =
      varRes.targetItem ??
      (searchQuery && !state?.extraInclude ? matchCatalogItem(searchQuery, profile) : null);
    if (searchTarget) {
      const targetModel = searchTarget.model ?? searchTarget.item ?? searchTarget;
      match = {
        ...match,
        ...searchTarget,
        item: targetModel,
        model: targetModel,
        name: targetModel.name ?? searchTarget.name ?? match.name,
        fuzzyBrand: typeof searchTarget.fuzzyBrand === 'boolean' ? searchTarget.fuzzyBrand : false,
      };
      modelObj = targetModel;
    }
  }

  const floorAdj =
    typeof profile.getFloorAdjustment === 'function'
      ? profile.getFloorAdjustment(normalizedText, modelObj)
      : 0;

  const baseMinPlausible =
    modelObj.minClean ??
    match.minPlausible ??
    profile.minPlausiblePrice ??
    profile.minPlausible ??
    100;
  const minPlausible = Math.max(100, baseMinPlausible + floorAdj);
  const maxPlausible = match.maxPlausible ?? profile.maxPlausible;

  let priceInfo;
  const hasVerifiedModels = Array.isArray(candidate.models) && candidate.models.length > 0;
  let needsOptionCheck = false;

  if (varRes.status === 'matched') {
    priceInfo = {
      price: varRes.realPrice,
      effectivePrice: varRes.realPrice,
      listedPrice: varRes.realPrice,
      source: 'variation',
      isPlaceholder: false,
      isBaitRange: false,
      replacedPlaceholder: false,
      priceRange: null,
      extractedPrices: [],
    };
  } else {
    priceInfo = resolveEffectivePrice(candidate, {
      minPlausible,
      maxPlausible,
    });

    if ((candidate.needsOptionCheck || priceInfo.isBaitRange) && !hasVerifiedModels) {
      needsOptionCheck = true;
      if (priceInfo.price == null) {
        const relaxedPriceInfo = resolveEffectivePrice(candidate, {
          minPlausible: 1,
          maxPlausible,
        });
        if (relaxedPriceInfo.price != null) {
          priceInfo = relaxedPriceInfo;
        }
      }
    }
  }

  if (priceInfo.price == null) {
    return rejectBase(
      priceInfo.isBaitRange ? 'sku-bait-range' : 'no-valid-price',
      { match, model: modelObj, priceInfo, status: 'REJECTED' }
    );
  }

  const minBudget = Number(state?.minPrice);
  const maxBudget = Number(state?.maxPrice);
  if (Number.isFinite(minBudget) && minBudget > 0 && priceInfo.price < minBudget) {
    return rejectBase('below-min-price', {
      match,
      model: modelObj,
      priceInfo,
      matchedOption: varRes.status === 'matched' ? (varRes.bestOption ?? null) : null,
      matchedVariantName: varRes.status === 'matched' ? varRes.matchedVariantName : null,
      status: 'OUT_OF_RANGE',
    });
  }
  if (Number.isFinite(maxBudget) && maxBudget > 0 && priceInfo.price > maxBudget) {
    return rejectBase('above-max-price', {
      match,
      model: modelObj,
      priceInfo,
      matchedOption: varRes.status === 'matched' ? (varRes.bestOption ?? null) : null,
      matchedVariantName: varRes.status === 'matched' ? varRes.matchedVariantName : null,
      status: 'OUT_OF_RANGE',
    });
  }

  const isOverseas = Boolean(
    candidate.isOverseas ||
    OVERSEAS_RE.test([candidate.location, candidate.shippingFrom, rawText].filter(Boolean).join(' '))
  );
  const isImport = Boolean(isOverseas || isProfileImport);

  const profileSignals =
    typeof profile.analyzeSignals === 'function'
      ? profile.analyzeSignals({
          text: normalizedText,
          combinedAll: rawText,
          model: modelObj,
          isImport,
        })
      : null;

  const staticFairPrice =
    (options.marketPrice > 0 ? options.marketPrice : null) ??
    (profileSignals && profileSignals.fairPrice > 0 ? profileSignals.fairPrice : null) ??
    (match.marketPrice > 0 ? match.marketPrice : null) ??
    (match.fairPrice > 0 ? match.fairPrice : null) ??
    (match.fair256 > 0 ? match.fair256 : null) ??
    (match.targetPrice > 0 ? match.targetPrice : null) ??
    (profile.defaultMarketPrice > 0 ? profile.defaultMarketPrice : null) ??
    null;

  const targetId = modelObj?.id ?? match.id ?? '__default__';
  const dynamicMedian =
    marketMedians && typeof marketMedians[targetId] === 'number' && marketMedians[targetId] > 0
      ? marketMedians[targetId]
      : null;
  const isAutoFairPrice = staticFairPrice == null;
  const marketPrice = staticFairPrice ?? dynamicMedian ?? null;

  const warnings = [];
  const tags = Array.isArray(profileSignals?.tags) ? [...profileSignals.tags] : [];
  const hwScore = profileSignals?.hwScore ?? modelObj?.specScore ?? modelObj?.hwScore ?? 0;
  let score = profileSignals?.scoreDelta ?? 0;

  if (varRes.status === 'matched') {
    tags.push(`✅ Real SKU: ${varRes.matchedVariantName}`);
    if (varRes.isBaitCard) {
      tags.push('⚠️ Bait Card');
    }
  }

  // Base value score from discount vs market price.
  let discountPct = null;
  if (marketPrice != null && marketPrice > 0) {
    discountPct = (marketPrice - priceInfo.price) / marketPrice;
    score += Math.round(discountPct * 100);
  }

  if (needsOptionCheck) {
    warnings.push('check-options');
    score -= 18;
  }

  // Bait-range penalty (when upper SKU price was resolved, still warn & penalize).
  if (priceInfo.isBaitRange) {
    warnings.push('sku-bait-range');
    score -= 25;
  }

  // Local zone detection (never hardcoded).
  const localZoneRe =
    options.localZoneRe ??
    buildLocalZoneRegex(state.localZones ?? options.localZones ?? profile.localZones);
  const locationText = [candidate.location, candidate.pickupLocation]
    .filter(Boolean)
    .join(' ');
  const isLocal = Boolean(localZoneRe && locationText && localZoneRe.test(locationText));
  if (isLocal) {
    score += 15;
  }

  if (isMall) score += 20;
  else if (isPreferred) score += 10;

  const rating = typeof candidate.rating === 'number' ? candidate.rating : null;
  const ratingCount = typeof candidate.ratingCount === 'number' ? candidate.ratingCount : 0;
  const soldCount = typeof candidate.soldCount === 'number'
    ? candidate.soldCount
    : (typeof candidate.sold === 'number' ? candidate.sold : null);

  if (rating != null && rating > 0) {
    if (rating >= 4.7 && (ratingCount >= 3 || (soldCount ?? 0) >= 5)) score += 8;
    else if (rating >= 4.3) score += 4;
    else if (rating < 3.8) {
      score -= 15;
      warnings.push('low-rating');
    }
  }

  if (soldCount != null) {
    if (soldCount >= 50) score += 8;
    else if (soldCount >= 10) score += 4;
    else if (soldCount === 0 && (rating == null || rating === 0) && !isMall) {
      score -= 5;
    }
  }

  // Import / overseas note when `allowImport` is enabled.
  if (isOverseas && !isMall) {
    score -= 5;
    warnings.push('overseas-import');
  }

  // Freshness (`creationTime`), respected when available; not penalized if card-only adapter.
  const createdMs = toTimestampMs(candidate.creationTime ?? candidate.createdAt);
  let ageHours = null;
  if (createdMs != null) {
    ageHours = Math.max(0, (now - createdMs) / 3600000);
    if (ageHours <= 6) score += 15;
    else if (ageHours <= 24) score += 10;
    else if (ageHours <= 72) score += 4;
    else if (ageHours >= 30 * 24) {
      score -= 20;
      warnings.push('stale-listing');
    } else if (ageHours >= 14 * 24) {
      score -= 10;
      warnings.push('aging-listing');
    }
  }

  // Seller age signals.
  const sellerAgeDays = resolveSellerAgeDays(candidate, now);
  if (sellerAgeDays != null) {
    if (sellerAgeDays < 30) {
      score -= 25;
      warnings.push('new-seller');
    } else if (sellerAgeDays < 90) {
      score -= 12;
      warnings.push('young-seller');
    } else if (sellerAgeDays >= 730) {
      score += 12;
    } else if (sellerAgeDays >= 365) {
      score += 8;
    }
  }

  // Remote scam-zone dampening:
  // Non-local, non-Mall listings with suspiciously steep discounts, shipping-only cues,
  // or brand-new/low-trust sellers are dampened to prevent scam baits from topping results.
  const hasShippingOnlyCue = hasUnnegatedPattern(rawText, SHIPPING_ONLY_RISK_RE);
  const steepDiscount = discountPct != null && discountPct >= 0.45;
  const lowTrustSeller =
    (sellerAgeDays != null && sellerAgeDays < 45) ||
    (soldCount === 0 && !isPreferred && !isMall && rating == null);

  let scamDampened = false;
  if (!isLocal && !isMall && (hasShippingOnlyCue || (steepDiscount && (lowTrustSeller || Boolean(localZoneRe))))) {
    scamDampened = true;
    score -= hasShippingOnlyCue ? 35 : 25;
    warnings.push(hasShippingOnlyCue ? 'shipping-only-risk' : 'remote-scam-risk');
  }

  const isSafeChannel = Boolean(
    isLocal ||
    isMall ||
    adapterCapabilities.isSafeChannel ||
    adapterCapabilities.hasEscrow
  );

  const needsEnrichment = supportsBackgroundFetch && !candidate.enriched;

  const classification = classifyCandidate(candidate, match, priceInfo, {
    marketPrice,
    scamDampened,
  });

  if (match.fuzzyBrand) {
    warnings.push('fuzzy-brand-match');
  }

  return {
    id: candidate.id ?? candidate.listingId ?? null,
    url: candidate.url ?? null,
    title: candidate.title ?? match.name,
    status: 'MATCH',
    candidate,
    snap: snapObj,
    enr: enrObj,
    match,
    model: modelObj,
    priceInfo,
    price: priceInfo.price,
    priceValue: priceInfo.price,
    priceText: buildPriceText(priceInfo),
    fairPrice: marketPrice,
    marketPrice,
    isAutoFairPrice,
    discountPct: classification.discountPct,
    savings: classification.savings,
    savedBaht: classification.savings,
    hwScore,
    tags,
    tier: classification.tier,
    score,
    rejected: false,
    rejectReason: null,
    isLocal,
    isReachable: isLocal,
    isSafeChannel,
    isImport,
    isMall,
    isPreferred,
    scamDampened,
    needsEnrichment,
    needsOptionCheck,
    matchedOption: varRes.status === 'matched' ? (varRes.bestOption ?? null) : null,
    matchedVariantName: varRes.status === 'matched' ? varRes.matchedVariantName : null,
    isBaitCard: varRes.status === 'matched' ? varRes.isBaitCard : Boolean(priceInfo.isBaitRange),
    cheapestOverallPrice: varRes.status === 'matched' ? varRes.cheapestOverallPrice : null,
    warnings,
    signals: {
      ...(profileSignals || {}),
      ageHours,
      sellerAgeDays,
      rating,
      ratingCount,
      soldCount,
      isOverseas: isImport,
      supportsBackgroundFetch,
      needsOptionCheck,
      matchedOption: varRes.status === 'matched' ? (varRes.bestOption ?? null) : null,
      matchedVariantName: varRes.status === 'matched' ? varRes.matchedVariantName : null,
      isBaitCard: varRes.status === 'matched' ? varRes.isBaitCard : Boolean(priceInfo.isBaitRange),
      cheapestOverallPrice: varRes.status === 'matched' ? varRes.cheapestOverallPrice : null,
    },
    evaluatedAt: now,
  };
}

/**
 * Return a sorted copy of evaluated candidates.
 * Default (`'score_desc'`): non-rejected first, then tier, score, discount, price ascending.
 *
 * @param {object[]} items
 * @param {string} [sortMode='score_desc']
 * @returns {object[]}
 */
function sortEvaluated(items, sortMode = 'score_desc') {
  if (!Array.isArray(items)) return [];

  const compareScoreDesc = (a, b) => {
    const tierDiff = (TIER_RANK[b?.tier] ?? -1) - (TIER_RANK[a?.tier] ?? -1);
    if (tierDiff !== 0) return tierDiff;

    const scoreDiff = (b?.score ?? -Infinity) - (a?.score ?? -Infinity);
    if (scoreDiff !== 0) return scoreDiff;

    const discDiff = (b?.discountPct ?? -Infinity) - (a?.discountPct ?? -Infinity);
    if (discDiff !== 0) return discDiff;

    return (a?.price ?? Infinity) - (b?.price ?? Infinity);
  };

  return [...items].sort((a, b) => {
    const rejDiff = Number(Boolean(a?.rejected)) - Number(Boolean(b?.rejected));
    if (rejDiff !== 0) return rejDiff;

    if (sortMode === 'price_asc') {
      const pDiff = (a?.priceValue ?? a?.price ?? Infinity) - (b?.priceValue ?? b?.price ?? Infinity);
      if (pDiff !== 0) return pDiff;
      return compareScoreDesc(a, b);
    }

    if (sortMode === 'price_desc') {
      const pDiff = (b?.priceValue ?? b?.price ?? -Infinity) - (a?.priceValue ?? a?.price ?? -Infinity);
      if (pDiff !== 0) return pDiff;
      return compareScoreDesc(a, b);
    }

    if (sortMode === 'discount_desc') {
      const dDiff = (b?.discountPct ?? -Infinity) - (a?.discountPct ?? -Infinity);
      if (dDiff !== 0) return dDiff;
      return compareScoreDesc(a, b);
    }

    if (sortMode === 'newest' || sortMode === 'created_desc') {
      const tA = toTimestampMs(a?.candidate?.creationTime ?? a?.candidate?.createdAt) ?? 0;
      const tB = toTimestampMs(b?.candidate?.creationTime ?? b?.candidate?.createdAt) ?? 0;
      if (tB !== tA) return tB - tA;
      return compareScoreDesc(a, b);
    }

    return compareScoreDesc(a, b);
  });
}

function canonicalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const u = new URL(rawUrl);
    for (const key of [...u.searchParams.keys()]) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        u.searchParams.delete(key);
      }
    }
    u.hash = '';
    return u.toString().replace(/\/+$/, '');
  } catch {
    return rawUrl.trim();
  }
}

/**
 * Deduplicate evaluated listings by canonical URL, listing ID, or seller+item+price fingerprint,
 * keeping the highest-scoring / enriched entry.
 *
 * @param {object[]} items
 * @returns {object[]}
 */
function dedupeEvaluated(items) {
  if (!Array.isArray(items)) return [];
  const byKey = new Map();

  for (const item of items) {
    if (!item) continue;
    const canonUrl = canonicalizeUrl(item.url ?? item.candidate?.url);
    const idKey = item.id != null ? `id:${item.id}` : null;
    const seller = normalizeText(item.candidate?.sellerId ?? item.candidate?.seller ?? item.candidate?.sellerName ?? '');
    const model = normalizeText(item.match?.name ?? item.title ?? '');
    const fpKey = `fp:${seller}|${model}|${item.price ?? ''}`;

    const keys = [canonUrl ? `url:${canonUrl}` : null, idKey, fpKey].filter(Boolean);
    let existingKey = null;
    for (const k of keys) {
      if (byKey.has(k)) {
        existingKey = k;
        break;
      }
    }

    if (!existingKey) {
      const primary = keys[0];
      byKey.set(primary, { item, keys });
      for (const k of keys) byKey.set(k, { item, keys });
    } else {
      const prev = byKey.get(existingKey).item;
      const itemBetter =
        (Number(!item.rejected) > Number(!prev.rejected)) ||
        (item.rejected === prev.rejected && (item.score ?? -Infinity) > (prev.score ?? -Infinity));
      if (itemBetter) {
        const mergedKeys = new Set([...byKey.get(existingKey).keys, ...keys]);
        for (const k of mergedKeys) byKey.set(k, { item, keys: [...mergedKeys] });
      }
    }
  }

  const unique = [];
  const seenObjs = new Set();
  for (const { item } of byKey.values()) {
    if (!seenObjs.has(item)) {
      seenObjs.add(item);
      unique.push(item);
    }
  }
  return unique;
}

function getEnrichRecord(enrichCache, id) {
  if (!enrichCache || id == null) return null;
  if (enrichCache instanceof Map) {
    return enrichCache.get(id) ?? enrichCache.get(String(id)) ?? null;
  }
  return enrichCache[id] ?? enrichCache[String(id)] ?? null;
}

/**
 * Evaluate a full pool of listing snapshots in two passes:
 * 1. Pass 1 evaluates all snaps with `enrichCache` and groups clean, in-budget
 *    prices for targets with dynamic/auto fairPrice (`fairPrice === null || fairPrice === 0`).
 * 2. Computes `computeTrimmedMedian(prices)` per target (falling back to
 *    `Math.round((state.maxPrice || 20000) * 0.85)` when fewer than 2 samples exist),
 *    then Pass 2 finalizes scores/discounts/tiers for dynamic targets, applies
 *    `state.safeOnly`, sorts, and deduplicates (`state.hideDupes`).
 *
 * @param {Array<object>|Map<string, object>} snaps
 * @param {Record<string, object>|Map<string, object>|null} enrichCache
 * @param {object} [profile={}]
 * @param {object} [state={}]
 * @param {object} [adapterCapabilities={}]
 * @returns {{ ranked: object[], rejectedLog: object[], stats: object, marketMedians: Record<string, number> }}
 */
function evaluatePool(snaps, enrichCache, profile = {}, state = {}, adapterCapabilities = {}) {
  const snapList = snaps instanceof Map
    ? [...snaps.values()]
    : (Array.isArray(snaps) ? snaps : []);

  const pass1 = [];
  const dynamicPricesByTarget = new Map();
  const dynamicTargetsSeen = new Set();

  for (const snap of snapList) {
    const id = snap?.id ?? snap?.listingId ?? null;
    const enr = getEnrichRecord(enrichCache, id);
    const ev = evaluateCandidate(snap, enr, profile, state, adapterCapabilities);
    pass1.push({ snap, enr, ev });

    const targetNeedsDynamic = Boolean(
      ev.status === 'MATCH' &&
      (ev.isAutoFairPrice || ev.fairPrice === null || ev.fairPrice === 0 || (profile?.isDynamicPricing && !(ev.fairPrice > 0)))
    );

    if (targetNeedsDynamic) {
      const targetId = ev.model?.id ?? ev.match?.id ?? '__default__';
      dynamicTargetsSeen.add(targetId);
      if (
        ev.priceValue > 0 &&
        !ev.needsOptionCheck &&
        !ev.priceInfo?.isBaitRange &&
        !ev.priceInfo?.isPlaceholder
      ) {
        if (!dynamicPricesByTarget.has(targetId)) {
          dynamicPricesByTarget.set(targetId, []);
        }
        dynamicPricesByTarget.get(targetId).push(ev.priceValue);
      }
    }
  }

  const marketMedians = {};
  const fallbackBudget = Number(state?.maxPrice) > 0 ? Number(state.maxPrice) : 20000;
  const fallbackFairPrice = Math.round(fallbackBudget * 0.85);

  for (const targetId of dynamicTargetsSeen) {
    const samples = dynamicPricesByTarget.get(targetId) || [];
    if (samples.length >= 2) {
      const med = computeTrimmedMedian(samples);
      marketMedians[targetId] = med != null && med > 0 ? Math.round(med) : fallbackFairPrice;
    } else {
      marketMedians[targetId] = fallbackFairPrice;
    }
  }

  const hasDynamicMedians = Object.keys(marketMedians).length > 0;
  const pass2Caps = hasDynamicMedians
    ? { ...adapterCapabilities, marketMedians }
    : adapterCapabilities;

  const matched = [];
  const rejectedLog = [];
  let enrichedCount = 0;

  for (const { snap, enr, ev: ev1 } of pass1) {
    if (ev1.candidate?.enriched) enrichedCount += 1;

    const ev =
      hasDynamicMedians && ev1.status === 'MATCH' && ev1.isAutoFairPrice
        ? evaluateCandidate(snap, enr, profile, state, pass2Caps)
        : ev1;

    if (ev.status !== 'MATCH' || ev.rejected) {
      rejectedLog.push(ev);
      continue;
    }

    if (state?.safeOnly && !ev.isSafeChannel) {
      rejectedLog.push({
        ...ev,
        status: 'REJECTED',
        rejected: true,
        rejectReason: 'unsafe-channel',
        tier: 'REJECT',
        score: -Infinity,
      });
      continue;
    }

    matched.push(ev);
  }

  const deduped = state?.hideDupes !== false ? dedupeEvaluated(matched) : matched;
  const ranked = sortEvaluated(deduped, state?.sortMode || 'score_desc');

  const stats = {
    total: snapList.length,
    scanned: snapList.length,
    matched: ranked.length,
    rejected: rejectedLog.length,
    outOfRange: rejectedLog.filter((r) => r.status === 'OUT_OF_RANGE').length,
    notTarget: rejectedLog.filter((r) => r.status === 'NOT_TARGET').length,
    enriched: enrichedCount,
  };

  return {
    ranked,
    rejectedLog,
    stats,
    marketMedians,
  };
}

/**
 * Render a Markdown summary of top qualifying evaluated deals.
 *
 * @param {object[]} items
 * @param {{ limit?: number, currency?: string, title?: string }} [options={}]
 * @returns {string}
 */
function generateTopMarkdown(items, options = {}) {
  const limit = options.limit ?? 10;
  const currency = options.currency ?? '฿';
  const heading = options.title ?? 'Top Marketplace Deals';

  const qualified = sortEvaluated(dedupeEvaluated(items)).filter(
    (entry) => entry && !entry.rejected
  );
  const top = qualified.slice(0, limit);

  if (top.length === 0) {
    return `## ${heading}\n\nNo qualifying deals found.\n`;
  }

  const lines = [`## ${heading} (${top.length})`, ''];
  top.forEach((entry, idx) => {
    const model = entry.match?.name ?? entry.title ?? 'Listing';
    const priceStr =
      entry.price != null ? `${currency}${entry.price.toLocaleString('en-US')}` : 'N/A';
    const marketStr =
      entry.marketPrice != null
        ? `${currency}${entry.marketPrice.toLocaleString('en-US')}`
        : 'N/A';
    const discStr =
      entry.discountPct != null
        ? `${Math.round(entry.discountPct * 100)}% off`
        : 'N/A';
    const badges = [
      formatEnum(entry.tier),
      entry.isLocal ? 'Local' : null,
      entry.isMall ? 'Mall' : entry.isPreferred ? 'Preferred' : null,
      ...(entry.warnings || []).map((w) => `Warning: ${formatEnum(w)}`),
    ]
      .filter(Boolean)
      .join(' | ');

    const linkPart = entry.url ? ` — [View](${entry.url})` : '';
    lines.push(
      `${idx + 1}. **${model}** — **${priceStr}** (Market: ${marketStr}, ${discStr}, Score: ${entry.score}) [${badges}]${linkPart}`
    );
  });

  return `${lines.join('\n')}\n`;
}

  },
  "core/storage.js": function (__require, exports, module) {
Object.defineProperty(exports, "CACHE_TTL_MS", { enumerable: true, get: () => CACHE_TTL_MS });
Object.defineProperty(exports, "MAX_CACHE_ITEMS", { enumerable: true, get: () => MAX_CACHE_ITEMS });
Object.defineProperty(exports, "getDefaultState", { enumerable: true, get: () => getDefaultState });
Object.defineProperty(exports, "loadState", { enumerable: true, get: () => loadState });
Object.defineProperty(exports, "saveState", { enumerable: true, get: () => saveState });
Object.defineProperty(exports, "loadEnrichCache", { enumerable: true, get: () => loadEnrichCache });
Object.defineProperty(exports, "saveEnrichCache", { enumerable: true, get: () => saveEnrichCache });
Object.defineProperty(exports, "hydrateFromExtensionStorage", { enumerable: true, get: () => hydrateFromExtensionStorage });
Object.defineProperty(exports, "watchEnrichCache", { enumerable: true, get: () => watchEnrichCache });
Object.defineProperty(exports, "savePoolSnapshot", { enumerable: true, get: () => savePoolSnapshot });
Object.defineProperty(exports, "loadPoolSnapshot", { enumerable: true, get: () => loadPoolSnapshot });
/**
 * Persistent state and TTL-bounded enrichment cache storage for userscript,
 * MV3 extension `chrome.storage.local`, browser `localStorage`, and Node test environments.
 */

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ITEMS = 500;

const STATE_KEY = 'mds:state:v1';
const ENRICH_CACHE_KEY = 'mds:enrichCache:v1';
const POOL_SNAPSHOT_PREFIX = 'mds:pool:v1:';

const memoryStore = new Map();

function getExtensionLocalStorage() {
  try {
    if (
      typeof globalThis.chrome !== 'undefined' &&
      globalThis.chrome?.storage?.local &&
      typeof globalThis.chrome.storage.local.get === 'function'
    ) {
      return globalThis.chrome.storage.local;
    }
  } catch {
    // Ignore restricted context access errors.
  }
  return null;
}

function mirrorToExtensionStorage(key, serializedValue) {
  const extStorage = getExtensionLocalStorage();
  if (!extStorage || typeof extStorage.set !== 'function') return;
  try {
    const res = extStorage.set({ [key]: serializedValue });
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // Ignore extension storage quota/context invalidation errors.
  }
}

function readRaw(key, storageImpl) {
  if (storageImpl) {
    if (typeof storageImpl.getValue === 'function') {
      return storageImpl.getValue(key, null);
    }
    if (typeof storageImpl.getItem === 'function') {
      return storageImpl.getItem(key);
    }
  }

  if (typeof globalThis.GM_getValue === 'function') {
    try {
      return globalThis.GM_getValue(key, null);
    } catch {
      // Fall through to localStorage / memoryStore.
    }
  }

  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      return globalThis.localStorage.getItem(key);
    } catch {
      // Fall through to memoryStore.
    }
  }

  return memoryStore.has(key) ? memoryStore.get(key) : null;
}

function writeRaw(key, value, storageImpl) {
  if (storageImpl) {
    if (typeof storageImpl.setValue === 'function') {
      storageImpl.setValue(key, value);
      return true;
    }
    if (typeof storageImpl.setItem === 'function') {
      storageImpl.setItem(key, value);
      return true;
    }
  }

  if (typeof globalThis.GM_setValue === 'function') {
    try {
      globalThis.GM_setValue(key, value);
      return true;
    } catch {
      // Fall through to localStorage / memoryStore.
    }
  }

  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      globalThis.localStorage.setItem(key, value);
      return true;
    } catch {
      // Fall through to memoryStore.
    }
  }

  memoryStore.set(key, value);
  return true;
}

/**
 * Return a fresh default application state object.
 *
 * @returns {object}
 */
function getDefaultState() {
  return {
    version: 1,
    profileId: 'smartphones',
    activeProfile: null,
    minPrice: 9500,
    maxPrice: 24000,
    scrollSec: 25,
    maxDescReads: 120,
    maxPages: 5,
    autoCloseVerifiedTabs: false,
    autoSelectVariation: true,
    lastSearchQuery: '',
    localZones: '',
    homeCity: '',
    safeOnly: false,
    allowImport: true,
    hideDupes: true,
    hidePageNonMatches: false,
    sortMode: 'score_desc',
    minimized: false,
    customBudget: false,
    minDiscountPct: 0.12,
    extraInclude: '',
    extraExclude: '',
    customRules: {
      templateId: 'gpu_3060_12gb',
      include: '',
      mustAlso: '',
      excludeStrict: '',
      excludeDefects: '',
      bonus: '',
      warn: '',
      targetFairPrice: 0,
      minCleanRatio: 0.5,
    },
    savedPresets: {},
    seenIds: [],
    dismissedIds: [],
    blockedSellers: [],
    stats: {
      scanned: 0,
      matched: 0,
      alerted: 0,
    },
    updatedAt: null,
  };
}

function normalizeLoadedState(raw) {
  const defaults = getDefaultState();
  if (raw == null) return defaults;

  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return defaults;
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return defaults;
  }

  const localZones = Array.isArray(parsed.localZones)
    ? [...parsed.localZones]
    : (typeof parsed.localZones === 'string' ? parsed.localZones : defaults.localZones);

  const lastSearchQuery =
    typeof parsed.lastSearchQuery === 'string'
      ? parsed.lastSearchQuery
      : defaults.lastSearchQuery;

  const autoSelectVariation =
    typeof parsed.autoSelectVariation === 'boolean'
      ? parsed.autoSelectVariation
      : defaults.autoSelectVariation;

  const profileId =
    (typeof parsed.profileId === 'string' && parsed.profileId.trim())
      ? parsed.profileId
      : (typeof parsed.activeProfile === 'string' && parsed.activeProfile.trim()
          ? parsed.activeProfile
          : defaults.profileId);

  return {
    ...defaults,
    ...parsed,
    profileId,
    localZones,
    lastSearchQuery,
    autoSelectVariation,
    customRules: {
      ...defaults.customRules,
      ...(parsed.customRules && typeof parsed.customRules === 'object' && !Array.isArray(parsed.customRules)
        ? parsed.customRules
        : {}),
    },
    savedPresets:
      parsed.savedPresets && typeof parsed.savedPresets === 'object' && !Array.isArray(parsed.savedPresets)
        ? { ...parsed.savedPresets }
        : { ...defaults.savedPresets },
    seenIds: Array.isArray(parsed.seenIds) ? [...parsed.seenIds] : defaults.seenIds,
    dismissedIds: Array.isArray(parsed.dismissedIds)
      ? [...parsed.dismissedIds]
      : defaults.dismissedIds,
    blockedSellers: Array.isArray(parsed.blockedSellers)
      ? [...parsed.blockedSellers]
      : defaults.blockedSellers,
    stats: {
      ...defaults.stats,
      ...(parsed.stats && typeof parsed.stats === 'object' && !Array.isArray(parsed.stats)
        ? parsed.stats
        : {}),
    },
  };
}

/**
 * Load persisted state merged onto `getDefaultState()`.
 *
 * @param {object} [storageImpl]
 * @returns {object}
 */
function loadState(storageImpl) {
  const raw = readRaw(STATE_KEY, storageImpl);
  return normalizeLoadedState(raw);
}

/**
 * Persist state safely and return the saved snapshot.
 *
 * @param {object} state
 * @param {object} [storageImpl]
 * @returns {object}
 */
function saveState(state, storageImpl) {
  const defaults = getDefaultState();
  const input = state && typeof state === 'object' ? state : {};
  const snapshot = {
    ...defaults,
    ...input,
    customRules: {
      ...defaults.customRules,
      ...(input.customRules && typeof input.customRules === 'object' && !Array.isArray(input.customRules)
        ? input.customRules
        : {}),
    },
    savedPresets:
      input.savedPresets && typeof input.savedPresets === 'object' && !Array.isArray(input.savedPresets)
        ? { ...input.savedPresets }
        : { ...defaults.savedPresets },
    stats: {
      ...defaults.stats,
      ...(input.stats && typeof input.stats === 'object' && !Array.isArray(input.stats)
        ? input.stats
        : {}),
    },
    updatedAt: Date.now(),
  };

  try {
    const serialized = JSON.stringify(snapshot);
    writeRaw(STATE_KEY, serialized, storageImpl);
    if (!storageImpl) {
      mirrorToExtensionStorage(STATE_KEY, serialized);
    }
  } catch {
    // Ignore serialization/quota errors to keep scraper loop resilient.
  }
  return snapshot;
}

function pruneEnrichCache(cache, now = Date.now(), ttlMs = CACHE_TTL_MS, maxItems = MAX_CACHE_ITEMS) {
  if (!cache || typeof cache !== 'object' || Array.isArray(cache)) {
    return {};
  }

  const validEntries = [];
  for (const [key, entry] of Object.entries(cache)) {
    if (!entry || typeof entry !== 'object') continue;
    const ts = typeof entry.cachedAt === 'number'
      ? entry.cachedAt
      : (typeof entry.ts === 'number' ? entry.ts : null);
    if (ts == null || !Number.isFinite(ts)) continue;
    if (now - ts > ttlMs) continue;
    validEntries.push([key, entry, ts]);
  }

  // Keep newest entries up to `maxItems`.
  if (validEntries.length > maxItems) {
    validEntries.sort((a, b) => b[2] - a[2]);
    validEntries.length = maxItems;
  }

  const pruned = {};
  for (const [key, entry] of validEntries) {
    pruned[key] = entry;
  }
  return pruned;
}

function parseCachePayload(raw, now = Date.now()) {
  if (raw == null) return {};
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return pruneEnrichCache(parsed, now);
}

/**
 * Load the enrichment cache, automatically pruning entries older than `CACHE_TTL_MS`
 * and capping size to `MAX_CACHE_ITEMS`.
 *
 * @param {object} [storageImpl]
 * @param {number} [now=Date.now()]
 * @returns {Record<string, object>}
 */
function loadEnrichCache(storageImpl, now = Date.now()) {
  const raw = readRaw(ENRICH_CACHE_KEY, storageImpl);
  return parseCachePayload(raw, now);
}

/**
 * Prune expired/excess entries and persist the enrichment cache.
 *
 * @param {Record<string, object>} cache
 * @param {object} [storageImpl]
 * @param {number} [now=Date.now()]
 * @returns {Record<string, object>}
 */
function saveEnrichCache(cache, storageImpl, now = Date.now()) {
  const pruned = pruneEnrichCache(cache, now);
  try {
    const serialized = JSON.stringify(pruned);
    writeRaw(ENRICH_CACHE_KEY, serialized, storageImpl);
    if (!storageImpl) {
      mirrorToExtensionStorage(ENRICH_CACHE_KEY, serialized);
    }
  } catch {
    // Ignore quota errors.
  }
  return pruned;
}

/**
 * Hydrate local state and enrichment cache from MV3 `chrome.storage.local` when available.
 * Invokes `callback({ state, enrichCache })` and resolves a Promise with the same payload.
 *
 * @param {(result: { state: object, enrichCache: Record<string, object> }) => void} [callback]
 * @returns {Promise<{ state: object, enrichCache: Record<string, object> }>}
 */
function hydrateFromExtensionStorage(callback) {
  const extStorage = getExtensionLocalStorage();
  if (!extStorage) {
    const fallback = {
      state: loadState(),
      enrichCache: loadEnrichCache(),
    };
    if (typeof callback === 'function') {
      callback(fallback);
    }
    return Promise.resolve(fallback);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (items) => {
      if (settled) return;
      settled = true;

      const hasState = items && Object.prototype.hasOwnProperty.call(items, STATE_KEY) && items[STATE_KEY] != null;
      const hasCache = items && Object.prototype.hasOwnProperty.call(items, ENRICH_CACHE_KEY) && items[ENRICH_CACHE_KEY] != null;

      let state;
      if (hasState) {
        state = normalizeLoadedState(items[STATE_KEY]);
        try {
          writeRaw(STATE_KEY, JSON.stringify(state));
        } catch {
          // Ignore local mirror write failure.
        }
      } else {
        state = loadState();
      }

      let enrichCache;
      if (hasCache) {
        enrichCache = parseCachePayload(items[ENRICH_CACHE_KEY]);
        try {
          writeRaw(ENRICH_CACHE_KEY, JSON.stringify(enrichCache));
        } catch {
          // Ignore local mirror write failure.
        }
      } else {
        enrichCache = loadEnrichCache();
      }

      const result = { state, enrichCache };
      if (typeof callback === 'function') {
        callback(result);
      }
      resolve(result);
    };

    try {
      const maybePromise = extStorage.get([STATE_KEY, ENRICH_CACHE_KEY], (items) => {
        finish(items || {});
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then((items) => finish(items || {}), () => finish({}));
      }
    } catch {
      finish({});
    }
  });
}

/**
 * Subscribe to cross-tab enrichment cache updates via userscript `GM_addValueChangeListener`,
 * MV3 `chrome.storage.onChanged`, and `window.addEventListener('storage')`.
 *
 * @param {(cache: Record<string, object>) => void} onChange
 * @returns {() => void} Unsubscribe cleanup function.
 */
function watchEnrichCache(onChange) {
  if (typeof onChange !== 'function') {
    return () => {};
  }

  const cleanups = [];

  if (typeof globalThis.GM_addValueChangeListener === 'function') {
    try {
      const listenerId = globalThis.GM_addValueChangeListener(
        ENRICH_CACHE_KEY,
        (_name, _oldValue, newValue, remote) => {
          if (remote === false) return;
          onChange(parseCachePayload(newValue));
        }
      );
      cleanups.push(() => {
        if (typeof globalThis.GM_removeValueChangeListener === 'function' && listenerId != null) {
          globalThis.GM_removeValueChangeListener(listenerId);
        }
      });
    } catch {
      // Ignore userscript listener registration errors.
    }
  }

  try {
    if (
      typeof globalThis.chrome !== 'undefined' &&
      globalThis.chrome?.storage?.onChanged &&
      typeof globalThis.chrome.storage.onChanged.addListener === 'function'
    ) {
      const extListener = (changes, areaName) => {
        if (areaName && areaName !== 'local') return;
        if (!changes || !Object.prototype.hasOwnProperty.call(changes, ENRICH_CACHE_KEY)) return;
        const parsed = parseCachePayload(changes[ENRICH_CACHE_KEY]?.newValue);
        try {
          writeRaw(ENRICH_CACHE_KEY, JSON.stringify(parsed));
        } catch {
          // Ignore local mirror write failure.
        }
        onChange(parsed);
      };
      globalThis.chrome.storage.onChanged.addListener(extListener);
      cleanups.push(() => {
        try {
          globalThis.chrome?.storage?.onChanged?.removeListener?.(extListener);
        } catch {
          // Ignore listener removal errors.
        }
      });
    }
  } catch {
    // Ignore extension storage listener errors.
  }

  try {
    if (
      typeof globalThis.window !== 'undefined' &&
      typeof globalThis.window.addEventListener === 'function'
    ) {
      const storageListener = (event) => {
        if (!event || event.key !== ENRICH_CACHE_KEY) return;
        onChange(parseCachePayload(event.newValue));
      };
      globalThis.window.addEventListener('storage', storageListener);
      cleanups.push(() => {
        try {
          globalThis.window?.removeEventListener?.('storage', storageListener);
        } catch {
          // Ignore listener removal errors.
        }
      });
    }
  } catch {
    // Ignore window storage listener errors.
  }

  return () => {
    for (const cleanup of cleanups) {
      try {
        cleanup();
      } catch {
        // Ignore cleanup errors.
      }
    }
  };
}

function getSessionStorage() {
  try {
    if (
      typeof globalThis.sessionStorage !== 'undefined' &&
      typeof globalThis.sessionStorage.getItem === 'function' &&
      typeof globalThis.sessionStorage.setItem === 'function'
    ) {
      return globalThis.sessionStorage;
    }
  } catch {
    // Ignore restricted sessionStorage access (e.g., sandboxed iframe or Node).
  }
  return null;
}

function getPoolSnapshotKey(key) {
  const raw = key == null ? '' : String(key).trim();
  if (!raw) return `${POOL_SNAPSHOT_PREFIX}default`;
  return raw.startsWith('mds:') ? raw : `${POOL_SNAPSHOT_PREFIX}${raw}`;
}

/**
 * Save a multi-page listing pool snapshot into `sessionStorage` so collection
 * survives page reloads. Gracefully no-ops when `sessionStorage` is unavailable.
 *
 * @param {string} key
 * @param {Array<any>|Map<any, any>|object} entries
 * @returns {boolean}
 */
function savePoolSnapshot(key, entries) {
  const ss = getSessionStorage();
  if (!ss) return false;
  try {
    const payload = entries instanceof Map ? [...entries.entries()] : (entries ?? []);
    ss.setItem(getPoolSnapshotKey(key), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Load a previously saved multi-page listing pool snapshot from `sessionStorage`.
 * Returns `[]` when unavailable, missing, or malformed.
 *
 * @param {string} key
 * @returns {Array<any>|object}
 */
function loadPoolSnapshot(key) {
  const ss = getSessionStorage();
  if (!ss) return [];
  try {
    const raw = ss.getItem(getPoolSnapshotKey(key));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return parsed ?? [];
  } catch {
    return [];
  }
}

  },
  "core/text.js": function (__require, exports, module) {
Object.defineProperty(exports, "B_L", { enumerable: true, get: () => B_L });
Object.defineProperty(exports, "B_R", { enumerable: true, get: () => B_R });
Object.defineProperty(exports, "wb", { enumerable: true, get: () => wb });
Object.defineProperty(exports, "normalizeText", { enumerable: true, get: () => normalizeText });
Object.defineProperty(exports, "stripHashtagFooter", { enumerable: true, get: () => stripHashtagFooter });
Object.defineProperty(exports, "stripComparisonClauses", { enumerable: true, get: () => stripComparisonClauses });
Object.defineProperty(exports, "levenshtein1", { enumerable: true, get: () => levenshtein1 });
Object.defineProperty(exports, "isNegatedAt", { enumerable: true, get: () => isNegatedAt });
Object.defineProperty(exports, "isNegatedMatch", { enumerable: true, get: () => isNegatedMatch });
Object.defineProperty(exports, "hasUnnegatedPattern", { enumerable: true, get: () => hasUnnegatedPattern });
Object.defineProperty(exports, "decodeHtmlEntities", { enumerable: true, get: () => decodeHtmlEntities });
Object.defineProperty(exports, "extractMetaContent", { enumerable: true, get: () => extractMetaContent });
Object.defineProperty(exports, "safeJsonStringUnescape", { enumerable: true, get: () => safeJsonStringUnescape });
Object.defineProperty(exports, "formatEnum", { enumerable: true, get: () => formatEnum });
/**
 * Text normalization, boundary-safe regex helpers, negation detection,
 * and HTML/JSON unescaping utilities for marketplace listings.
 */

/** Left ASCII-alphanumeric word boundary (safe next to Thai, CJK, and `+`). */
const B_L = '(?<![a-z0-9])';

/** Right ASCII-alphanumeric word boundary (safe next to Thai, CJK, and `+`). */
const B_R = '(?![a-z0-9])';

/**
 * Wrap a regex pattern string (or RegExp) with ASCII-only boundaries.
 *
 * @param {string|RegExp} inner
 * @param {string} [flags='i']
 * @returns {RegExp}
 */
function wb(inner, flags = 'i') {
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
function normalizeText(raw) {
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
function stripHashtagFooter(text) {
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
function stripComparisonClauses(text) {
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
function levenshtein1(a, b) {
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
function isNegatedAt(text, index) {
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
function isNegatedMatch(text, match) {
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
function hasUnnegatedPattern(text, pattern) {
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
function decodeHtmlEntities(str) {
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
function extractMetaContent(html, keys) {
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
function safeJsonStringUnescape(str) {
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
function formatEnum(value, labels) {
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

  },
  "core/variations.js": function (__require, exports, module) {
Object.defineProperty(exports, "COMPETING_GPU_RE", { enumerable: true, get: () => COMPETING_GPU_RE });
Object.defineProperty(exports, "ACCESSORY_OPTION_RE", { enumerable: true, get: () => ACCESSORY_OPTION_RE });
Object.defineProperty(exports, "resolveMatchingVariations", { enumerable: true, get: () => resolveMatchingVariations });
/**
 * SKU / variation price resolution for multi-option marketplace listings
 * (e.g., Shopee/Lazada "bait card" listings where the hero image/title shows
 * a flagship model while the cheapest option is a lower-tier model or accessory).
 */

const { normalizeText, hasUnnegatedPattern } = __require("core/text.js");
const { compileUserPattern } = __require("core/rules.js");
const { matchCatalogItem } = __require("core/matcher.js");

const COMPETING_GPU_RE =
  /(?<![a-z0-9])(?:(?:(?:gt|gtx|rtx|rx)\s*)?(?:1060|1070|1080|1650|1660|2060|2070|2080|3050|3060|3070|3080|3090|4060|4070|4080|4090|5060|5070|5080|5090|6600|6650|6700|6750|6800|6900|7600|7700|7800|7900|9070)(?:\s*(?:ti|super|xt|xtx|gre))?|arc\s*[ab]\d{3})(?![a-z0-9])/i;

const GPU_MODEL_TOKEN_RE =
  /(?<![a-z0-9])(?:(gt|gtx|rtx|rx)\s*)?(1060|1070|1080|1650|1660|2060|2070|2080|3050|3060|3070|3080|3090|4060|4070|4080|4090|5060|5070|5080|5090|6600|6650|6700|6750|6800|6900|7600|7700|7800|7900|9070)(?:\s*(ti\s*super|ti|super|xtx|xt|gre))?(?![a-z0-9])/i;

const ACCESSORY_OPTION_RE =
  /(?:พัดลม|สายไฟ|กล่องเปล่า|เฉพาะกล่อง|ซิงค์|ขาตั้ง|เคส|ฟิล์ม|น็อต|cable|fan\s*only|bracket|riser|waterblock|box\s*only|dummy|cooler\s*only)/i;

function buildBareGpuRegex(text, itemId = null) {
  if (!text) return null;
  const m = GPU_MODEL_TOKEN_RE.exec(String(text));
  if (!m) return null;

  const prefix = m[1] ? m[1].toLowerCase() : null;
  const num = m[2];
  const rawSuffix = m[3] ? m[3].toLowerCase().replace(/\s+/g, ' ').trim() : '';

  const prefixPat = prefix ? `(?:${prefix}\\s*)?` : '(?:(?:gt|gtx|rtx|rx)\\s*)?';
  let suffixPat;
  if (!rawSuffix) {
    suffixPat = '(?![a-z0-9])(?!\\s*(?:ti|super|xt|xtx|gre)(?![a-z0-9]))';
  } else if (rawSuffix === 'ti') {
    suffixPat = '\\s*ti(?![a-z0-9])(?!\\s*super(?![a-z0-9]))';
  } else {
    suffixPat = `\\s*${rawSuffix.replace(/\s+/g, '\\s*')}(?![a-z0-9])`;
  }

  const vramGuard =
    itemId === 'rtx_3060_12gb' ? '(?!.*(?<![a-z0-9])8\\s*gb?(?![a-z0-9]))' : '';

  return new RegExp(`(?<![a-z0-9])${prefixPat}${num}${suffixPat}${vramGuard}`, 'i');
}

function findSearchCatalogItem(query, profile) {
  if (!query || !profile) return null;
  const direct = matchCatalogItem(query, profile);
  if (direct) return direct;

  const gpuMatch = GPU_MODEL_TOKEN_RE.exec(query);
  if (gpuMatch && !gpuMatch[1]) {
    const suffix = gpuMatch[3] ? ` ${gpuMatch[3]}` : '';
    for (const prefix of ['rtx', 'rx', 'gtx', 'gt']) {
      const candidate = matchCatalogItem(`${prefix} ${gpuMatch[2]}${suffix}`, profile);
      if (candidate) return candidate;
    }
  }
  return null;
}

function toNonGlobalRegex(raw) {
  if (!raw) return null;
  if (raw instanceof RegExp) {
    const flags = raw.flags.replace(/[gy]/g, '');
    return new RegExp(raw.source, flags.includes('i') ? flags : `${flags}i`);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return compileUserPattern(raw).regex;
  }
  return null;
}

function toRegexList(raw) {
  if (!raw) return [];
  const arr = Array.isArray(raw) ? raw : [raw];
  const out = [];
  for (const entry of arr) {
    const re = toNonGlobalRegex(entry);
    if (re) out.push(re);
  }
  return out;
}

function getItemPatterns(item) {
  if (!item || typeof item !== 'object') return [];
  const raw = item.patterns ?? item.re ?? item.regex ?? item.pattern;
  return toRegexList(raw);
}

function testAnyRegex(regexList, rawText, normText) {
  for (const re of regexList) {
    if (re.test(rawText) || (normText && re.test(normText))) {
      return true;
    }
  }
  return false;
}

function normalizeModels(models) {
  const rawEntries = [];
  for (const m of models) {
    if (!m || typeof m !== 'object') continue;
    const rawPrice =
      typeof m.price === 'number'
        ? m.price
        : Number(m.price ?? m.priceValue ?? m.priceAmount);
    if (!Number.isFinite(rawPrice) || rawPrice <= 0) continue;

    const rawStock = m.stock !== undefined ? m.stock : m.normal_stock;
    let stock = null;
    if (rawStock !== undefined && rawStock !== null && rawStock !== '') {
      const parsedStock = Number(rawStock);
      if (Number.isFinite(parsedStock)) stock = parsedStock;
    }

    const tierIndex = Array.isArray(m.tierIndex)
      ? [...m.tierIndex]
      : (Array.isArray(m.extinfo?.tier_index)
          ? [...m.extinfo.tier_index]
          : (m.tierIndex ?? null));
    const tierLabels = Array.isArray(m.tierLabels)
      ? [...m.tierLabels]
      : (m.tierLabels ?? null);

    rawEntries.push({
      modelId: m.modelId ?? m.modelid ?? m.id ?? null,
      name: String(m.name ?? m.title ?? '').trim(),
      rawPrice,
      stock,
      tierIndex,
      tierLabels,
    });
  }

  // Auto-normalize Shopee 100000x integer prices only if caller didn't already normalize.
  const usesShopeeMicroUnits = rawEntries.some((entry) => entry.rawPrice >= 1_000_000);

  return rawEntries
    .map((entry) => {
      const price = usesShopeeMicroUnits
        ? Math.round((entry.rawPrice / 100_000) * 100) / 100
        : entry.rawPrice;
      return {
        modelId: entry.modelId,
        name: entry.name,
        price,
        stock: entry.stock,
        tierIndex: entry.tierIndex,
        tierLabels: entry.tierLabels,
      };
    })
    .filter((opt) => Number.isFinite(opt.price) && opt.price > 0);
}

/**
 * Resolve matching SKU/variation options for a listing and return the cheapest
 * valid matching option price or a bait rejection result.
 *
 * @param {Array<object>|null|undefined} models
 * @param {object} [profile={}]
 * @param {object} [state={}]
 * @param {object|null} [cardItem=null]
 * @param {string} [baseTitle='']
 * @returns {object}
 */
function resolveMatchingVariations(
  models,
  profile = {},
  state = {},
  cardItem = null,
  baseTitle = ''
) {
  if (!Array.isArray(models) || models.length === 0) {
    return { status: 'no_variations' };
  }

  const options = normalizeModels(models);
  const inStockOptions = options.filter(
    (opt) => opt.stock === null || opt.stock === undefined || opt.stock > 0
  );
  const cheapestOverallPrice =
    inStockOptions.length > 0
      ? Math.min(...inStockOptions.map((opt) => opt.price))
      : null;

  const catalog = Array.isArray(profile?.catalog)
    ? profile.catalog
    : Array.isArray(profile?.items)
      ? profile.items
      : Array.isArray(profile?.models)
        ? profile.models
        : [];
  const catalogPatterns = catalog.flatMap(getItemPatterns);

  let hasDistinctModelOptions = false;
  if (models.length >= 2) {
    for (const m of models) {
      const optName = String(m?.name ?? m?.title ?? '').trim();
      if (!optName) continue;
      const normName = normalizeText(optName);
      if (
        COMPETING_GPU_RE.test(optName) ||
        COMPETING_GPU_RE.test(normName) ||
        ACCESSORY_OPTION_RE.test(optName) ||
        ACCESSORY_OPTION_RE.test(normName) ||
        catalogPatterns.some((pat) => hasUnnegatedPattern(normName, pat))
      ) {
        hasDistinctModelOptions = true;
        break;
      }
    }
  }

  const extraExc = toNonGlobalRegex(state?.extraExclude);
  const extraInc = toNonGlobalRegex(state?.extraInclude);
  const customRequire = toNonGlobalRegex(profile?.customRequireRe);
  const excludeCtxList = toRegexList(profile?.excludeContextRe);

  const cardPatterns = getItemPatterns(cardItem);
  const cardBareGpuRe =
    cardItem?.kind === 'gpu' ? buildBareGpuRegex(cardItem.name || cardItem.id, cardItem.id) : null;
  if (cardBareGpuRe) {
    cardPatterns.push(cardBareGpuRe);
  }

  const lastSearchQuery =
    typeof state?.lastSearchQuery === 'string' ? state.lastSearchQuery.trim() : '';
  let targetItem = null;
  let targetMatcher = null;

  if (!extraInc && lastSearchQuery && hasDistinctModelOptions) {
    targetItem = findSearchCatalogItem(lastSearchQuery, profile);
    const patterns = [];
    if (targetItem) {
      patterns.push(...getItemPatterns(targetItem.item ?? targetItem));
      if (targetItem.kind === 'gpu') {
        const bareGpuRe = buildBareGpuRegex(targetItem.name || lastSearchQuery, targetItem.id);
        if (bareGpuRe) patterns.push(bareGpuRe);
      }
    } else {
      const bareGpuRe = buildBareGpuRegex(lastSearchQuery);
      if (bareGpuRe) {
        patterns.push(bareGpuRe);
      } else {
        const compiledQuery = compileUserPattern(lastSearchQuery);
        if (compiledQuery.regex) patterns.push(compiledQuery.regex);
      }
    }
    if (patterns.length > 0) {
      targetMatcher = patterns;
    }
  }

  const matchedOptions = [];
  const outOfStockMatches = [];

  for (const opt of options) {
    const optName = opt.name;
    const normOptName = normalizeText(optName);

    // Reject accessory/exclusion options before matching.
    if (
      ACCESSORY_OPTION_RE.test(optName) ||
      ACCESSORY_OPTION_RE.test(normOptName) ||
      (extraExc && (extraExc.test(optName) || extraExc.test(normOptName))) ||
      (excludeCtxList.length > 0 && testAnyRegex(excludeCtxList, optName, normOptName))
    ) {
      continue;
    }

    // When distinct model options exist, test option name ONLY so a flagship
    // baseTitle (e.g. "RTX 4060") cannot let "GTX 1060 3GB" pass.
    const rawTestText = hasDistinctModelOptions
      ? optName
      : `${optName} ${baseTitle || ''}`.trim();
    const normTestText = normalizeText(rawTestText);
    if (!normTestText) continue;

    let matchesTarget = true;
    if (hasDistinctModelOptions && targetMatcher) {
      matchesTarget = targetMatcher.some((pat) => hasUnnegatedPattern(normTestText, pat));
    } else if (cardPatterns.length > 0) {
      matchesTarget = cardPatterns.some((pat) => hasUnnegatedPattern(normTestText, pat));
    } else if (catalogPatterns.length > 0) {
      matchesTarget = catalogPatterns.some((pat) => hasUnnegatedPattern(normTestText, pat));
    }
    if (!matchesTarget) continue;

    if (extraInc && !hasUnnegatedPattern(normTestText, extraInc)) {
      continue;
    }
    if (customRequire && !hasUnnegatedPattern(normTestText, customRequire)) {
      continue;
    }

    if (opt.stock === 0) {
      outOfStockMatches.push(opt);
      continue;
    }

    matchedOptions.push(opt);
  }

  if (matchedOptions.length > 0) {
    matchedOptions.sort((a, b) => a.price - b.price);
    const bestOption = matchedOptions[0];
    return {
      status: 'matched',
      bestOption,
      matchedOptions,
      outOfStockMatches,
      realPrice: bestOption.price,
      matchedVariantName: bestOption.name,
      cheapestOverallPrice,
      isBaitCard:
        cheapestOverallPrice !== null && cheapestOverallPrice < bestOption.price * 0.85,
      ...(targetItem ? { targetItem } : {}),
    };
  }

  if (models.length >= 2 && hasDistinctModelOptions) {
    return {
      status: 'bait_no_match',
      outOfStockMatches,
      availableSummary: models
        .slice(0, 6)
        .map((m) => m?.name)
        .filter(Boolean)
        .join(', '),
      cheapestOverallPrice,
    };
  }

  return { status: 'no_variations' };
}

  },
  "main.js": function (__require, exports, module) {
Object.defineProperty(exports, "initMarketplaceDealSniper", { enumerable: true, get: () => initMarketplaceDealSniper });
const { detectAdapter } = __require("adapters/index.js");
const { getProfile, PROFILES } = __require("profiles/index.js");
const { loadState, saveState, loadEnrichCache, saveEnrichCache, hydrateFromExtensionStorage, watchEnrichCache, loadPoolSnapshot, savePoolSnapshot } = __require("core/storage.js");
const { evaluateCandidate, estimatePrelimPriority, classifyCandidate, sortEvaluated, dedupeEvaluated } = __require("core/scorer.js");
const scorerModule = __require("core/scorer.js");
const { matchCatalogItem } = __require("core/matcher.js");
const { resolveEffectivePrice } = __require("core/pricing.js");
const { compileUserPattern, computeTrimmedMedian } = __require("core/rules.js");
const { formatEnum } = __require("core/text.js");
const { createPanel } = __require("ui/panel.js");
const { createModal } = __require("ui/modal.js");

const BADGE_CLASS = 'mds-card-badge';
const BANNER_ID = 'mds-pdp-banner';

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function jitterMs(min = 420, max = 680) {
    return min + Math.floor(Math.random() * (max - min + 1));
}

function buildEffectiveProfile(state) {
    const base = getProfile(state.profileId, state);
    if (!base || state.profileId === 'custom') return base;

    const excRaw = String(state.extraExclude || '').trim();
    if (!excRaw) return base;

    const copy = {
        ...base,
        rejectionRules: Array.isArray(base.rejectionRules) ? [...base.rejectionRules] : [],
        models: Array.isArray(base.models) ? [...base.models] : undefined,
        catalog: Array.isArray(base.catalog) ? [...base.catalog] : undefined,
    };

    const compiledExc = compileUserPattern(excRaw);
    if (compiledExc && compiledExc.regex) {
        copy.rejectionRules.push({ reason: 'extra-exclude', re: compiledExc.regex });
    }

    return copy;
}

function buildCandidate(snap, enrichCache) {
    const cached = snap && snap.id ? enrichCache[snap.id] : null;
    const isEnriched = Boolean(cached && cached.status === 'ok');
    return {
        ...snap,
        title: (cached?.title && cached.title.length >= (snap.title || '').length)
            ? cached.title
            : (snap.title || cached?.title || ''),
        price: cached?.price || snap.price,
        priceValue: cached?.priceAmount ?? snap.priceValue ?? null,
        priceMax: cached?.priceMax ?? snap.priceMax ?? null,
        isBaitRange: Boolean(cached?.isBaitRange || snap.isBaitRange),
        location: cached?.location || snap.location || '',
        description: cached?.description || snap.description || '',
        specs: cached?.specs || snap.specs || [],
        isSold: Boolean(snap.cardSold || cached?.isSold || cached?.isPending),
        creationTime: cached?.creationTime ?? snap.creationTime ?? null,
        sellerName: cached?.sellerName ?? snap.sellerName ?? '',
        sellerJoinTime: cached?.sellerJoinTime ?? snap.sellerJoinTime ?? null,
        isMall: Boolean(snap.isOfficialMall || cached?.isOfficialMall || snap.isMall),
        isPreferred: Boolean(snap.isPreferredSeller || cached?.isPreferredSeller || snap.isPreferred),
        isOverseas: Boolean(snap.isOverseas || cached?.isOverseas),
        rating: cached?.rating ?? snap.rating ?? null,
        ratingCount: cached?.ratingCount ?? snap.ratingCount ?? null,
        soldCount: cached?.soldCount ?? snap.soldCount ?? null,
        models: Array.isArray(cached?.models) && cached.models.length > 0 ? cached.models : (snap.models ?? null),
        tierVariations: Array.isArray(cached?.tierVariations) && cached.tierVariations.length > 0
            ? cached.tierVariations
            : (snap.tierVariations ?? null),
        needsOptionCheck: Boolean(cached?.needsOptionCheck ?? snap.needsOptionCheck),
        enriched: isEnriched,
    };
}

function evaluatePoolFallback(snaps, enrichCache, profile, state, adapter) {
    const cap = { supportsBackgroundFetch: Boolean(adapter?.supportsBackgroundFetch) };
    const minBudget = Number(state.minPrice) || 0;
    const maxBudget = Number(state.maxPrice) || 0;

    let evaluated = snaps.map((snap) => {
        const candidate = buildCandidate(snap, enrichCache);
        const ev = evaluateCandidate(candidate, profile, state, { adapterCapabilities: cap });
        if (!ev.rejected) {
            if (minBudget > 0 && ev.price < minBudget) {
                return { ...ev, rejected: true, rejectReason: 'below-min-budget', tier: 'REJECT', score: -Infinity };
            }
            if (maxBudget > 0 && ev.price > maxBudget) {
                return { ...ev, rejected: true, rejectReason: 'above-max-budget', tier: 'REJECT', score: -Infinity };
            }
            if (state.safeOnly && !(ev.isLocal || ev.isMall || ev.isPreferred)) {
                return { ...ev, rejected: true, rejectReason: 'safe-only-filtered', tier: 'REJECT', score: -Infinity };
            }
        }
        return ev;
    });

    // Dynamic auto-median fair price when custom profile has targetFairPrice === 0
    if (profile?.isDynamicPricing) {
        const needMedian = evaluated.filter((e) => !e.rejected && (!e.marketPrice || e.marketPrice <= 0));
        if (needMedian.length > 0) {
            const prices = evaluated.filter((e) => !e.rejected && e.price > 0).map((e) => e.price);
            const median = computeTrimmedMedian(prices);
            if (median && median > 0) {
                evaluated = evaluated.map((ev) => {
                    if (ev.rejected || (ev.marketPrice && ev.marketPrice > 0)) return ev;
                    const cls = classifyCandidate(ev.candidate, ev.match, ev.priceInfo, {
                        marketPrice: median,
                        scamDampened: ev.scamDampened,
                    });
                    const bonusDisc = cls.discountPct != null ? Math.round(cls.discountPct * 100) : 0;
                    return {
                        ...ev,
                        marketPrice: median,
                        discountPct: cls.discountPct,
                        savings: cls.savings,
                        tier: cls.tier,
                        score: ev.score + bonusDisc,
                    };
                });
            }
        }
    }

    const deduped = state.hideDupes ? dedupeEvaluated(evaluated) : evaluated;
    const sorted = sortEvaluated(deduped);
    return {
        matches: sorted.filter((e) => !e.rejected),
        killed: sorted.filter((e) => e.rejected),
        all: sorted,
    };
}

function getTierBadgeStyle(tier) {
    switch (String(tier || '').toUpperCase()) {
        case 'STEAL':
            return { background: '#166534', color: '#dcfce7' };
        case 'HOT':
            return { background: '#9a3412', color: '#ffedd5' };
        case 'GOOD':
            return { background: '#075985', color: '#e0f2fe' };
        case 'CAUTION':
            return { background: '#854d0e', color: '#fef9c3' };
        default:
            return { background: '#334155', color: '#e2e8f0' };
    }
}

function updateLiveDomCards(adapter, matches, killed, state) {
    if (!adapter || typeof adapter.getLiveTileMap !== 'function') return;
    const tileMap = adapter.getLiveTileMap(document);
    if (!tileMap || tileMap.size === 0) return;

    const matchById = new Map();
    for (const m of matches) {
        if (m?.id != null) matchById.set(String(m.id), m);
    }
    const killedById = new Map();
    for (const k of killed) {
        if (k?.id != null) killedById.set(String(k.id), k);
    }

    for (const [rawId, tile] of tileMap.entries()) {
        if (!tile) continue;
        const id = String(rawId);
        const existingBadge = tile.querySelector(`.${BADGE_CLASS}`);
        const match = matchById.get(id);

        if (match) {
            tile.style.display = '';
            tile.style.opacity = '';
            const badge = existingBadge || document.createElement('div');
            badge.className = BADGE_CLASS;
            const disc = match.discountPct != null
                ? ` (${match.discountPct >= 0 ? '-' : '+'}${Math.abs(Math.round(match.discountPct * 100))}%)`
                : '';

            if (match.matchedVariantName) {
                const variant = match.matchedVariantName;
                const modelName = match.model?.name || match.match?.name || '';
                const priceStr = match.price != null
                    ? `฿${Math.round(match.price).toLocaleString('en-US')}`
                    : 'N/A';
                const baitPart = (match.isBaitCard && match.cheapestOverallPrice != null)
                    ? ` (card ฿${Math.round(match.cheapestOverallPrice).toLocaleString('en-US')})`
                    : '';
                const optLabel = (!modelName || variant.toLowerCase().includes(modelName.toLowerCase()))
                    ? variant
                    : `${modelName} · ${variant}`;
                badge.textContent = `★${Math.round(match.score || 0)} • Real ${optLabel}: ${priceStr}${baitPart}`;
            } else if (match.needsOptionCheck) {
                badge.textContent = `★${Math.round(match.score || 0)} ${match.tier} • 🔍 Check Options`;
            } else {
                badge.textContent = `★${Math.round(match.score || 0)} ${match.tier}${disc}`;
            }

            Object.assign(badge.style, getTierBadgeStyle(match.tier));
            if (!existingBadge) tile.appendChild(badge);
        } else {
            if (existingBadge) existingBadge.remove();
            const isKilled = killedById.has(id);
            if (state.hidePageNonMatches && (isKilled || matches.length > 0)) {
                tile.style.display = 'none';
            } else {
                tile.style.display = '';
                tile.style.opacity = isKilled ? '0.45' : '';
            }
        }
    }
}

function getSearchKeywordFromUrl(loc = typeof window !== 'undefined' ? window.location : null) {
    if (!loc) return '';
    try {
        const params = new URLSearchParams(loc.search || '');
        const kw = params.get('keyword') || params.get('q') || params.get('query') || '';
        return String(kw).trim();
    } catch {
        return '';
    }
}

function initMarketplaceDealSniper() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;

    const adapter = detectAdapter(window.location.hostname);
    if (!adapter) return null;

    if (window.__mdsSniperBootstrapped) return window.__mdsSniperBootstrapped;

    const state = loadState();
    if (!state.hidePageNonMatchesExplicit && typeof adapter.defaultHideNonMatches === 'boolean') {
        state.hidePageNonMatches = adapter.defaultHideNonMatches;
    }
    let enrichCache = loadEnrichCache();
    const collectedPool = new Map();
    let hasRunStep3 = false;
    let lastMatches = [];
    let lastKilled = [];
    let stopSignal = false;
    let isCollectingPages = false;
    let lastHref = window.location.href;
    let liveUpdateTimer = null;
    let pendingBannerPdp = null;
    let autoCloseScheduled = false;
    let domReadyInitialized = false;

    function isFeedPage(pathname = window.location.pathname) {
        return typeof adapter.isFeedPage !== 'function' || adapter.isFeedPage(pathname);
    }

    function getPoolKey(loc = window.location) {
        const params = new URLSearchParams(loc?.search || '');
        params.delete('page');
        params.sort();
        return `${adapter.id}:${loc?.pathname || '/'}:${params.toString()}`;
    }

    let activePoolKey = getPoolKey();

    function syncSearchQueryFromUrl() {
        if (!isFeedPage()) return;
        const kw = getSearchKeywordFromUrl();
        if (kw && kw !== state.lastSearchQuery) {
            collectedPool.clear();
            savePoolSnapshot(activePoolKey, []);
            lastMatches = [];
            lastKilled = [];
            hasRunStep3 = false;
            state.lastSearchQuery = kw;
            Object.assign(state, saveState(state));
        }
    }

    syncSearchQueryFromUrl();

    function restorePoolFromSnapshot(poolKey) {
        if (!isFeedPage()) return;
        const entries = loadPoolSnapshot(poolKey);
        if (!Array.isArray(entries)) return;
        for (const entry of entries) {
            if (Array.isArray(entry) && entry.length >= 2) {
                const [id, snap] = entry;
                if (id && snap && typeof snap === 'object' && !collectedPool.has(id)) {
                    collectedPool.set(id, snap);
                }
            } else if (entry && typeof entry === 'object' && entry.id && !collectedPool.has(entry.id)) {
                collectedPool.set(entry.id, entry);
            }
        }
    }

    function persistPoolSnapshot() {
        if (!isFeedPage()) return;
        savePoolSnapshot(activePoolKey, Array.from(collectedPool.entries()));
    }

    function mergeSearchItemsIntoPool(items) {
        if (!Array.isArray(items) || items.length === 0) return 0;
        let changed = 0;
        for (const item of items) {
            if (!item || !item.id) continue;
            const existing = collectedPool.get(item.id);
            const priceStr = item.price || (item.priceMin != null
                ? (item.priceMax != null && item.priceMax > item.priceMin
                    ? `฿${item.priceMin} - ฿${item.priceMax}`
                    : `฿${item.priceMin}`)
                : (item.priceValue != null ? `฿${item.priceValue}` : 'N/A'));
            const hasRange = item.priceMin != null && item.priceMax != null && item.priceMin < item.priceMax;
            const needsOptionCheck = Boolean(item.needsOptionCheck || hasRange || item.hasVariations);
            if (!existing) {
                collectedPool.set(item.id, {
                    ...item,
                    price: priceStr,
                    needsOptionCheck,
                    orderSeen: collectedPool.size,
                });
                changed++;
            } else {
                collectedPool.set(item.id, {
                    ...existing,
                    ...item,
                    price: item.priceValue != null ? priceStr : (existing.price || priceStr),
                    needsOptionCheck: Boolean(existing.needsOptionCheck || needsOptionCheck),
                    orderSeen: existing.orderSeen,
                });
                changed++;
            }
        }
        return changed;
    }

    function getCounts() {
        let verified = 0;
        for (const id of collectedPool.keys()) {
            if (enrichCache[id]?.status === 'ok') verified++;
        }
        return {
            pool: collectedPool.size,
            verified,
            matches: lastMatches.length,
        };
    }

    function refreshPanelCounts(note = '') {
        if (!domReadyInitialized) return;
        panel.updateStats({ ...getCounts(), note });
    }

    function evaluateCurrentPool() {
        const profile = buildEffectiveProfile(state);
        const snaps = Array.from(collectedPool.values());
        const result = typeof scorerModule.evaluatePool === 'function'
            ? scorerModule.evaluatePool(snaps, enrichCache, profile, state, adapter)
            : evaluatePoolFallback(snaps, enrichCache, profile, state, adapter);

        const matches = Array.isArray(result?.ranked)
            ? result.ranked
            : (Array.isArray(result?.matches)
                ? result.matches
                : (Array.isArray(result) ? result.filter((e) => !e.rejected) : []));
        const killed = Array.isArray(result?.rejectedLog)
            ? result.rejectedLog
            : (Array.isArray(result?.killed)
                ? result.killed
                : (Array.isArray(result) ? result.filter((e) => e.rejected) : []));

        return { profile, matches, killed };
    }

    function scheduleLiveUpdate(note = '') {
        if (liveUpdateTimer) clearTimeout(liveUpdateTimer);
        liveUpdateTimer = setTimeout(() => {
            liveUpdateTimer = null;
            if (!document.body || !isFeedPage()) return;
            adapter.harvestVisibleCards(collectedPool, document);
            const { profile, matches, killed } = evaluateCurrentPool();
            lastMatches = matches;
            lastKilled = killed;
            updateLiveDomCards(adapter, matches, killed, state);
            refreshPanelCounts(note);
            if (modal.isOpen()) {
                const counts = getCounts();
                modal.update({
                    matches,
                    killed,
                    poolSize: counts.pool,
                    verifiedCount: counts.verified,
                    profile,
                    adapter,
                });
            }
        }, 250);
    }

    function renderPdpBanner(pdp, ev, selRes = null) {
        if (!document.body) {
            pendingBannerPdp = pdp;
            return;
        }
        pendingBannerPdp = null;

        const existing = document.getElementById(BANNER_ID);
        if (existing) existing.remove();

        const banner = document.createElement('div');
        banner.id = BANNER_ID;

        let bg = '#14532d';
        let fg = '#dcfce7';
        let border = '#4ade80';
        let message = '';

        const isAutoSelected = Boolean(
            selRes &&
            ((Array.isArray(selRes.clicked) && selRes.clicked.length > 0) ||
             (Array.isArray(selRes.alreadySelected) && selRes.alreadySelected.length > 0)) &&
            (!Array.isArray(selRes.failed) || selRes.failed.length === 0)
        );

        if (ev.rejectReason === 'bait-options-no-match') {
            bg = '#7f1d1d';
            fg = '#fee2e2';
            border = '#f87171';
            message = ev.availableSummary
                ? `❌ BAIT LISTING: No in-stock matching option found (available: ${ev.availableSummary})`
                : '❌ BAIT LISTING: No in-stock matching option found';
        } else if (!ev.rejected) {
            const modelName = ev.model?.name || ev.match?.name || ev.title || 'Match';
            const realPrice = ev.price != null ? Math.round(ev.price).toLocaleString('en-US') : null;
            const priceStr = realPrice != null ? `฿${realPrice}` : 'N/A';
            const variantName = ev.matchedVariantName || '';
            const bait = (ev.isBaitCard && ev.cheapestOverallPrice != null)
                ? Math.round(ev.cheapestOverallPrice).toLocaleString('en-US')
                : null;

            if (isAutoSelected) {
                const label = variantName || modelName;
                const baitPart = bait != null ? ` (card showed bait ฿${bait})` : '';
                message = `✅ Auto-selected: "${label}" → Real Price: ${priceStr}${baitPart}`;
            } else {
                const variantPart = variantName ? ` (${variantName})` : '';
                const baitPart = bait != null
                    ? ` ⚠️ Card showed bait ฿${bait}`
                    : (ev.isBaitCard ? ' ⚠️ Card showed bait' : '');
                message = `✅ Real ${modelName}: ${priceStr}${variantPart}${baitPart}`;
            }
            if (ev.isBaitCard) {
                border = '#facc15';
            }
        } else {
            bg = '#78350f';
            fg = '#fef3c7';
            border = '#fbbf24';
            const avail = ev.availableSummary ? ` (available: ${ev.availableSummary})` : '';
            message = `⚠️ Filtered: ${formatEnum(ev.rejectReason || 'rejected')}${avail}`;
        }

        Object.assign(banner.style, {
            position: 'fixed',
            top: '8px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: '2147483644',
            maxWidth: 'calc(100vw - 32px)',
            padding: '8px 14px',
            borderRadius: '999px',
            background: bg,
            color: fg,
            border: `1px solid ${border}`,
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            fontSize: '12.5px',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            boxShadow: '0 10px 28px rgba(2, 6, 23, 0.55)',
        });

        const textSpan = document.createElement('span');
        textSpan.textContent = message;
        banner.appendChild(textSpan);

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.textContent = '✕';
        Object.assign(closeBtn.style, {
            background: 'transparent',
            border: 'none',
            color: fg,
            fontWeight: '700',
            cursor: 'pointer',
            fontSize: '13px',
            padding: '0 2px',
        });
        closeBtn.addEventListener('click', () => banner.remove());
        banner.appendChild(closeBtn);

        if (typeof document.body.prepend === 'function') {
            document.body.prepend(banner);
        } else {
            document.body.appendChild(banner);
        }
    }

    function processPdpRecord(pdp) {
        if (!pdp || !pdp.id) return null;
        const models = Array.isArray(pdp.models) ? pdp.models : [];
        const tierVariations = Array.isArray(pdp.tierVariations) ? pdp.tierVariations : [];
        const hasContent = Boolean(
            pdp.title || pdp.description || pdp.priceAmount != null || models.length > 0
        );
        const record = {
            ...pdp,
            status: pdp.status || (hasContent ? 'ok' : 'empty'),
            models,
            tierVariations,
            description: pdp.description || '',
            priceAmount: pdp.priceAmount ?? null,
            priceMax: pdp.priceMax ?? pdp.priceAmount ?? null,
            isSold: Boolean(pdp.isSold),
            needsOptionCheck: false,
            cachedAt: Date.now(),
        };

        enrichCache[pdp.id] = record;
        enrichCache = saveEnrichCache(enrichCache);

        const existingSnap = collectedPool.get(pdp.id) || {};
        collectedPool.set(pdp.id, {
            ...existingSnap,
            id: pdp.id,
            url: pdp.url || window.location.href,
            title: pdp.title || existingSnap.title || `Listing ${pdp.id}`,
            price: pdp.price || existingSnap.price || (pdp.priceAmount != null ? `฿${pdp.priceAmount}` : 'N/A'),
            priceValue: pdp.priceAmount ?? existingSnap.priceValue ?? null,
            priceMax: pdp.priceMax ?? existingSnap.priceMax ?? null,
            location: pdp.location || existingSnap.location || '',
            description: pdp.description || existingSnap.description || '',
            models,
            tierVariations,
            needsOptionCheck: false,
            orderSeen: existingSnap.orderSeen ?? collectedPool.size,
        });

        const profile = buildEffectiveProfile(state);
        const cap = {
            supportsBackgroundFetch: Boolean(adapter.supportsBackgroundFetch),
            supportsOptionVerification: Boolean(adapter.supportsOptionVerification),
        };
        const evalState = {
            ...state,
            lastSearchQuery: typeof state.lastSearchQuery === 'string' ? state.lastSearchQuery : '',
            adapterCapabilities: cap,
        };
        const ev = evaluateCandidate(collectedPool.get(pdp.id), record, profile, evalState, cap);

        if (!isFeedPage()) {
            renderPdpBanner(record, ev);

            if (
                document.body &&
                !ev.rejected &&
                ev.matchedOption &&
                state.autoSelectVariation !== false &&
                typeof adapter.autoSelectVariationOnPdp === 'function'
            ) {
                Promise.resolve(
                    adapter.autoSelectVariationOnPdp(ev.matchedOption, record.tierVariations, document)
                )
                    .then((selRes) => {
                        if (
                            selRes &&
                            ((Array.isArray(selRes.clicked) && selRes.clicked.length > 0) ||
                             (Array.isArray(selRes.alreadySelected) && selRes.alreadySelected.length > 0)) &&
                            (!Array.isArray(selRes.failed) || selRes.failed.length === 0)
                        ) {
                            renderPdpBanner(record, ev, selRes);
                        }
                    })
                    .catch(() => {});
            }

            if (
                state.autoCloseVerifiedTabs &&
                typeof window.opener !== 'undefined' &&
                window.opener &&
                !autoCloseScheduled &&
                record.status === 'ok'
            ) {
                autoCloseScheduled = true;
                setTimeout(() => {
                    try { window.close(); } catch {}
                }, 1200);
            }
        }

        refreshPanelCounts('Verified PDP');
        return record;
    }

    function onSearchItems(items) {
        const changed = mergeSearchItemsIntoPool(items);
        if (changed > 0) {
            persistPoolSnapshot();
            scheduleLiveUpdate();
        }
    }

    function onPdpData(pdp) {
        processPdpRecord(pdp);
    }

    // Install passive network hook IMMEDIATELY at document-start before DOMContentLoaded
    if (typeof adapter.installNetworkHook === 'function') {
        adapter.installNetworkHook(onSearchItems, onPdpData);
    }

    function openListingTab(url) {
        if (!url) return false;
        if (typeof GM_openInTab === 'function') {
            GM_openInTab(url, { active: false, insert: true });
            return true;
        }
        window.open(url, '_blank', 'noopener');
        return true;
    }

    async function runStep1Collect() {
        if (!adapter.isActivePage(window.location.pathname)) return;
        stopSignal = false;
        panel.setBusy(true);
        const target = adapter.getScrollTarget(document, window);

        try {
            adapter.harvestVisibleCards(collectedPool, document);
            if (!isFeedPage()) {
                if (typeof adapter.parseCurrentPdp === 'function') {
                    processPdpRecord(adapter.parseCurrentPdp(document));
                }
                refreshPanelCounts('Harvested active PDP');
                return;
            }

            if (adapter.paginationMode === 'paged') {
                isCollectingPages = true;
                const maxPages = Math.max(1, Math.min(25, Number(state.maxPages) || 5));

                for (let pageIdx = 0; pageIdx < maxPages; pageIdx++) {
                    if (stopSignal) break;

                    // Scroll smoothly down current page to trigger lazy-rendered cards
                    for (let s = 0; s < 4; s++) {
                        if (stopSignal) break;
                        const stepPx = Math.round((window.innerHeight || 800) * 0.85);
                        if (target === window) {
                            window.scrollBy(0, stepPx);
                        } else if (target && typeof target.scrollTop === 'number') {
                            target.scrollTop += stepPx;
                        }
                        adapter.harvestVisibleCards(collectedPool, document);
                        await sleep(350);
                    }

                    adapter.harvestVisibleCards(collectedPool, document);
                    persistPoolSnapshot();

                    if (state.hidePageNonMatches) {
                        const { matches, killed } = evaluateCurrentPool();
                        lastMatches = matches;
                        lastKilled = killed;
                        updateLiveDomCards(adapter, matches, killed, state);
                    }

                    refreshPanelCounts(`Collected page ${pageIdx + 1}/${maxPages}`);
                    if (pageIdx + 1 >= maxPages || stopSignal) break;

                    const prevPage = typeof adapter.getCurrentPageNumber === 'function'
                        ? adapter.getCurrentPageNumber(document, window)
                        : (pageIdx + 1);
                    const prevHref = window.location.href;

                    const moved = typeof adapter.goToNextPage === 'function'
                        ? adapter.goToNextPage(document)
                        : false;
                    if (!moved) break;

                    const waitMs = 1600 + Math.random() * 1000;
                    const startWait = Date.now();
                    let pageChanged = false;
                    while (!stopSignal && (Date.now() - startWait) < waitMs + 2000) {
                        await sleep(250);
                        const curPage = typeof adapter.getCurrentPageNumber === 'function'
                            ? adapter.getCurrentPageNumber(document, window)
                            : prevPage;
                        if (curPage !== prevPage || window.location.href !== prevHref) {
                            pageChanged = true;
                        }
                        if (pageChanged && (Date.now() - startWait) >= waitMs) {
                            break;
                        }
                    }
                    if (!pageChanged && !stopSignal) break;
                }

                adapter.harvestVisibleCards(collectedPool, document);
                persistPoolSnapshot();
                refreshPanelCounts('Paged collect complete');
                return;
            }

            const totalSec = Math.max(1, Number(state.scrollSec) || 25);
            const steps = Math.max(1, Math.ceil((totalSec * 1000) / 800));
            for (let i = 0; i < steps; i++) {
                if (stopSignal) break;
                const stepPx = Math.round((window.innerHeight || 800) * 0.85);
                if (target === window) {
                    window.scrollBy(0, stepPx);
                } else if (target && typeof target.scrollTop === 'number') {
                    target.scrollTop += stepPx;
                }
                adapter.harvestVisibleCards(collectedPool, document);
                refreshPanelCounts(`Scrolling ${i + 1}/${steps}`);
                await sleep(800);
            }
            adapter.harvestVisibleCards(collectedPool, document);
            persistPoolSnapshot();
            refreshPanelCounts('Collect complete');
        } finally {
            isCollectingPages = false;
            panel.setBusy(false);
        }
    }

    function buildFetchQueue(profile) {
        const direct = [];
        const mystery = [];
        const dismissedSet = new Set(Array.isArray(state.dismissedIds) ? state.dismissedIds : []);
        const PRIORITY_DIRECT = scorerModule.PRIORITY_DIRECT ?? 2;
        const PRIORITY_MYSTERY = scorerModule.PRIORITY_MYSTERY ?? 1;

        for (const snap of collectedPool.values()) {
            if (!snap || !snap.id || snap.cardSold || dismissedSet.has(snap.id)) continue;
            if (enrichCache[snap.id]?.status === 'ok') continue;

            const prelim = estimatePrelimPriority(snap, profile, state);
            if (prelim <= -100) continue;

            const text = [snap.title, snap.description].filter(Boolean).join('\n');
            const match = matchCatalogItem(text, profile);
            const priceInfo = resolveEffectivePrice(snap, {
                minPlausible: match?.minClean ?? profile?.minPlausiblePrice ?? 500,
            });

            if (match && priceInfo.price != null) {
                const fair = match.fairPrice ?? match.fair256 ?? match.marketPrice ?? 0;
                const prelimDisc = fair > 0 ? (fair - priceInfo.price) / fair : 0;
                direct.push({ snap, bucket: PRIORITY_DIRECT, prelimDisc, prelim });
            } else {
                mystery.push({ snap, bucket: PRIORITY_MYSTERY, prelimDisc: -1, prelim });
            }
        }

        direct.sort((a, b) => (b.prelimDisc - a.prelimDisc) || (b.prelim - a.prelim));
        mystery.sort((a, b) => b.prelim - a.prelim);
        const maxReads = Math.max(1, Number(state.maxDescReads) || 120);
        return [...direct, ...mystery].slice(0, maxReads).map((x) => x.snap);
    }

    function pickOptionVerifyTargets(limit = 3) {
        const { matches, killed } = evaluateCurrentPool();
        const isUnverified = (entry) => {
            if (!entry?.id || !entry?.url) return false;
            return enrichCache[entry.id]?.status !== 'ok';
        };

        const picked = [];
        const seenIds = new Set();
        const pushUnique = (entry) => {
            if (picked.length >= limit || !entry?.id || seenIds.has(entry.id)) return;
            seenIds.add(entry.id);
            picked.push(entry);
        };

        for (const m of matches) {
            if (isUnverified(m) && (m.needsOptionCheck || m.isBaitCard || m.candidate?.needsOptionCheck)) {
                pushUnique(m);
            }
        }
        for (const m of matches) {
            if (isUnverified(m)) pushUnique(m);
        }
        for (const k of killed) {
            if (
                isUnverified(k) &&
                k.match &&
                (k.rejectReason === 'below-min-price' || k.rejectReason === 'sku-bait-range') &&
                (k.candidate?.needsOptionCheck || k.candidate?.isBaitRange)
            ) {
                pushUnique(k);
            }
        }
        return picked;
    }

    async function runStep2Verify() {
        stopSignal = false;
        panel.setBusy(true);
        const profile = buildEffectiveProfile(state);

        try {
            if (!adapter.supportsBackgroundFetch) {
                adapter.harvestVisibleCards(collectedPool, document);
                if (typeof adapter.parseCurrentPdp === 'function' && !isFeedPage()) {
                    const rec = processPdpRecord(adapter.parseCurrentPdp(document));
                    if (rec) {
                        refreshPanelCounts('Parsed active PDP');
                        return;
                    }
                }
                if (adapter.supportsOptionVerification) {
                    const targets = pickOptionVerifyTargets(3);
                    if (targets.length === 0) {
                        refreshPanelCounts('All matching candidates already verified');
                        return;
                    }
                    let opened = 0;
                    for (const entry of targets) {
                        if (stopSignal) break;
                        if (openListingTab(entry.url)) opened++;
                        await sleep(300);
                    }
                    refreshPanelCounts(`Opened ${opened} tab(s) — watching live SKU updates...`);
                    return;
                }
                refreshPanelCounts('Passive harvest complete');
                return;
            }

            const queue = buildFetchQueue(profile);
            if (queue.length === 0) {
                refreshPanelCounts('All candidates already cached');
                return;
            }

            let cursor = 0;
            let done = 0;
            let rateLimited = false;

            const worker = async () => {
                while (!stopSignal && !rateLimited) {
                    const idx = cursor++;
                    if (idx >= queue.length) break;
                    const snap = queue[idx];
                    await sleep(jitterMs(420, 680));
                    if (stopSignal || rateLimited) break;

                    const res = await adapter.fetchListing(snap);
                    if (res && (res.rateLimited || res.error === 'RATE_LIMIT')) {
                        rateLimited = true;
                        break;
                    }
                    if (res && (res.status === 'ok' || res.status === 'empty')) {
                        enrichCache[snap.id] = { ...res, cachedAt: Date.now() };
                    }
                    done++;
                    if (done % 5 === 0) saveEnrichCache(enrichCache);
                    refreshPanelCounts(`Verified ${done}/${queue.length}`);
                }
            };

            await Promise.all([worker(), worker()]);
            saveEnrichCache(enrichCache);
            refreshPanelCounts(rateLimited ? 'Stopped on rate limit (429)' : `Verified ${done}/${queue.length}`);
        } finally {
            panel.setBusy(false);
        }
    }

    function runStep3Evaluate(openDashboard = true) {
        adapter.harvestVisibleCards(collectedPool, document);
        persistPoolSnapshot();
        const { profile, matches, killed } = evaluateCurrentPool();

        lastMatches = matches;
        lastKilled = killed;
        hasRunStep3 = true;

        updateLiveDomCards(adapter, matches, killed, state);
        refreshPanelCounts('Ranked');

        const counts = getCounts();
        const modalPayload = {
            matches,
            killed,
            poolSize: counts.pool,
            verifiedCount: counts.verified,
            profile,
            adapter,
        };
        if (openDashboard) {
            modal.open(modalPayload);
        } else if (modal.isOpen()) {
            modal.update(modalPayload);
        }
    }

    async function runAutoAll() {
        await runStep1Collect();
        if (!stopSignal) {
            await runStep2Verify();
        }
        if (!stopSignal) {
            runStep3Evaluate(true);
        }
    }

    const panel = createPanel({
        state,
        adapter,
        saveState: (s) => {
            const saved = saveState(s);
            Object.assign(state, saved);
        },
        getCounts,
        onResetPool: () => {
            stopSignal = true;
            collectedPool.clear();
            savePoolSnapshot(activePoolKey, []);
            lastMatches = [];
            lastKilled = [];
            hasRunStep3 = false;
            updateLiveDomCards(adapter, [], [], state);
            refreshPanelCounts('Pool reset');
        },
        onProfileChange: () => {
            if (hasRunStep3) runStep3Evaluate(modal.isOpen());
        },
        onStateChange: () => {
            if (hasRunStep3) runStep3Evaluate(modal.isOpen());
        },
        onStep1: runStep1Collect,
        onStep2: runStep2Verify,
        onStep3: () => runStep3Evaluate(true),
        onAutoRun: runAutoAll,
    });

    const modal = createModal({
        state,
        saveState: (s) => {
            const saved = saveState(s);
            Object.assign(state, saved);
        },
        onClearCache: () => {
            enrichCache = {};
            saveEnrichCache(enrichCache);
            refreshPanelCounts('Cache cleared');
            if (hasRunStep3) runStep3Evaluate(true);
        },
        onDismiss: (entry) => {
            if (entry?.id != null) {
                state.dismissedIds = Array.isArray(state.dismissedIds) ? state.dismissedIds : [];
                if (!state.dismissedIds.includes(entry.id)) {
                    state.dismissedIds.push(entry.id);
                    Object.assign(state, saveState(state));
                }
            }
            if (hasRunStep3) runStep3Evaluate(true);
        },
        onVerifyOne: async (entry) => {
            if (!entry?.id) return;
            if (!adapter.supportsBackgroundFetch && adapter.supportsOptionVerification) {
                openListingTab(entry.url);
                refreshPanelCounts('Opened tab for SKU verification');
                return;
            }
            if (!adapter.supportsBackgroundFetch) return;
            const res = await adapter.fetchListing({ id: entry.id, url: entry.url });
            if (res && (res.status === 'ok' || res.status === 'empty')) {
                enrichCache[entry.id] = { ...res, cachedAt: Date.now() };
                saveEnrichCache(enrichCache);
            }
            if (hasRunStep3) runStep3Evaluate(true);
        },
    });

    function syncRouteState() {
        const active = adapter.isActivePage(window.location.pathname);
        if (!active) {
            panel.setVisible(false);
            if (modal.isOpen()) modal.close();
            return;
        }
        panel.mount();
        panel.updateAdapterContext(adapter, window.location.pathname);
        panel.setVisible(true);
    }

    function checkActivePdpAndRender() {
        if (isFeedPage() || typeof adapter.parseCurrentPdp !== 'function') return;
        const pdp = adapter.parseCurrentPdp(document);
        if (pdp && pdp.id) {
            processPdpRecord(pdp);
        }
    }

    function handleRouteChange() {
        if (window.location.href === lastHref) return;
        lastHref = window.location.href;

        const nextPoolKey = getPoolKey();
        const sameFeedPool = isFeedPage() && nextPoolKey === activePoolKey;
        if (!isCollectingPages || !sameFeedPool) {
            stopSignal = true;
        }
        if (isFeedPage() && !sameFeedPool) {
            activePoolKey = nextPoolKey;
            collectedPool.clear();
            restorePoolFromSnapshot(activePoolKey);
            lastMatches = [];
            lastKilled = [];
            hasRunStep3 = false;
        }
        syncSearchQueryFromUrl();
        syncRouteState();
        if (!isFeedPage()) {
            setTimeout(checkActivePdpAndRender, 800);
        }
    }

    function whenBodyReady(cb) {
        if (document.body) {
            cb();
            return;
        }
        let done = false;
        let observer = null;
        const finish = () => {
            if (done || !document.body) return;
            done = true;
            if (observer) {
                try { observer.disconnect(); } catch {}
                observer = null;
            }
            cb();
        };
        if (typeof document.addEventListener === 'function') {
            document.addEventListener('DOMContentLoaded', finish, { once: true });
        }
        if (typeof MutationObserver !== 'undefined' && document.documentElement) {
            observer = new MutationObserver(finish);
            observer.observe(document.documentElement, { childList: true, subtree: true });
        }
    }

    whenBodyReady(() => {
        domReadyInitialized = true;

        // Hook SPA navigation
        const origPushState = window.history.pushState;
        window.history.pushState = function (...args) {
            const ret = origPushState.apply(this, args);
            handleRouteChange();
            return ret;
        };
        const origReplaceState = window.history.replaceState;
        window.history.replaceState = function (...args) {
            const ret = origReplaceState.apply(this, args);
            handleRouteChange();
            return ret;
        };
        window.addEventListener('popstate', handleRouteChange);

        // Debounced passive scroll harvest
        let scrollTimer = null;
        window.addEventListener('scroll', () => {
            if (!adapter.isActivePage(window.location.pathname)) return;
            if (scrollTimer) clearTimeout(scrollTimer);
            scrollTimer = setTimeout(() => {
                const added = adapter.harvestVisibleCards(collectedPool, document);
                if (added > 0) {
                    persistPoolSnapshot();
                    refreshPanelCounts();
                }
            }, 450);
        }, { passive: true });

        // Watch cross-tab enrichCache writes so verified SKU prices update live in search tab
        watchEnrichCache((updatedCache) => {
            enrichCache = updatedCache && typeof updatedCache === 'object'
                ? updatedCache
                : loadEnrichCache();
            if (!isFeedPage()) return;
            const { profile, matches, killed } = evaluateCurrentPool();
            lastMatches = matches;
            lastKilled = killed;
            updateLiveDomCards(adapter, matches, killed, state);
            refreshPanelCounts('Live SKU updated');
            if (modal.isOpen()) {
                const counts = getCounts();
                modal.update({
                    matches,
                    killed,
                    poolSize: counts.pool,
                    verifiedCount: counts.verified,
                    profile,
                    adapter,
                });
            }
        });

        // 2.5s mount recovery interval (resists React/Comet full-body re-renders)
        setInterval(() => {
            if (adapter.isActivePage(window.location.pathname)) {
                if (!document.getElementById('mds-sniper-panel')) {
                    panel.mount();
                    panel.updateAdapterContext(adapter, window.location.pathname);
                    panel.setVisible(true);
                    refreshPanelCounts();
                }
            } else if (panel.isVisible()) {
                panel.setVisible(false);
            }
        }, 2500);

        restorePoolFromSnapshot(activePoolKey);

        // Hydrate from extension storage if available, then mount
        hydrateFromExtensionStorage(({ state: hydratedState, enrichCache: hydratedCache }) => {
            if (hydratedState) Object.assign(state, hydratedState);
            if (!state.hidePageNonMatchesExplicit && typeof adapter.defaultHideNonMatches === 'boolean') {
                state.hidePageNonMatches = adapter.defaultHideNonMatches;
            }
            if (hydratedCache) enrichCache = hydratedCache;
            if (!state.profileId || (!PROFILES[state.profileId] && state.profileId !== 'custom')) {
                state.profileId = 'smartphones';
            }
            syncSearchQueryFromUrl();
            syncRouteState();
            panel.syncFromState();
            refreshPanelCounts();
            if (pendingBannerPdp) {
                processPdpRecord(pendingBannerPdp);
            } else if (!isFeedPage()) {
                checkActivePdpAndRender();
            }
        });
    });

    const api = {
        adapter,
        panel,
        modal,
        collectedPool,
        runStep1Collect,
        runStep2Verify,
        runStep3Evaluate,
        runAutoAll,
    };
    window.__mdsSniperBootstrapped = api;
    return api;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    initMarketplaceDealSniper();
}

exports.default = initMarketplaceDealSniper;

  },
  "profiles/cameras.js": function (__require, exports, module) {
Object.defineProperty(exports, "camerasProfile", { enumerable: true, get: () => camerasProfile });
const { wb, hasUnnegatedPattern } = __require("core/text.js");

const MODELS = [
    // --- Sony Alpha / Cinema Line ---
    {
        id: 'sony_a7_iv', name: 'Sony A7 IV', tier: 2, specScore: 91,
        fairPrice: 56000, minClean: 40000,
        patterns: [
            wb(`(?:sony\\s*(?:alpha\\s*)?)?a\\s*7\\s*(?:iv|m4|mark\\s*(?:iv|4)|4)(?!\\s*(?:r|s|c))`),
            wb(`ilce[-\\s]*7m4`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^a\s*7\s*(?:iv|m4|4)(?![a-z0-9])/i,
    },
    {
        id: 'sony_a7c_ii', name: 'Sony A7C II', tier: 2, specScore: 89,
        fairPrice: 54000, minClean: 38000,
        patterns: [
            wb(`(?:sony\\s*(?:alpha\\s*)?)?a\\s*7\\s*c\\s*(?:ii|2|m2|mark\\s*(?:ii|2))`),
            wb(`ilce[-\\s]*7cm2`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^a\s*7\s*c\s*(?:ii|2|m2)(?![a-z0-9])/i,
    },
    {
        id: 'sony_a7c_r', name: 'Sony A7C R', tier: 3, specScore: 94,
        fairPrice: 72000, minClean: 52000,
        patterns: [
            wb(`(?:sony\\s*(?:alpha\\s*)?)?a\\s*7\\s*c\\s*r`),
            wb(`ilce[-\\s]*7cr`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^a\s*7\s*c\s*r(?![a-z0-9])/i,
    },
    {
        id: 'sony_a7r_v', name: 'Sony A7R V', tier: 3, specScore: 97,
        fairPrice: 88000, minClean: 64000,
        patterns: [
            wb(`(?:sony\\s*(?:alpha\\s*)?)?a\\s*7\\s*r\\s*(?:v|5|m5|mark\\s*(?:v|5))`),
            wb(`ilce[-\\s]*7rm5`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^a\s*7\s*r\s*(?:v|5|m5)(?![a-z0-9])/i,
    },
    {
        id: 'sony_a6700', name: 'Sony A6700', tier: 1, specScore: 84,
        fairPrice: 38000, minClean: 26000,
        patterns: [
            wb(`(?:sony\\s*(?:alpha\\s*)?)?a\\s*6700`),
            wb(`ilce[-\\s]*6700`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^a\s*6700(?![a-z0-9])/i,
    },
    {
        id: 'sony_fx30', name: 'Sony FX30', tier: 2, specScore: 86,
        fairPrice: 46000, minClean: 32000,
        patterns: [
            wb(`(?:sony\\s*)?fx\\s*30`),
            wb(`ilme[-\\s]*fx30`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^fx\s*30(?![a-z0-9])/i,
    },
    {
        id: 'sony_fx3', name: 'Sony FX3', tier: 3, specScore: 96,
        fairPrice: 95000, minClean: 68000,
        patterns: [
            wb(`(?:sony\\s*)?fx\\s*3(?!\\s*0)`),
            wb(`ilme[-\\s]*fx3(?!\\s*0)`),
        ],
        fuzzyBrand: ['sony'], adjacentModelRe: /^fx\s*3(?!\s*0)(?![a-z0-9])/i,
    },

    // --- Fujifilm ---
    {
        id: 'fujifilm_x100vi', name: 'Fujifilm X100VI', tier: 3, specScore: 90,
        fairPrice: 54000, minClean: 38000,
        patterns: [wb(`(?:fuji(?:film)?\\s*)?x\\s*100\\s*(?:vi|6)`)],
        fuzzyBrand: ['fujifilm', 'fuji'], adjacentModelRe: /^x\s*100\s*(?:vi|6)(?![a-z0-9])/i,
    },
    {
        id: 'fujifilm_xt5', name: 'Fujifilm X-T5', tier: 2, specScore: 88,
        fairPrice: 44000, minClean: 31000,
        patterns: [wb(`(?:fuji(?:film)?\\s*)?x[-\\s]*t\\s*5(?!\\s*0)`)],
        fuzzyBrand: ['fujifilm', 'fuji'], adjacentModelRe: /^x\s*t\s*5(?!\s*0)(?![a-z0-9])/i,
    },
    {
        id: 'fujifilm_xs20', name: 'Fujifilm X-S20', tier: 1, specScore: 82,
        fairPrice: 34000, minClean: 24000,
        patterns: [wb(`(?:fuji(?:film)?\\s*)?x[-\\s]*s\\s*20`)],
        fuzzyBrand: ['fujifilm', 'fuji'], adjacentModelRe: /^x\s*s\s*20(?![a-z0-9])/i,
    },
    {
        id: 'fujifilm_xm5', name: 'Fujifilm X-M5', tier: 1, specScore: 78,
        fairPrice: 24500, minClean: 17000,
        patterns: [wb(`(?:fuji(?:film)?\\s*)?x[-\\s]*m\\s*5`)],
        fuzzyBrand: ['fujifilm', 'fuji'], adjacentModelRe: /^x\s*m\s*5(?![a-z0-9])/i,
    },

    // --- Canon EOS R ---
    {
        id: 'canon_eos_r6_ii', name: 'Canon EOS R6 II', tier: 2, specScore: 92,
        fairPrice: 58000, minClean: 41000,
        patterns: [wb(`(?:canon\\s*(?:eos\\s*)?|eos\\s*)?r\\s*6\\s*(?:ii|2|m2|mark\\s*(?:ii|2))`)],
        fuzzyBrand: ['canon'], adjacentModelRe: /^(?:eos\s*)?r\s*6\s*(?:ii|2|m2)(?![a-z0-9])/i,
    },
    {
        id: 'canon_eos_r8', name: 'Canon EOS R8', tier: 1, specScore: 83,
        fairPrice: 36000, minClean: 25000,
        patterns: [wb(`(?:canon\\s*(?:eos\\s*)?|eos\\s*)r\\s*8(?!\\s*(?:\\d|c))`)],
        fuzzyBrand: ['canon'], adjacentModelRe: /^(?:eos\s*)?r\s*8(?!\s*(?:\d|c))(?![a-z0-9])/i,
    },
    {
        id: 'canon_eos_r5', name: 'Canon EOS R5', tier: 3, specScore: 95,
        fairPrice: 72000, minClean: 50000,
        patterns: [wb(`(?:canon\\s*(?:eos\\s*)?|eos\\s*)r\\s*5(?!\\s*(?:\\d|ii|2|mark\\s*(?:ii|2)|c))`)],
        fuzzyBrand: ['canon'], adjacentModelRe: /^(?:eos\s*)?r\s*5(?!\s*(?:\d|ii|2|c))(?![a-z0-9])/i,
    },

    // --- Nikon Z ---
    {
        id: 'nikon_zf', name: 'Nikon Zf', tier: 2, specScore: 87,
        fairPrice: 52000, minClean: 36000,
        patterns: [wb(`(?:nikon\\s*)?z\\s*f(?!\\s*c)`)],
        fuzzyBrand: ['nikon'], adjacentModelRe: /^z\s*f(?!\s*c)(?![a-z0-9])/i,
    },
    {
        id: 'nikon_z6_iii', name: 'Nikon Z6 III', tier: 2, specScore: 91,
        fairPrice: 64000, minClean: 45000,
        patterns: [wb(`(?:nikon\\s*)?z\\s*6\\s*(?:iii|3|m3|mark\\s*(?:iii|3))`)],
        fuzzyBrand: ['nikon'], adjacentModelRe: /^z\s*6\s*(?:iii|3|m3)(?![a-z0-9])/i,
    },
    {
        id: 'nikon_z8', name: 'Nikon Z8', tier: 3, specScore: 98,
        fairPrice: 95000, minClean: 68000,
        patterns: [wb(`(?:nikon\\s*)?z\\s*8(?!\\s*(?:mm|\\d|pro|ultra|gb|tb))`)],
        fuzzyBrand: ['nikon'], adjacentModelRe: /^z\s*8(?!\s*(?:mm|\d))(?![a-z0-9])/i,
    },

    // --- Ricoh GR ---
    {
        id: 'ricoh_gr_iiix', name: 'Ricoh GR IIIx', tier: 2, specScore: 82,
        fairPrice: 31500, minClean: 21500,
        patterns: [wb(`(?:ricoh\\s*)?gr\\s*(?:iii|3)\\s*x`)],
        fuzzyBrand: ['ricoh'], adjacentModelRe: /^gr\s*(?:iii|3)\s*x(?![a-z0-9])/i,
    },
    {
        id: 'ricoh_gr_iii', name: 'Ricoh GR III', tier: 1, specScore: 80,
        fairPrice: 28500, minClean: 19500,
        patterns: [wb(`(?:ricoh\\s*)?gr\\s*(?:iii|3)(?!\\s*x)`)],
        fuzzyBrand: ['ricoh'], adjacentModelRe: /^gr\s*(?:iii|3)(?!\s*x)(?![a-z0-9])/i,
    },
];

const EXCLUDE_CONTEXT_RE = /(?:เฉพาะเลนส์|ขายแต่เลนส์|ขายเฉพาะเลนส์|lens\s*only|เฉพาะบอดี้ไม่ขาย|กระเป๋ากล้อง|สายคล้องกล้อง|เคสกล้อง|ฟิล์มกล้อง|เคจกล้อง|smallrig\s*cage|แบตแท้แยก|notebook|laptop|โน๊ตบุ๊ค|โน้ตบุ๊ก)/i;

const ACCESSORY_ONLY_TITLE_RE = /^(?:ขาย|ปล่อย|ส่งต่อ|โล๊ะ)?\s*(?:เฉพาะ\s*)?(?:เลนส์|กระเป๋า|แบตเตอรี่|แบต|แท่นชาร์จ|เคส|เคจ|สายคล้อง|ฟิลเตอร์|ฮู้ด|กล่องเปล่า|เฉพาะกล่อง)(?![a-z0-9])/i;

// Body paint/corner scuffs are NOT rejected.
const REJECTION_RULES = [
    {
        reason: 'Lens / Sensor Fungus or Haze',
        re: /(?:ราขึ้น|ขึ้นรา|มีรา|ฝ้า|fungus|haze)/gi,
    },
    {
        reason: 'Scratched / Cracked Lens Element',
        re: /(?:รอยที่หน้าเลนส์|หน้าเลนส์เป็นรอย|ชิ้นเลนส์แตก|หน้าเลนส์แตก|หน้าเลนส์ร้าว)/gi,
    },
    {
        reason: 'Sensor Burn / Dead Pixels',
        re: /(?:เลเซอร์|sensor\s*burn|เซนเซอร์ไหม้|เซ็นเซอร์ไหม้|พิกเซลเสีย|dead\s*pixel)/gi,
    },
    {
        reason: 'Shutter / IBIS Error',
        re: /(?:ชัตเตอร์เสีย|กันสั่นเสีย|ibis\s*error|err\s*01|err\s*20)/gi,
    },
    {
        reason: 'Water Damage / Parts Only',
        re: /(?:ตกน้ำ|โดนน้ำ|น้ำเข้า|ขายซาก|ขายเป็นอะไหล่|เปิดไม่ติด|บอร์ดเสีย|for\s*parts)/gi,
    },
];

const IMPORT_RE = /(?:ประกันร้าน|เครื่องนอก|เครื่องหิ้ว|grey\s*market|parallel\s*import|ไม่มีประกันศูนย์|ไม่ประกันศูนย์|เมนูอังกฤษอย่างเดียว)/gi;

const TH_WARRANTY_RE = /(?:ประกันศูนย์ไทย|ศูนย์ไทย|ประกันศูนย์|sony\s*thai|canon\s*thai|nikon\s*thai|fujifilm\s*thai|big\s*camera|ec-mall|fotofile|zoom\s*camera|av\s*camera)/i;
const BUNDLED_LENS_RE = /(?:พร้อมเลนส์|แถมเลนส์|\+\s*เลนส์|\bkit\b|เลนส์คิท|เลนส์\s*\d{2}(?:-\d{2,3})?\s*mm|(?<!\d)\d{2}(?:-\d{2,3})?\s*mm\s*f\/?\d)/i;
const SHUTTER_COUNT_RE = /(?:ชัตเตอร์|shutter(?:\s*count)?|(?<![a-z0-9])sc(?![a-z0-9]))\s*[:：]?\s*(?:ประมาณ|ราวๆ?|แค่|เพียง)?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?\s*[kK]|\d{1,6})(?:\s*(?:ครั้ง|รูป|shots?))?/i;
const BNIB_RE = /(?:มือ\s*1\s*(?:ยังไม่แกะ|ไม่แกะซีล|ในซีล)|ของใหม่ยังไม่แกะซีล|\bbnib\b|ใหม่ในซีล)/i;
const MINT_COND_RE = /(?:สภาพนางฟ้า|สภาพ\s*9[89]\s*%|สวยกริบ|สวยกริ๊บ|เหมือนมือ\s*1)/i;

function isImportItem(text) {
    if (!text) return false;
    return hasUnnegatedPattern(text, IMPORT_RE);
}

function getFloorAdjustment() {
    return 0;
}

function detectShutterCount(text) {
    if (!text) return null;
    const m = SHUTTER_COUNT_RE.exec(text);
    if (!m) return null;
    const raw = m[1].replace(/,/g, '').trim().toLowerCase();
    if (raw.endsWith('k')) {
        const val = parseFloat(raw.slice(0, -1));
        return Number.isFinite(val) ? Math.round(val * 1000) : null;
    }
    const val = parseInt(raw, 10);
    return Number.isFinite(val) && val >= 0 && val <= 1000000 ? val : null;
}

function analyzeSignals(ctx = {}) {
    const text = ctx.text || ctx.combinedAll || '';
    const model = ctx.model;
    const isImport = Boolean(ctx.isImport ?? isImportItem(text));

    const shutterCount = detectShutterCount(text);
    const hasBundledLens = BUNDLED_LENS_RE.test(text);
    const hasThWarranty = !isImport && TH_WARRANTY_RE.test(text);
    const isBnib = BNIB_RE.test(text);
    const isMint = !isBnib && MINT_COND_RE.test(text);

    let fairPrice = model ? model.fairPrice : 0;
    let scoreDelta = 0;
    const tags = [];

    if (isImport) {
        fairPrice = Math.round(fairPrice * 0.85);
        scoreDelta -= 3;
        tags.push('🌏 Import');
    }

    if (shutterCount !== null) {
        if (shutterCount < 5000) {
            scoreDelta += 5;
            tags.push('📷 <5k SC');
        } else if (shutterCount > 80000) {
            scoreDelta -= 8;
            tags.push('📷 High SC');
        } else {
            tags.push(`📷 ${shutterCount >= 1000 ? `${Math.round(shutterCount / 1000)}k` : shutterCount} SC`);
        }
    }

    if (hasBundledLens) {
        scoreDelta += 5;
        tags.push('🔭 +Lens');
    }

    if (hasThWarranty) {
        scoreDelta += 4;
        tags.push('🛡️ TH Warranty');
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
        shutterCount,
        hasBundledLens,
        hasThWarranty,
        hasWarranty: hasThWarranty,
        isImport,
        isBnib,
        isMint,
    };
}

function buildInquiryMessage(entry, state = {}) {
    const ev = entry && entry.ev ? entry.ev : entry;
    const priceStr = ev.priceValue ? ` ราคา ${Math.round(ev.priceValue).toLocaleString()} บาท` : '';

    const q1 = `1. รบกวนสอบถามจำนวนชัตเตอร์ (Shutter Count) ล่าสุดประมาณเท่าไหร่ครับ และเป็นเครื่องประกันศูนย์ไทยหรือประกันร้านครับ?\n`;
    const q2 = `2. เซนเซอร์และชิ้นเลนส์ใสไม่มีรา/ฝ้า ไม่มีรอยที่หน้าเลนส์ ไม่มีจุดเดดพิกเซล และระบบชัตเตอร์/กันสั่น (IBIS) ทำงานปกติทุกอย่างใช่ไหมครับ?\n`;

    if (ev.isReachable) {
        return (
            `สวัสดีครับ สนใจ ${ev.model.name}${priceStr} ครับ กล้องยังอยู่ไหมครับ?\n` +
            q1 +
            q2 +
            `3. ผมสามารถเข้าไปเช็กกล้องและรับเองได้ นัดรับได้ที่ไหนครับ? ขอบคุณครับ`
        );
    }

    const homeCity = state && typeof state.homeCity === 'string' && state.homeCity.trim()
        ? state.homeCity.trim()
        : 'ต่างจังหวัด';

    return (
        `สวัสดีครับ สนใจ ${ev.model.name}${priceStr} ครับ กล้องยังอยู่ไหมครับ?\n` +
        q1 +
        q2 +
        `3. ผมอยู่${homeCity} มีบริการเก็บเงินปลายทาง (COD) หรือสั่งผ่าน Shopee ไหมครับ?\n` +
        `ถ้าส่งได้ ก่อนส่งขอวิดีโอคอลดูตัวกล้อง หน้าเซนเซอร์/เลนส์ และลองกดชัตเตอร์สักครู่ได้ไหมครับ พร้อมจบครับ ขอบคุณครับ`
    );
}

const camerasProfile = {
    id: 'cameras',
    name: 'Cameras (Mirrorless & Compact)',
    shortName: 'camera',
    defaultBudget: { minPrice: 12000, maxPrice: 75000 },
    minPlausiblePrice: 4000,
    importLabel: 'Grey/Import',
    importTag: '🌏 Import',
    importFloorFactor: 0.85,
    models: MODELS,
    excludeContextRe: EXCLUDE_CONTEXT_RE,
    accessoryOnlyTitleRe: ACCESSORY_ONLY_TITLE_RE,
    rejectionRules: REJECTION_RULES,
    isImportItem,
    getFloorAdjustment,
    detectShutterCount,
    analyzeSignals,
    buildInquiryMessage,
};

exports.default = camerasProfile;

  },
  "profiles/custom.js": function (__require, exports, module) {
Object.defineProperty(exports, "CUSTOM_TEMPLATES", { enumerable: true, get: () => CUSTOM_TEMPLATES });
Object.defineProperty(exports, "createCustomProfile", { enumerable: true, get: () => createCustomProfile });
Object.defineProperty(exports, "wb", { enumerable: true, get: () => wb });
const { wb, normalizeText, hasUnnegatedPattern } = __require("core/text.js");
const { compileUserPattern, parseWeightedTargets } = __require("core/rules.js");

const CUSTOM_TEMPLATES = {
    gpu_3060_12gb: {
        id: 'gpu_3060_12gb',
        name: 'GPU ~RTX 3060 12GB Class (12GB+ VRAM)',
        defaultBudget: { minPrice: 4500, maxPrice: 12000 },
        include:
            'rtx\\s*3060.*12\\s*g => 6800\n' +
            'rtx\\s*3060(?!.*8\\s*g) => 6800\n' +
            'rx\\s*67[05]0\\s*xt => 7600\n' +
            'rx\\s*6800(?!\\s*xt) => 9200\n' +
            '(?:intel\\s*)?arc\\s*b580 => 8200\n' +
            'rtx\\s*4060\\s*ti.*16\\s*g => 12500',
        mustAlso: '',
        excludeStrict: '8gb, 8 g, laptop, notebook, prebuilt, ครบชุด, จัดสเปค, box only, กล่องเปล่า, เฉพาะกล่อง, ซาก',
        excludeDefects: 'ภาพลาย, artifact, error 43, โค้ด 43, ขุด, mining, รีบอล, อบชิป, เปิดไม่ติด, ภาพไม่ออก, no display',
        bonus: 'synnex, ascenti, strek, advice, jib, warranty, ประกัน, ครบกล่อง, ใบเสร็จ, receipt, 3 พัดลม',
        warn: 'no box, ไม่มีกล่อง, ตัวเปล่า, ประกันหมด, หิ้ว',
        targetFairPrice: 0,
        minCleanRatio: 0.50,
    },
    dev_laptop_32gb: {
        id: 'dev_laptop_32gb',
        name: 'Dev / Linux Laptop (32GB+ RAM)',
        defaultBudget: { minPrice: 12000, maxPrice: 45000 },
        include: 'thinkpad\\s*(?:t14|t14s|p14s|p16s|x1\\s*carbon), macbook\\s*pro\\s*m[1-4], framework\\s*(?:13|16)',
        mustAlso: '32gb, 32 g, 48gb, 64gb',
        excludeStrict: '8gb, 16gb, 4gb, broken, ซาก, เฉพาะกล่อง',
        excludeDefects: 'mdm, icloud, bios lock, ล็อคไบออส, จอแตก, จอเส้น, เปิดไม่ติด',
        bonus: 'warranty, ประกัน, ครบกล่อง, battery 9, us keyboard, eng',
        warn: 'thai keyboard, ไม่มีกล่อง, รอย',
        targetFairPrice: 0,
        minCleanRatio: 0.50,
    },
    blank_auto: {
        id: 'blank_auto',
        name: 'Blank Universal Hunter (Auto Market Median)',
        defaultBudget: { minPrice: 1000, maxPrice: 50000 },
        include: '',
        mustAlso: '',
        excludeStrict: 'box only, กล่องเปล่า, เฉพาะกล่อง, ซาก, parts only',
        excludeDefects: 'เปิดไม่ติด, จอแตก, ภาพลาย, เสีย, พัง, ขายซาก, broken, not working',
        bonus: 'ครบกล่อง, ประกัน, warranty, receipt, ใบเสร็จ',
        warn: 'ไม่มีกล่อง, no box',
        targetFairPrice: 0,
        minCleanRatio: 0.45,
    },
};

function unwrapCompiledRegex(compiled) {
    if (!compiled) return null;
    if (compiled instanceof RegExp) return compiled;
    return compiled.regex instanceof RegExp ? compiled.regex : null;
}

function compileTermMatchers(rawTerms) {
    if (!rawTerms) return [];
    const list = Array.isArray(rawTerms)
        ? rawTerms
        : String(rawTerms).split(/[,\n]+/);

    const matchers = [];
    for (const raw of list) {
        const term = String(raw || '').trim();
        if (!term) continue;
        const re = unwrapCompiledRegex(compileUserPattern(term));
        if (re) {
            matchers.push({ term, re });
        }
    }
    return matchers;
}

function testRegexSafe(re, text) {
    if (!re || !text) return false;
    if (re.global) re.lastIndex = 0;
    return re.test(text);
}

/**
 * Create a dynamic category profile from user-configured custom rules or a template.
 *
 * @param {object} [customRules={}]
 * @returns {object}
 */
function createCustomProfile(customRules = {}) {
    const base =
        customRules &&
        typeof customRules.templateId === 'string' &&
        Object.prototype.hasOwnProperty.call(CUSTOM_TEMPLATES, customRules.templateId)
            ? CUSTOM_TEMPLATES[customRules.templateId]
            : null;

    const rules = {
        include: '',
        mustAlso: '',
        excludeStrict: '',
        excludeDefects: '',
        bonus: '',
        warn: '',
        targetFairPrice: 0,
        minCleanRatio: 0.50,
        ...(base || {}),
        ...(customRules && typeof customRules === 'object' ? customRules : {}),
    };

    const defaultBudget =
        rules.defaultBudget && typeof rules.defaultBudget === 'object'
            ? {
                  minPrice: Number.isFinite(Number(rules.defaultBudget.minPrice))
                      ? Number(rules.defaultBudget.minPrice)
                      : 4500,
                  maxPrice: Number.isFinite(Number(rules.defaultBudget.maxPrice))
                      ? Number(rules.defaultBudget.maxPrice)
                      : 12000,
              }
            : { minPrice: 4500, maxPrice: 12000 };

    const targetFairPrice = Number(rules.targetFairPrice) > 0 ? Number(rules.targetFairPrice) : 0;
    const minCleanRatio =
        Number.isFinite(Number(rules.minCleanRatio)) && Number(rules.minCleanRatio) > 0
            ? Number(rules.minCleanRatio)
            : 0.50;

    const customRequireRe = unwrapCompiledRegex(compileUserPattern(rules.mustAlso || ''));
    const excludeContextRe = unwrapCompiledRegex(compileUserPattern(rules.excludeStrict || ''));
    const defectRe = unwrapCompiledRegex(compileUserPattern(rules.excludeDefects || ''));
    const rejectionRules = defectRe
        ? [{ reason: 'Custom Defect Rule', re: defectRe }]
        : [];

    const bonusMatchers = compileTermMatchers(rules.bonus || '');
    const warnMatchers = compileTermMatchers(rules.warn || '');

    const parsedTargets = parseWeightedTargets(rules.include || '') || [];
    const catalog = parsedTargets
        .filter((t) => t && t.regex)
        .map((target, idx) => {
            const fairPrice = target.fairPrice || (targetFairPrice > 0 ? targetFairPrice : null);
            const minClean = fairPrice
                ? Math.max(500, Math.round(fairPrice * minCleanRatio))
                : 500;
            const label = target.label || target.name || target.raw || `Custom Target ${idx + 1}`;
            const slug =
                String(label)
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '_')
                    .replace(/^_|_$/g, '') || `item_${idx + 1}`;

            return {
                id: target.id || `custom_${idx + 1}_${slug.slice(0, 24)}`,
                name: label,
                tier: target.tier ?? 1,
                specScore: target.specScore ?? 75,
                fairPrice,
                minClean,
                patterns: [target.regex],
            };
        });

    if (catalog.length === 0 && customRequireRe) {
        const fairPrice = targetFairPrice > 0 ? targetFairPrice : null;
        catalog.push({
            id: 'custom_catch_all',
            name: rules.name || 'Custom Item',
            tier: 1,
            specScore: 70,
            fairPrice,
            minClean: fairPrice ? Math.max(500, Math.round(fairPrice * minCleanRatio)) : 500,
            patterns: [/.+/s],
        });
    }

    function analyzeSignals(ctx = {}) {
        const text = normalizeText(ctx.text || ctx.combinedAll || '');
        const model = ctx.model;

        const tags = [];
        let bonusCount = 0;
        let warnCount = 0;

        for (const { term, re } of bonusMatchers) {
            if (hasUnnegatedPattern(text, re)) {
                bonusCount += 1;
                tags.push(`✨ ${term}`);
            }
        }

        for (const { term, re } of warnMatchers) {
            if (hasUnnegatedPattern(text, re)) {
                warnCount += 1;
                tags.push(`⚠️ ${term}`);
            }
        }

        const missingRequired = Boolean(customRequireRe && !testRegexSafe(customRequireRe, text));
        if (missingRequired) {
            tags.push('❌ Missing Required Spec');
        }

        const bonus = Math.min(14, bonusCount * 4);
        const warnPenalty = Math.min(9, warnCount * 3);
        const scoreDelta = bonus - warnPenalty;
        const fairPrice =
            (model && model.fairPrice > 0 ? model.fairPrice : null) ??
            (targetFairPrice > 0 ? targetFairPrice : 0);

        return {
            fairPrice,
            scoreDelta,
            tags,
            bonus,
            missingRequired,
        };
    }

    function buildInquiryMessage(entry, state = {}) {
        const ev = entry && entry.ev ? entry.ev : entry;
        const itemName = ev?.model?.name || ev?.match?.name || ev?.title || 'สินค้าชิ้นนี้';
        const priceVal = ev?.priceValue ?? ev?.price;
        const priceStr = priceVal ? ` ราคา ${Math.round(priceVal).toLocaleString()} บาท` : '';

        const q1 =
            `1. สินค้าสภาพเป็นอย่างไรบ้างครับ ใช้งานปกติ ไม่มีตำหนิหรือปัญหาซ่อนเร้นใช่ไหมครับ (working condition, no hidden defects)?\n`;
        const q2 =
            `2. มีอุปกรณ์ กล่อง ใบเสร็จ หรือประกันเหลืออยู่ไหมครับ รบกวนขอรูปหรือผลเทสเพิ่มเติมได้ไหมครับ?\n`;

        if (ev?.isReachable) {
            return (
                `สวัสดีครับ สนใจ ${itemName}${priceStr} ครับ ของยังอยู่ไหมครับ?\n` +
                q1 +
                q2 +
                `3. ผมสามารถเข้าไปเช็กของและรับเองได้ (local pickup) นัดรับแถวไหนได้บ้างครับ? ขอบคุณครับ`
            );
        }

        const homeCity =
            state && typeof state.homeCity === 'string' && state.homeCity.trim()
                ? state.homeCity.trim()
                : 'ต่างจังหวัด';

        return (
            `สวัสดีครับ สนใจ ${itemName}${priceStr} ครับ ของยังอยู่ไหมครับ?\n` +
            q1 +
            q2 +
            `3. ผมอยู่${homeCity} มีบริการเก็บเงินปลายทาง (COD) หรือจัดส่งผ่านแพลตฟอร์มไหมครับ? ` +
            `ก่อนส่งขอวิดีโอคอลดูของจริงสักครู่ได้ไหมครับ ขอบคุณครับ`
        );
    }

    return {
        id: 'custom',
        name: '🎯 Custom Rules',
        shortName: 'custom item',
        isDynamicPricing: true,
        allowImport: true,
        minPlausiblePrice: 500,
        defaultBudget,
        catalog,
        customRequireRe,
        rejectionRules,
        excludeContextRe,
        analyzeSignals,
        buildInquiryMessage,
    };
}


exports.default = createCustomProfile;

  },
  "profiles/index.js": function (__require, exports, module) {
Object.defineProperty(exports, "DEFAULT_PROFILE_ID", { enumerable: true, get: () => DEFAULT_PROFILE_ID });
Object.defineProperty(exports, "PROFILE_LIST", { enumerable: true, get: () => PROFILE_LIST });
Object.defineProperty(exports, "PROFILES", { enumerable: true, get: () => PROFILES });
Object.defineProperty(exports, "getProfile", { enumerable: true, get: () => getProfile });
Object.defineProperty(exports, "smartphonesProfile", { enumerable: true, get: () => smartphonesProfile });
Object.defineProperty(exports, "pcComponentsProfile", { enumerable: true, get: () => pcComponentsProfile });
Object.defineProperty(exports, "camerasProfile", { enumerable: true, get: () => camerasProfile });
Object.defineProperty(exports, "createCustomProfile", { enumerable: true, get: () => createCustomProfile });
Object.defineProperty(exports, "CUSTOM_TEMPLATES", { enumerable: true, get: () => CUSTOM_TEMPLATES });
const { smartphonesProfile } = __require("profiles/smartphones.js");
const { pcComponentsProfile } = __require("profiles/pc-components.js");
const { camerasProfile } = __require("profiles/cameras.js");
const { createCustomProfile, CUSTOM_TEMPLATES } = __require("profiles/custom.js");

const DEFAULT_PROFILE_ID = 'smartphones';

const PROFILE_LIST = [
    smartphonesProfile,
    pcComponentsProfile,
    camerasProfile,
    {
        ...createCustomProfile(),
        name: '🎯 Custom Rules (Any Item)',
    },
];

const PROFILES = Object.fromEntries(
    PROFILE_LIST.map((profile) => [profile.id, profile])
);

/**
 * Look up a category profile by ID, falling back to the default profile.
 * @param {string} id
 * @param {object|null} [state=null]
 */
function getProfile(id, state = null) {
    if (id === 'custom') {
        return createCustomProfile(state?.customRules);
    }
    return PROFILES[id] || PROFILES[DEFAULT_PROFILE_ID];
}



  },
  "profiles/pc-components.js": function (__require, exports, module) {
Object.defineProperty(exports, "pcComponentsProfile", { enumerable: true, get: () => pcComponentsProfile });
const { wb, hasUnnegatedPattern } = __require("core/text.js");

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

const pcComponentsProfile = {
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

exports.default = pcComponentsProfile;

  },
  "profiles/smartphones.js": function (__require, exports, module) {
Object.defineProperty(exports, "smartphonesProfile", { enumerable: true, get: () => smartphonesProfile });
const { wb, isNegatedAt, hasUnnegatedPattern } = __require("core/text.js");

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

const smartphonesProfile = {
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

exports.default = smartphonesProfile;

  },
  "ui/modal.js": function (__require, exports, module) {
Object.defineProperty(exports, "sortDealsByMode", { enumerable: true, get: () => sortDealsByMode });
Object.defineProperty(exports, "createModal", { enumerable: true, get: () => createModal });
const { generateTopMarkdown } = __require("core/scorer.js");
const { formatEnum } = __require("core/text.js");

const MODAL_ID = 'mds-sniper-modal';
const STYLE_ID = 'mds-sniper-modal-style';

const SORT_OPTIONS = [
    { value: 'score_desc', label: 'True Best Deal Score' },
    { value: 'savings_desc', label: 'Most Saved ฿' },
    { value: 'discount_desc', label: 'Biggest % Below Market' },
    { value: 'spec_desc', label: 'Spec Tier First' },
    { value: 'price_asc', label: 'Price Low → High' },
    { value: 'weight_desc', label: 'Lightest Weight' },
];

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
            if (v == null) continue;
            if (k === 'textContent') {
                node.textContent = String(v);
            } else if (k === 'className') {
                node.className = String(v);
            } else if (k === 'style' && typeof v === 'object') {
                Object.assign(node.style, v);
            } else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'readOnly') {
                node[k] = Boolean(v);
            } else if (k === 'value') {
                node.value = String(v);
            } else if (k.startsWith('on') && typeof v === 'function') {
                node.addEventListener(k.slice(2).toLowerCase(), v);
            } else {
                node.setAttribute(k, String(v));
            }
        }
    }
    const list = Array.isArray(children) ? children : [children];
    for (const child of list) {
        if (child == null || child === false) continue;
        if (typeof child === 'string' || typeof child === 'number') {
            node.appendChild(document.createTextNode(String(child)));
        } else {
            node.appendChild(child);
        }
    }
    return node;
}

function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
#${MODAL_ID} {
  position: fixed;
  inset: 0;
  z-index: 2147483645;
  background: rgba(2, 6, 23, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12.5px;
  color: #e2e8f0;
  backdrop-filter: blur(5px);
}
#${MODAL_ID} * {
  box-sizing: border-box;
}
#${MODAL_ID} .mds-shell {
  width: min(1240px, 100%);
  height: min(88vh, 880px);
  background: #0f172a;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 14px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
#${MODAL_ID} .mds-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 14px;
  background: #1e293b;
  border-bottom: 1px solid rgba(148, 163, 184, 0.22);
}
#${MODAL_ID} .mds-counts {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-weight: 700;
  color: #f8fafc;
}
#${MODAL_ID} .mds-count-pill {
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: rgba(51, 65, 85, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.24);
}
#${MODAL_ID} .mds-top-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
#${MODAL_ID} .mds-select,
#${MODAL_ID} .mds-btn {
  background: #334155;
  color: #f8fafc;
  border: 1px solid rgba(148, 163, 184, 0.3);
  border-radius: 7px;
  padding: 5px 9px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
#${MODAL_ID} .mds-btn:hover:not(:disabled) {
  background: #475569;
}
#${MODAL_ID} .mds-btn-accent {
  background: #0284c7;
  border-color: rgba(56, 189, 248, 0.45);
}
#${MODAL_ID} .mds-btn-accent:hover:not(:disabled) {
  background: #0369a1;
}
#${MODAL_ID} .mds-btn-danger {
  background: rgba(185, 28, 28, 0.75);
  border-color: rgba(248, 113, 113, 0.4);
}
#${MODAL_ID} .mds-split {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(300px, 0.9fr);
}
@media (max-width: 860px) {
  #${MODAL_ID} .mds-split {
    grid-template-columns: 1fr;
    grid-template-rows: 1fr 0.7fr;
  }
}
#${MODAL_ID} .mds-left {
  padding: 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-right: 1px solid rgba(148, 163, 184, 0.18);
}
#${MODAL_ID} .mds-right {
  padding: 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: rgba(2, 6, 23, 0.35);
}
#${MODAL_ID} .mds-card {
  background: rgba(30, 41, 59, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
#${MODAL_ID} .mds-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
#${MODAL_ID} .mds-rank {
  font-weight: 800;
  font-size: 13px;
  color: #fbbf24;
}
#${MODAL_ID} .mds-tier {
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.18);
  color: #7dd3fc;
}
#${MODAL_ID} .mds-tier-steal {
  background: rgba(34, 197, 94, 0.22);
  color: #4ade80;
}
#${MODAL_ID} .mds-tier-hot {
  background: rgba(249, 115, 22, 0.22);
  color: #fb923c;
}
#${MODAL_ID} .mds-tier-caution {
  background: rgba(234, 179, 8, 0.22);
  color: #facc15;
}
#${MODAL_ID} .mds-link {
  color: #f8fafc;
  font-weight: 700;
  font-size: 13.5px;
  text-decoration: none;
}
#${MODAL_ID} .mds-link:hover {
  color: #38bdf8;
  text-decoration: underline;
}
#${MODAL_ID} .mds-price-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}
#${MODAL_ID} .mds-price {
  font-size: 15px;
  font-weight: 800;
  color: #4ade80;
}
#${MODAL_ID} .mds-savings {
  font-size: 12px;
  font-weight: 600;
  color: #86efac;
}
#${MODAL_ID} .mds-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 11.5px;
  color: #94a3b8;
}
#${MODAL_ID} .mds-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
#${MODAL_ID} .mds-tag {
  font-size: 10.5px;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(15, 23, 42, 0.75);
  border: 1px solid rgba(148, 163, 184, 0.2);
  color: #cbd5e1;
}
#${MODAL_ID} .mds-tag-real {
  background: rgba(22, 101, 52, 0.45);
  border-color: rgba(74, 222, 128, 0.45);
  color: #dcfce7;
  font-weight: 700;
}
#${MODAL_ID} .mds-tag-bait {
  background: rgba(154, 52, 18, 0.45);
  border-color: rgba(251, 146, 60, 0.5);
  color: #ffedd5;
  font-weight: 700;
}
#${MODAL_ID} .mds-tag-check {
  background: rgba(7, 89, 133, 0.5);
  border-color: rgba(56, 189, 248, 0.45);
  color: #e0f2fe;
  font-weight: 700;
}
#${MODAL_ID} .mds-snippet {
  font-size: 11.5px;
  color: #cbd5e1;
  background: rgba(15, 23, 42, 0.45);
  padding: 6px 8px;
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-word;
}
#${MODAL_ID} .mds-card-btns {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 2px;
}
#${MODAL_ID} .mds-inquiry-preview {
  width: 100%;
  min-height: 72px;
  background: #020617;
  color: #e2e8f0;
  border: 1px solid rgba(56, 189, 248, 0.35);
  border-radius: 6px;
  padding: 6px;
  font-size: 11.5px;
  font-family: inherit;
  resize: vertical;
}
#${MODAL_ID} .mds-md-preview {
  width: 100%;
  min-height: 240px;
  flex: 1;
  background: #020617;
  color: #cbd5e1;
  border: 1px solid rgba(148, 163, 184, 0.24);
  border-radius: 8px;
  padding: 8px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  resize: none;
}
#${MODAL_ID} .mds-section-title {
  font-weight: 700;
  font-size: 12px;
  color: #f8fafc;
}
#${MODAL_ID} .mds-killed-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-height: 240px;
  overflow-y: auto;
}
#${MODAL_ID} .mds-killed-item {
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(30, 41, 59, 0.55);
  border: 1px solid rgba(248, 113, 113, 0.22);
  font-size: 11px;
  color: #cbd5e1;
}
#${MODAL_ID} .mds-killed-reason {
  color: #fca5a5;
  font-weight: 700;
}
`;
    (document.head || document.documentElement).appendChild(style);
}

function getSortValue(entry) {
    const model = entry?.model || entry?.match || {};
    return {
        score: Number(entry?.score) || 0,
        savings: Number(entry?.savings) || -Infinity,
        discount: Number(entry?.discountPct) || -Infinity,
        tier: Number(model.tier) || 0,
        hwScore: Number(entry?.signals?.hwScore ?? model.specScore) || 0,
        price: Number(entry?.price ?? entry?.priceValue) || Infinity,
        weight: Number(model.weight) || 0,
    };
}

function sortDealsByMode(items, sortMode = 'score_desc') {
    const list = Array.isArray(items) ? [...items] : [];
    return list.sort((a, b) => {
        const av = getSortValue(a);
        const bv = getSortValue(b);

        switch (sortMode) {
            case 'savings_desc':
                return (bv.savings - av.savings) || (bv.score - av.score);
            case 'discount_desc':
                return (bv.discount - av.discount) || (bv.score - av.score);
            case 'spec_desc':
                return (bv.tier - av.tier) || (bv.hwScore - av.hwScore) || (bv.score - av.score);
            case 'price_asc':
                return (av.price - bv.price) || (bv.score - av.score);
            case 'weight_desc':
                return (bv.weight - av.weight) || (bv.score - av.score);
            case 'score_desc':
            default:
                return (bv.score - av.score) || (bv.discount - av.discount) || (av.price - bv.price);
        }
    });
}

function formatBaht(n) {
    if (n == null || !Number.isFinite(Number(n))) return 'N/A';
    return `฿${Math.round(Number(n)).toLocaleString('en-US')}`;
}

function truncateText(text, maxLen = 220) {
    const str = String(text || '').replace(/\s+/g, ' ').trim();
    if (!str) return '';
    return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
}

/**
 * Create and manage the split results dashboard modal.
 */
function createModal(options = {}) {
    const {
        state,
        saveState,
        onClearCache,
        onDismiss,
        onVerifyOne,
    } = options;

    let overlay = null;
    let currentPayload = {
        matches: [],
        killed: [],
        poolSize: 0,
        verifiedCount: 0,
        profile: null,
        adapter: null,
    };

    function close() {
        if (overlay) {
            overlay.remove();
            overlay = null;
        }
    }

    function renderContents() {
        if (!overlay) return;
        const sortMode = state?.sortMode || 'score_desc';
        const sorted = sortDealsByMode(currentPayload.matches, sortMode);
        const { killed = [], poolSize = 0, verifiedCount = 0, profile, adapter } = currentPayload;

        overlay.textContent = '';

        const copyMdBtn = el('button', {
            type: 'button',
            className: 'mds-btn',
            textContent: '📋 Copy Top 15 MD',
            onClick: async () => {
                const md = generateTopMarkdown(sorted, { limit: 15 });
                try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(md);
                        copyMdBtn.textContent = '✓ Copied MD';
                        setTimeout(() => { copyMdBtn.textContent = '📋 Copy Top 15 MD'; }, 1600);
                    }
                } catch {
                    copyMdBtn.textContent = 'See Right Pane';
                }
            },
        });

        const topbar = el('div', { className: 'mds-topbar' }, [
            el('div', { className: 'mds-counts' }, [
                el('span', { textContent: '📊 Deal Sniper Results' }),
                el('span', { className: 'mds-count-pill', textContent: `Matches: ${sorted.length}` }),
                el('span', { className: 'mds-count-pill', textContent: `Pool: ${poolSize}` }),
                el('span', { className: 'mds-count-pill', textContent: `Verified: ${verifiedCount}` }),
                el('span', { className: 'mds-count-pill', textContent: `Killed: ${killed.length}` }),
            ]),
            el('div', { className: 'mds-top-actions' }, [
                el('select', {
                    className: 'mds-select',
                    value: sortMode,
                    onChange: (e) => {
                        if (state) {
                            state.sortMode = e.target.value;
                            if (typeof saveState === 'function') saveState(state);
                        }
                        renderContents();
                    },
                }, SORT_OPTIONS.map((opt) => el('option', {
                    value: opt.value,
                    textContent: opt.label,
                    selected: opt.value === sortMode,
                }))),
                el('button', {
                    type: 'button',
                    className: 'mds-btn mds-btn-accent',
                    textContent: '↗ Open Top 3',
                    onClick: () => {
                        sorted.slice(0, 3).forEach((entry) => {
                            if (entry?.url) {
                                window.open(entry.url, '_blank', 'noopener,noreferrer');
                            }
                        });
                    },
                }),
                copyMdBtn,
                el('button', {
                    type: 'button',
                    className: 'mds-btn',
                    textContent: 'Clear Cache',
                    onClick: () => {
                        if (typeof onClearCache === 'function') onClearCache();
                    },
                }),
                el('button', {
                    type: 'button',
                    className: 'mds-btn mds-btn-danger',
                    textContent: '✕',
                    onClick: close,
                }),
            ]),
        ]);

        const leftPane = el('div', { className: 'mds-left' });
        if (sorted.length === 0) {
            leftPane.appendChild(el('div', {
                className: 'mds-card',
                textContent: 'No qualifying deals matched your current profile, budget, and filters.',
            }));
        } else {
            sorted.forEach((entry, idx) => {
                const cand = entry.candidate || {};
                const model = entry.model || entry.match || {};
                const tierLower = String(entry.tier || '').toLowerCase();
                const tierClass = tierLower === 'steal'
                    ? 'mds-tier mds-tier-steal'
                    : (tierLower === 'hot'
                        ? 'mds-tier mds-tier-hot'
                        : (tierLower === 'caution' ? 'mds-tier mds-tier-caution' : 'mds-tier'));

                const savingsText = entry.marketPrice && entry.savings != null
                    ? `Save ${formatBaht(entry.savings)} (${entry.discountPct >= 0 ? '-' : '+'}${Math.abs(Math.round(entry.discountPct * 100))}% vs ${formatBaht(entry.marketPrice)})`
                    : 'Fair market unknown';

                const specScore = entry.signals?.hwScore ?? model.specScore;
                const seller = cand.sellerName || cand.seller || '';
                const locationText = cand.location || '';
                const snippet = truncateText(cand.description || cand.bodyText || '');

                const tagNodes = [];
                if (entry.matchedVariantName) {
                    tagNodes.push(el('span', {
                        className: 'mds-tag mds-tag-real',
                        textContent: `✅ Real SKU: ${entry.matchedVariantName}`,
                    }));
                }
                if (entry.isBaitCard) {
                    const cardNote = entry.cheapestOverallPrice != null
                        ? ` (card ${formatBaht(entry.cheapestOverallPrice)})`
                        : '';
                    tagNodes.push(el('span', {
                        className: 'mds-tag mds-tag-bait',
                        textContent: `⚠️ Bait card${cardNote}`,
                    }));
                }
                if (entry.needsOptionCheck) {
                    tagNodes.push(el('span', {
                        className: 'mds-tag mds-tag-check',
                        textContent: '🔍 Check Options',
                    }));
                }
                if (entry.isLocal) tagNodes.push(el('span', { className: 'mds-tag', textContent: '📍 Local' }));
                if (entry.isMall) tagNodes.push(el('span', { className: 'mds-tag', textContent: '🏬 Mall' }));
                else if (entry.isPreferred) tagNodes.push(el('span', { className: 'mds-tag', textContent: '⭐ Preferred' }));

                const seenTags = new Set();
                for (const t of [...(entry.tags || []), ...(entry.signals?.tags || [])]) {
                    if (!t || seenTags.has(t)) continue;
                    if (entry.matchedVariantName && String(t).startsWith('✅ Real SKU:')) continue;
                    if (entry.isBaitCard && /^⚠️\s*Bait\s*Card$/i.test(String(t))) continue;
                    seenTags.add(t);
                    tagNodes.push(el('span', { className: 'mds-tag', textContent: t }));
                }
                for (const w of (entry.warnings || [])) {
                    tagNodes.push(el('span', { className: 'mds-tag', textContent: `⚠️ ${formatEnum(w)}` }));
                }

                const inquiryBox = el('textarea', {
                    className: 'mds-inquiry-preview',
                    readOnly: true,
                    style: { display: 'none' },
                });

                const inquiryBtn = el('button', {
                    type: 'button',
                    className: 'mds-btn',
                    textContent: '💬 Inquiry',
                    onClick: async () => {
                        const msg = profile && typeof profile.buildInquiryMessage === 'function'
                            ? profile.buildInquiryMessage(entry, state)
                            : `Hi, is ${entry.title || 'this item'} (${formatBaht(entry.price)}) still available?`;
                        inquiryBox.value = msg;
                        inquiryBox.style.display = inquiryBox.style.display === 'none' ? 'block' : 'none';
                        try {
                            if (navigator.clipboard && navigator.clipboard.writeText) {
                                await navigator.clipboard.writeText(msg);
                                inquiryBtn.textContent = '✓ Copied Inquiry';
                                setTimeout(() => { inquiryBtn.textContent = '💬 Inquiry'; }, 1600);
                            }
                        } catch {
                            // Preview textarea remains visible for manual copy
                        }
                    },
                });

                const cardButtons = [inquiryBtn];
                if (adapter && adapter.supportsBackgroundFetch) {
                    const verifyBtn = el('button', {
                        type: 'button',
                        className: 'mds-btn',
                        textContent: '↻ Verify',
                        onClick: async () => {
                            if (typeof onVerifyOne !== 'function') return;
                            verifyBtn.disabled = true;
                            verifyBtn.textContent = '↻ ...';
                            await onVerifyOne(entry);
                        },
                    });
                    cardButtons.push(verifyBtn);
                } else if (adapter && adapter.supportsOptionVerification) {
                    const verifyOptBtn = el('button', {
                        type: 'button',
                        className: 'mds-btn mds-btn-accent',
                        textContent: '🔍 Verify',
                        onClick: async () => {
                            if (typeof onVerifyOne === 'function') {
                                await onVerifyOne(entry);
                            } else if (entry?.url) {
                                if (typeof GM_openInTab === 'function') {
                                    GM_openInTab(entry.url, { active: false, insert: true });
                                } else {
                                    window.open(entry.url, '_blank', 'noopener,noreferrer');
                                }
                            }
                            verifyOptBtn.textContent = '↗ Opened Tab';
                            setTimeout(() => { verifyOptBtn.textContent = '🔍 Verify'; }, 1800);
                        },
                    });
                    cardButtons.push(verifyOptBtn);
                }

                cardButtons.push(el('button', {
                    type: 'button',
                    className: 'mds-btn',
                    textContent: '✕ Dismiss',
                    onClick: () => {
                        if (typeof onDismiss === 'function') onDismiss(entry);
                    },
                }));

                const card = el('div', { className: 'mds-card' }, [
                    el('div', { className: 'mds-card-head' }, [
                        el('span', { className: 'mds-rank', textContent: `#${idx + 1} ★${Math.round(entry.score || 0)}` }),
                        el('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, [
                            model.name ? el('span', { className: 'mds-tag', textContent: model.name }) : null,
                            el('span', { className: tierClass, textContent: formatEnum(entry.tier) }),
                        ]),
                    ]),
                    el('a', {
                        className: 'mds-link',
                        href: entry.url || '#',
                        target: '_blank',
                        rel: 'noopener noreferrer',
                        textContent: entry.title || model.name || `Listing ${entry.id}`,
                    }),
                    el('div', { className: 'mds-price-line' }, [
                        el('span', { className: 'mds-price', textContent: formatBaht(entry.price) }),
                        el('span', { className: 'mds-savings', textContent: savingsText }),
                    ]),
                    el('div', { className: 'mds-meta' }, [
                        specScore != null ? el('span', { textContent: `Spec: ${specScore}` }) : null,
                        locationText ? el('span', { textContent: `📍 ${locationText}` }) : null,
                        seller ? el('span', { textContent: `👤 ${seller}` }) : null,
                        cand.enriched ? el('span', { textContent: '✓ Verified' }) : null,
                    ]),
                    tagNodes.length > 0 ? el('div', { className: 'mds-tags' }, tagNodes) : null,
                    snippet ? el('div', { className: 'mds-snippet', textContent: snippet }) : null,
                    el('div', { className: 'mds-card-btns' }, cardButtons),
                    inquiryBox,
                ]);

                leftPane.appendChild(card);
            });
        }

        const mdPreview = el('textarea', {
            className: 'mds-md-preview',
            readOnly: true,
            value: generateTopMarkdown(sorted, { limit: 15 }),
        });

        const killedList = el('div', { className: 'mds-killed-list' });
        const killedSample = killed.slice(0, 40);
        if (killedSample.length === 0) {
            killedList.appendChild(el('div', {
                className: 'mds-killed-item',
                textContent: 'No filtered / rejected items in this run.',
            }));
        } else {
            for (const k of killedSample) {
                const reason = formatEnum(k.rejectReason || 'rejected');
                const priceText = k.price != null ? ` (${formatBaht(k.price)})` : '';
                killedList.appendChild(el('div', { className: 'mds-killed-item' }, [
                    el('span', { className: 'mds-killed-reason', textContent: `[${reason}] ` }),
                    el('span', { textContent: `${truncateText(k.title || k.id, 90)}${priceText}` }),
                ]));
            }
        }

        const rightPane = el('div', { className: 'mds-right' }, [
            el('div', { className: 'mds-section-title', textContent: 'Markdown Export Preview (Top 15)' }),
            mdPreview,
            el('div', { className: 'mds-section-title', textContent: `Killed Traps Audit (${killed.length} total, showing ${killedSample.length})` }),
            killedList,
        ]);

        const shell = el('div', { className: 'mds-shell' }, [
            topbar,
            el('div', { className: 'mds-split' }, [leftPane, rightPane]),
        ]);

        overlay.appendChild(shell);
    }

    function open(payload = {}) {
        ensureStyles();
        currentPayload = {
            ...currentPayload,
            ...payload,
        };

        const existing = document.getElementById(MODAL_ID);
        if (existing) existing.remove();

        overlay = el('div', {
            id: MODAL_ID,
            onClick: (e) => {
                if (e.target === overlay) close();
            },
        });
        overlay.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Escape') close();
        });

        renderContents();
        document.body.appendChild(overlay);
    }

    function update(payload = {}) {
        currentPayload = {
            ...currentPayload,
            ...payload,
        };
        if (overlay) {
            renderContents();
        }
    }

    return {
        open,
        update,
        close,
        isOpen: () => Boolean(overlay && document.getElementById(MODAL_ID)),
    };
}

exports.default = createModal;

  },
  "ui/panel.js": function (__require, exports, module) {
Object.defineProperty(exports, "createPanel", { enumerable: true, get: () => createPanel });
const { PROFILE_LIST, PROFILES, CUSTOM_TEMPLATES } = __require("profiles/index.js");
const { compileUserPattern, parseWeightedTargets } = __require("core/rules.js");

const PANEL_ID = 'mds-sniper-panel';
const STYLE_ID = 'mds-sniper-panel-style';

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
            if (v == null) continue;
            if (k === 'textContent') {
                node.textContent = String(v);
            } else if (k === 'className') {
                node.className = String(v);
            } else if (k === 'style' && typeof v === 'object') {
                Object.assign(node.style, v);
            } else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'readOnly') {
                node[k] = Boolean(v);
            } else if (k === 'value') {
                node.value = String(v);
            } else if (k.startsWith('on') && typeof v === 'function') {
                node.addEventListener(k.slice(2).toLowerCase(), v);
            } else {
                node.setAttribute(k, String(v));
            }
        }
    }
    const list = Array.isArray(children) ? children : [children];
    for (const child of list) {
        if (child == null || child === false) continue;
        if (typeof child === 'string' || typeof child === 'number') {
            node.appendChild(document.createTextNode(String(child)));
        } else {
            node.appendChild(child);
        }
    }
    return node;
}

function isolateKeyboardEvents(root) {
    const stopIfField = (e) => {
        const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
            e.stopPropagation();
        }
    };
    root.addEventListener('keydown', stopIfField, false);
    root.addEventListener('keyup', stopIfField, false);
    root.addEventListener('keypress', stopIfField, false);
}

function validatePatternIndicator(raw, multilineWeighted = false) {
    const text = String(raw || '').trim();
    if (!text) {
        return { ok: null, text: 'Optional' };
    }

    if (multilineWeighted) {
        const targets = parseWeightedTargets(text);
        const bad = targets.find((t) => t && t.error);
        if (bad) {
            return { ok: false, text: `Invalid: ${bad.error}` };
        }
        return { ok: true, text: `${targets.length} rule${targets.length === 1 ? '' : 's'} valid` };
    }

    const compiled = compileUserPattern(text);
    if (!compiled || compiled.error) {
        return { ok: false, text: compiled?.error || 'Invalid pattern' };
    }
    if (compiled.regex instanceof RegExp) {
        return { ok: true, text: `Valid (${compiled.terms?.length || 1})` };
    }
    return { ok: false, text: 'Invalid pattern' };
}

function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
#${PANEL_ID} {
  position: fixed;
  top: 72px;
  right: 16px;
  width: 344px;
  max-width: calc(100vw - 24px);
  max-height: calc(100vh - 88px);
  display: flex;
  flex-direction: column;
  z-index: 2147483640;
  background: rgba(15, 23, 42, 0.96);
  color: #e2e8f0;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 12px;
  box-shadow: 0 18px 42px rgba(2, 6, 23, 0.65);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12px;
  line-height: 1.4;
  box-sizing: border-box;
  backdrop-filter: blur(8px);
}
#${PANEL_ID} * {
  box-sizing: border-box;
}
#${PANEL_ID}.mds-hidden {
  display: none !important;
}
#${PANEL_ID} .mds-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 9px 11px;
  background: rgba(30, 41, 59, 0.95);
  border-bottom: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 12px 12px 0 0;
  cursor: grab;
  user-select: none;
}
#${PANEL_ID}.mds-minimized .mds-header {
  border-bottom: none;
  border-radius: 12px;
}
#${PANEL_ID} .mds-header:active {
  cursor: grabbing;
}
#${PANEL_ID} .mds-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
#${PANEL_ID} .mds-title {
  font-weight: 700;
  font-size: 12.5px;
  color: #f8fafc;
  white-space: nowrap;
}
#${PANEL_ID} .mds-badge {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.16);
  color: #7dd3fc;
  border: 1px solid rgba(56, 189, 248, 0.35);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
#${PANEL_ID} .mds-hdr-btns {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
#${PANEL_ID} .mds-hdr-btn {
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(51, 65, 85, 0.7);
  color: #e2e8f0;
  border-radius: 6px;
  padding: 3px 7px;
  font-size: 11px;
  cursor: pointer;
}
#${PANEL_ID} .mds-hdr-btn:hover {
  background: rgba(71, 85, 105, 0.9);
}
#${PANEL_ID} .mds-body {
  padding: 10px 11px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
#${PANEL_ID}.mds-minimized .mds-body {
  display: none;
}
#${PANEL_ID} .mds-label {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11px;
  color: #94a3b8;
  font-weight: 600;
}
#${PANEL_ID} .mds-input,
#${PANEL_ID} .mds-select,
#${PANEL_ID} .mds-textarea {
  width: 100%;
  background: rgba(15, 23, 42, 0.9);
  color: #f1f5f9;
  border: 1px solid rgba(148, 163, 184, 0.3);
  border-radius: 6px;
  padding: 5px 7px;
  font-size: 12px;
  font-family: inherit;
  outline: none;
}
#${PANEL_ID} .mds-textarea {
  min-height: 54px;
  resize: vertical;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
}
#${PANEL_ID} .mds-input:focus,
#${PANEL_ID} .mds-select:focus,
#${PANEL_ID} .mds-textarea:focus {
  border-color: #38bdf8;
}
#${PANEL_ID} .mds-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}
#${PANEL_ID} .mds-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
#${PANEL_ID} .mds-drawer-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(30, 41, 59, 0.8);
  color: #e2e8f0;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}
#${PANEL_ID} .mds-drawer {
  display: none;
  flex-direction: column;
  gap: 7px;
  padding: 8px;
  border-radius: 8px;
  background: rgba(2, 6, 23, 0.45);
  border: 1px solid rgba(148, 163, 184, 0.2);
}
#${PANEL_ID} .mds-drawer.mds-open {
  display: flex;
}
#${PANEL_ID} .mds-ind-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
#${PANEL_ID} .mds-ind {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
}
#${PANEL_ID} .mds-ind-ok {
  color: #4ade80;
  background: rgba(34, 197, 94, 0.14);
}
#${PANEL_ID} .mds-ind-bad {
  color: #f87171;
  background: rgba(239, 68, 68, 0.16);
}
#${PANEL_ID} .mds-ind-idle {
  color: #94a3b8;
  background: rgba(148, 163, 184, 0.12);
}
#${PANEL_ID} .mds-toggles {
  display: grid;
  grid-template-columns: 1fr;
  gap: 4px;
}
#${PANEL_ID} .mds-check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: #cbd5e1;
  cursor: pointer;
}
#${PANEL_ID} .mds-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
#${PANEL_ID} .mds-btn {
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 7px;
  padding: 7px 8px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  color: #f8fafc;
  background: rgba(51, 65, 85, 0.85);
  text-align: center;
}
#${PANEL_ID} .mds-btn:hover:not(:disabled) {
  background: rgba(71, 85, 105, 0.95);
}
#${PANEL_ID} .mds-btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}
#${PANEL_ID} .mds-btn-primary {
  background: linear-gradient(135deg, #0284c7, #2563eb);
  border-color: rgba(56, 189, 248, 0.5);
}
#${PANEL_ID} .mds-btn-primary:hover:not(:disabled) {
  background: linear-gradient(135deg, #0369a1, #1d4ed8);
}
#${PANEL_ID} .mds-btn-sm {
  padding: 4px 7px;
  font-size: 11px;
}
#${PANEL_ID} .mds-preset-row {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
#${PANEL_ID} .mds-status {
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(30, 41, 59, 0.75);
  border: 1px solid rgba(148, 163, 184, 0.18);
  font-size: 11px;
  color: #cbd5e1;
  word-break: break-word;
}
.mds-card-badge {
  position: relative;
  z-index: 2;
  margin-top: 4px;
  padding: 3px 6px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  line-height: 1.3;
  display: inline-block;
}
`;
    (document.head || document.documentElement).appendChild(style);
}

/**
 * Create and manage the floating Trusted-Types-safe control panel.
 *
 * @param {object} options
 */
function createPanel(options = {}) {
    const {
        state,
        adapter,
        saveState,
        onResetPool,
        onProfileChange,
        onStateChange,
        onStep1,
        onStep2,
        onStep3,
        onAutoRun,
        getCounts,
    } = options;

    let root = null;
    let currentAdapter = adapter;
    let currentPathname = typeof location !== 'undefined' ? location.pathname : '';
    let drawerOpen = false;
    let importOpen = false;
    let visible = true;
    let busy = false;
    let listenerRegistered = false;

    const refs = {};

    function persist() {
        if (typeof saveState === 'function') {
            saveState(state);
        }
    }

    function applyMinimizedUi() {
        if (!root) return;
        root.classList.toggle('mds-minimized', Boolean(state.minimized));
        if (refs.minBtn) {
            refs.minBtn.textContent = state.minimized ? '▢' : '—';
            refs.minBtn.setAttribute('title', state.minimized ? 'Expand panel' : 'Minimize panel');
        }
    }

    function updateIndicator(indNode, rawValue, multilineWeighted = false) {
        if (!indNode) return;
        const res = validatePatternIndicator(rawValue, multilineWeighted);
        indNode.textContent = res.text;
        indNode.className = 'mds-ind ' + (
            res.ok === true ? 'mds-ind-ok' : (res.ok === false ? 'mds-ind-bad' : 'mds-ind-idle')
        );
    }

    function populateTemplateSelect() {
        const sel = refs.templateSelect;
        if (!sel) return;
        sel.textContent = '';

        const tplGroup = el('optgroup', { label: 'Built-in Templates' });
        for (const tpl of Object.values(CUSTOM_TEMPLATES)) {
            tplGroup.appendChild(el('option', {
                value: `tpl:${tpl.id}`,
                textContent: tpl.name,
            }));
        }
        sel.appendChild(tplGroup);

        const saved = state.savedPresets && typeof state.savedPresets === 'object'
            ? Object.entries(state.savedPresets)
            : [];
        if (saved.length > 0) {
            const presetGroup = el('optgroup', { label: 'Saved Presets' });
            for (const [key, preset] of saved) {
                presetGroup.appendChild(el('option', {
                    value: `preset:${key}`,
                    textContent: preset?.name || key,
                }));
            }
            sel.appendChild(presetGroup);
        }

        const activeTpl = state.customRules?.templateId;
        if (activeTpl && state.savedPresets?.[activeTpl]) {
            sel.value = `preset:${activeTpl}`;
        } else if (activeTpl && CUSTOM_TEMPLATES[activeTpl]) {
            sel.value = `tpl:${activeTpl}`;
        }
    }

    function syncDrawerVisibility() {
        const isCustom = state.profileId === 'custom';
        if (refs.builtinRulesBox) {
            refs.builtinRulesBox.style.display = isCustom ? 'none' : 'flex';
        }
        if (refs.customRulesBox) {
            refs.customRulesBox.style.display = isCustom ? 'flex' : 'none';
        }
        if (refs.drawer) {
            refs.drawer.classList.toggle('mds-open', drawerOpen);
        }
        if (refs.drawerToggleBtn) {
            refs.drawerToggleBtn.textContent = `🎯 Regex & Rules ${drawerOpen ? '▾' : '▸'}`;
        }
    }

    function isPagedSite() {
        return currentAdapter?.paginationMode === 'paged';
    }

    function syncStep1Button() {
        const btn = refs.step1Btn;
        if (!btn) return;
        if (isPagedSite()) {
            const pages = Math.min(25, Math.max(1, Number(state.maxPages) || 5));
            btn.textContent = `1️⃣ Collect ${pages} Pages`;
        } else {
            const sec = Math.max(1, Number(state.scrollSec) || 25);
            btn.textContent = `1️⃣ Collect (${sec}s Scroll)`;
        }
    }

    function syncPaginationUi() {
        const paged = isPagedSite();
        if (refs.scrollOrPagesLabel) {
            refs.scrollOrPagesLabel.textContent = paged ? 'Pages' : 'Sec';
        }
        if (refs.scrollSec) {
            if (paged) {
                refs.scrollSec.min = '1';
                refs.scrollSec.max = '25';
                refs.scrollSec.value = String(Math.min(25, Math.max(1, Number(state.maxPages) || 5)));
            } else {
                refs.scrollSec.min = '1';
                refs.scrollSec.max = '300';
                refs.scrollSec.value = String(Math.max(1, Number(state.scrollSec) || 25));
            }
        }
        if (refs.autoCloseRow) {
            const showAutoClose = paged || Boolean(currentAdapter?.supportsOptionVerification);
            refs.autoCloseRow.style.display = showAutoClose ? 'flex' : 'none';
        }
        if (refs.autoSelectVariationRow) {
            refs.autoSelectVariationRow.style.display = currentAdapter?.supportsOptionVerification ? 'flex' : 'none';
        }
        syncStep1Button();
    }

    function syncStep2Button() {
        const btn = refs.step2Btn;
        if (!btn) return;
        const supportsFetch = Boolean(currentAdapter && currentAdapter.supportsBackgroundFetch);
        const supportsOptionVerify = Boolean(currentAdapter && currentAdapter.supportsOptionVerification);
        const isPdp = Boolean(
            currentAdapter &&
            typeof currentAdapter.isFeedPage === 'function' &&
            !currentAdapter.isFeedPage(currentPathname)
        );

        if (supportsFetch) {
            btn.disabled = busy;
            btn.textContent = '2️⃣ Verify Details';
        } else if (isPdp) {
            btn.disabled = busy;
            btn.textContent = '2️⃣ Read Active PDP';
        } else if (supportsOptionVerify) {
            btn.disabled = busy;
            btn.textContent = '2️⃣ Verify Options (Open 3 Tabs)';
        } else {
            btn.disabled = true;
            btn.textContent = '2️⃣ Verify Details (Passive on this site)';
        }
    }

    function syncFromState() {
        if (!root) return;
        if (refs.profileSelect) refs.profileSelect.value = state.profileId || 'smartphones';
        if (refs.minPrice) refs.minPrice.value = state.minPrice ?? '';
        if (refs.maxPrice) refs.maxPrice.value = state.maxPrice ?? '';
        if (refs.maxRead) refs.maxRead.value = state.maxDescReads ?? 120;
        if (refs.localZones) {
            refs.localZones.value = Array.isArray(state.localZones)
                ? state.localZones.join(', ')
                : (state.localZones || '');
        }
        if (refs.homeCity) refs.homeCity.value = state.homeCity || '';

        if (refs.extraInclude) {
            refs.extraInclude.value = state.extraInclude || '';
            updateIndicator(refs.extraIncludeInd, state.extraInclude, false);
        }
        if (refs.extraExclude) {
            refs.extraExclude.value = state.extraExclude || '';
            updateIndicator(refs.extraExcludeInd, state.extraExclude, false);
        }

        const cr = state.customRules || {};
        populateTemplateSelect();
        if (refs.customInclude) {
            refs.customInclude.value = cr.include || '';
            updateIndicator(refs.customIncludeInd, cr.include, true);
        }
        if (refs.customMustAlso) {
            refs.customMustAlso.value = cr.mustAlso || '';
            updateIndicator(refs.customMustAlsoInd, cr.mustAlso, false);
        }
        if (refs.customExcludeStrict) {
            refs.customExcludeStrict.value = cr.excludeStrict || '';
            updateIndicator(refs.customExcludeStrictInd, cr.excludeStrict, false);
        }
        if (refs.customExcludeDefects) {
            refs.customExcludeDefects.value = cr.excludeDefects || '';
            updateIndicator(refs.customExcludeDefectsInd, cr.excludeDefects, false);
        }
        if (refs.customBonus) {
            refs.customBonus.value = cr.bonus || '';
            updateIndicator(refs.customBonusInd, cr.bonus, false);
        }
        if (refs.customFairPrice) {
            refs.customFairPrice.value = cr.targetFairPrice ?? 0;
        }

        if (refs.safeOnly) refs.safeOnly.checked = Boolean(state.safeOnly);
        if (refs.allowImport) refs.allowImport.checked = Boolean(state.allowImport);
        if (refs.hideDupes) refs.hideDupes.checked = Boolean(state.hideDupes);
        if (refs.hideNonMatching) refs.hideNonMatching.checked = Boolean(state.hidePageNonMatches);
        if (refs.autoCloseTabs) refs.autoCloseTabs.checked = Boolean(state.autoCloseVerifiedTabs);
        if (refs.autoSelectVariation) {
            refs.autoSelectVariation.checked = state.autoSelectVariation !== false;
        }

        applyMinimizedUi();
        syncDrawerVisibility();
        syncPaginationUi();
        syncStep2Button();
    }

    function attachDrag(headerEl) {
        let dragging = false;
        let startX = 0;
        let startY = 0;
        let origLeft = 0;
        let origTop = 0;

        headerEl.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            if (e.target && e.target.closest('button')) return;
            dragging = true;
            const rect = root.getBoundingClientRect();
            startX = e.clientX;
            startY = e.clientY;
            origLeft = rect.left;
            origTop = rect.top;
            root.style.right = 'auto';
            root.style.left = `${origLeft}px`;
            root.style.top = `${origTop}px`;
            e.preventDefault();
        });

        window.addEventListener('mousemove', (e) => {
            if (!dragging || !root) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            const maxLeft = Math.max(0, window.innerWidth - root.offsetWidth);
            const maxTop = Math.max(0, window.innerHeight - 44);
            const nextLeft = Math.min(maxLeft, Math.max(0, origLeft + dx));
            const nextTop = Math.min(maxTop, Math.max(0, origTop + dy));
            root.style.left = `${nextLeft}px`;
            root.style.top = `${nextTop}px`;
        });

        window.addEventListener('mouseup', () => {
            dragging = false;
        });
    }

    function buildDom() {
        ensureStyles();
        const existing = document.getElementById(PANEL_ID);
        if (existing) existing.remove();

        refs.adapterBadge = el('span', {
            className: 'mds-badge',
            textContent: currentAdapter?.badge || currentAdapter?.name || 'Marketplace',
        });

        refs.resetBtn = el('button', {
            type: 'button',
            className: 'mds-hdr-btn',
            textContent: 'Reset Pool',
            onClick: () => {
                if (typeof onResetPool === 'function') onResetPool();
            },
        });

        refs.minBtn = el('button', {
            type: 'button',
            className: 'mds-hdr-btn',
            textContent: state.minimized ? '▢' : '—',
            onClick: () => {
                state.minimized = !state.minimized;
                applyMinimizedUi();
                persist();
            },
        });

        const header = el('div', { className: 'mds-header' }, [
            el('div', { className: 'mds-title-wrap' }, [
                el('span', { className: 'mds-title', textContent: '🎯 Deal Sniper' }),
                refs.adapterBadge,
            ]),
            el('div', { className: 'mds-hdr-btns' }, [refs.resetBtn, refs.minBtn]),
        ]);

        // Profile selector
        refs.profileSelect = el('select', {
            className: 'mds-select',
            onChange: (e) => {
                const nextId = e.target.value;
                state.profileId = nextId;
                state.activeProfile = nextId;
                const prof = PROFILES[nextId];
                if (!state.customBudget && prof && prof.defaultBudget) {
                    state.minPrice = prof.defaultBudget.minPrice;
                    state.maxPrice = prof.defaultBudget.maxPrice;
                }
                persist();
                syncFromState();
                if (typeof onProfileChange === 'function') onProfileChange(nextId);
            },
        }, PROFILE_LIST.map((p) => el('option', {
            value: p.id,
            textContent: p.name,
        })));

        // Config row
        refs.minPrice = el('input', {
            type: 'number',
            className: 'mds-input',
            min: '0',
            onInput: (e) => {
                const n = Number(e.target.value);
                state.minPrice = Number.isFinite(n) && n >= 0 ? n : 0;
                state.customBudget = true;
                persist();
                if (typeof onStateChange === 'function') onStateChange('budget');
            },
        });
        refs.maxPrice = el('input', {
            type: 'number',
            className: 'mds-input',
            min: '0',
            onInput: (e) => {
                const n = Number(e.target.value);
                state.maxPrice = Number.isFinite(n) && n >= 0 ? n : 0;
                state.customBudget = true;
                persist();
                if (typeof onStateChange === 'function') onStateChange('budget');
            },
        });
        refs.scrollOrPagesLabel = el('span', {
            textContent: isPagedSite() ? 'Pages' : 'Sec',
        });
        refs.scrollSec = el('input', {
            type: 'number',
            className: 'mds-input',
            min: '1',
            max: isPagedSite() ? '25' : '300',
            onInput: (e) => {
                const n = Number(e.target.value);
                if (isPagedSite()) {
                    state.maxPages = Number.isFinite(n) && n >= 1 ? Math.min(25, Math.round(n)) : 5;
                } else {
                    state.scrollSec = Number.isFinite(n) && n >= 1 ? Math.round(n) : 25;
                }
                syncStep1Button();
                persist();
            },
        });
        refs.maxRead = el('input', {
            type: 'number',
            className: 'mds-input',
            min: '1',
            max: '500',
            onInput: (e) => {
                const n = Number(e.target.value);
                state.maxDescReads = Number.isFinite(n) && n >= 1 ? Math.round(n) : 120;
                persist();
            },
        });

        const configRow = el('div', { className: 'mds-grid-4' }, [
            el('label', { className: 'mds-label' }, ['Min ฿', refs.minPrice]),
            el('label', { className: 'mds-label' }, ['Max ฿', refs.maxPrice]),
            el('label', { className: 'mds-label' }, [refs.scrollOrPagesLabel, refs.scrollSec]),
            el('label', { className: 'mds-label' }, ['MaxRead', refs.maxRead]),
        ]);

        // Location row
        refs.localZones = el('input', {
            type: 'text',
            className: 'mds-input',
            placeholder: 'e.g. Bangkok, Nonthaburi',
            onInput: (e) => {
                state.localZones = e.target.value;
                persist();
                if (typeof onStateChange === 'function') onStateChange('localZones');
            },
        });
        refs.homeCity = el('input', {
            type: 'text',
            className: 'mds-input',
            placeholder: 'e.g. Chiang Mai',
            onInput: (e) => {
                state.homeCity = e.target.value;
                persist();
            },
        });

        const locationRow = el('div', { className: 'mds-grid-2' }, [
            el('label', { className: 'mds-label' }, ['Local Zones', refs.localZones]),
            el('label', { className: 'mds-label' }, ['Home City', refs.homeCity]),
        ]);

        // Collapsible Regex & Rules drawer
        refs.drawerToggleBtn = el('button', {
            type: 'button',
            className: 'mds-drawer-toggle',
            textContent: '🎯 Regex & Rules ▸',
            onClick: () => {
                drawerOpen = !drawerOpen;
                syncDrawerVisibility();
            },
        });

        // Built-in quick overrides
        refs.extraIncludeInd = el('span', { className: 'mds-ind mds-ind-idle', textContent: 'Optional' });
        refs.extraInclude = el('input', {
            type: 'text',
            className: 'mds-input',
            placeholder: 'e.g. 512gb, sealed, /256\\s*g/i',
            onInput: (e) => {
                state.extraInclude = e.target.value;
                updateIndicator(refs.extraIncludeInd, state.extraInclude, false);
                persist();
                if (typeof onStateChange === 'function') onStateChange('rules');
            },
        });

        refs.extraExcludeInd = el('span', { className: 'mds-ind mds-ind-idle', textContent: 'Optional' });
        refs.extraExclude = el('input', {
            type: 'text',
            className: 'mds-input',
            placeholder: 'e.g. demo, scratched, 128gb',
            onInput: (e) => {
                state.extraExclude = e.target.value;
                updateIndicator(refs.extraExcludeInd, state.extraExclude, false);
                persist();
                if (typeof onStateChange === 'function') onStateChange('rules');
            },
        });

        refs.builtinRulesBox = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } }, [
            el('div', { className: 'mds-label' }, [
                el('div', { className: 'mds-ind-row' }, [
                    el('span', { textContent: 'Extra Include (regex or keywords)' }),
                    refs.extraIncludeInd,
                ]),
                refs.extraInclude,
            ]),
            el('div', { className: 'mds-label' }, [
                el('div', { className: 'mds-ind-row' }, [
                    el('span', { textContent: 'Extra Exclude (regex or keywords)' }),
                    refs.extraExcludeInd,
                ]),
                refs.extraExclude,
            ]),
        ]);

        // Custom rules editor
        refs.templateSelect = el('select', {
            className: 'mds-select',
            onChange: (e) => {
                const val = e.target.value;
                let source = null;
                let id = '';
                if (val.startsWith('tpl:')) {
                    id = val.slice(4);
                    source = CUSTOM_TEMPLATES[id];
                } else if (val.startsWith('preset:')) {
                    id = val.slice(7);
                    source = state.savedPresets?.[id];
                }
                if (!source) return;
                state.customRules = {
                    templateId: id,
                    include: source.include || '',
                    mustAlso: source.mustAlso || '',
                    excludeStrict: source.excludeStrict || '',
                    excludeDefects: source.excludeDefects || '',
                    bonus: source.bonus || '',
                    warn: source.warn || '',
                    targetFairPrice: Number(source.targetFairPrice) || 0,
                    minCleanRatio: Number(source.minCleanRatio) || 0.5,
                };
                if (!state.customBudget && source.defaultBudget) {
                    state.minPrice = source.defaultBudget.minPrice;
                    state.maxPrice = source.defaultBudget.maxPrice;
                }
                persist();
                syncFromState();
                if (typeof onStateChange === 'function') onStateChange('rules');
            },
        });

        const makeCustomField = (labelText, key, multiline = false, weighted = false, placeholder = '') => {
            const ind = el('span', { className: 'mds-ind mds-ind-idle', textContent: 'Optional' });
            const input = el(multiline ? 'textarea' : 'input', {
                ...(multiline ? {} : { type: 'text' }),
                className: multiline ? 'mds-textarea' : 'mds-input',
                placeholder,
                onInput: (e) => {
                    state.customRules = state.customRules || {};
                    state.customRules[key] = e.target.value;
                    updateIndicator(ind, e.target.value, weighted);
                    persist();
                    if (typeof onStateChange === 'function') onStateChange('rules');
                },
            });
            const wrap = el('div', { className: 'mds-label' }, [
                el('div', { className: 'mds-ind-row' }, [
                    el('span', { textContent: labelText }),
                    ind,
                ]),
                input,
            ]);
            return { wrap, input, ind };
        };

        const fInclude = makeCustomField(
            'Include (keywords, regex, or pattern => price)',
            'include',
            true,
            true,
            'rtx\\s*3060.*12\\s*g => 6800'
        );
        refs.customInclude = fInclude.input;
        refs.customIncludeInd = fInclude.ind;

        const fMust = makeCustomField('Must Also Have (AND)', 'mustAlso', false, false, 'e.g. 32gb, 64gb');
        refs.customMustAlso = fMust.input;
        refs.customMustAlsoInd = fMust.ind;

        const fStrict = makeCustomField('Strict Exclude', 'excludeStrict', false, false, 'e.g. 8gb, box only');
        refs.customExcludeStrict = fStrict.input;
        refs.customExcludeStrictInd = fStrict.ind;

        const fDefects = makeCustomField('Defect Exclude (Negation-aware)', 'excludeDefects', false, false, 'e.g. artifact, broken');
        refs.customExcludeDefects = fDefects.input;
        refs.customExcludeDefectsInd = fDefects.ind;

        const fBonus = makeCustomField('Bonus Keywords', 'bonus', false, false, 'e.g. synnex, warranty, ครบกล่อง');
        refs.customBonus = fBonus.input;
        refs.customBonusInd = fBonus.ind;

        refs.customFairPrice = el('input', {
            type: 'number',
            className: 'mds-input',
            min: '0',
            onInput: (e) => {
                state.customRules = state.customRules || {};
                const n = Number(e.target.value);
                state.customRules.targetFairPrice = Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
                persist();
                if (typeof onStateChange === 'function') onStateChange('rules');
            },
        });

        refs.presetNameInput = el('input', {
            type: 'text',
            className: 'mds-input',
            placeholder: 'Preset name...',
        });

        refs.importJsonArea = el('textarea', {
            className: 'mds-textarea',
            placeholder: 'Paste exported customRules JSON here...',
        });
        refs.importBox = el('div', {
            style: { display: 'none', flexDirection: 'column', gap: '4px' },
        }, [
            refs.importJsonArea,
            el('button', {
                type: 'button',
                className: 'mds-btn mds-btn-sm mds-btn-primary',
                textContent: 'Apply Imported JSON',
                onClick: () => {
                    try {
                        const parsed = JSON.parse(refs.importJsonArea.value || '{}');
                        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                            throw new Error('JSON must be an object');
                        }
                        state.customRules = {
                            ...(state.customRules || {}),
                            ...parsed,
                        };
                        importOpen = false;
                        refs.importBox.style.display = 'none';
                        persist();
                        syncFromState();
                        setStatus('Imported custom rules JSON.');
                        if (typeof onStateChange === 'function') onStateChange('rules');
                    } catch (err) {
                        setStatus(`Import error: ${err?.message || 'Invalid JSON'}`);
                    }
                },
            }),
        ]);

        const presetActions = el('div', { className: 'mds-preset-row' }, [
            el('button', {
                type: 'button',
                className: 'mds-btn mds-btn-sm',
                textContent: 'Save Preset',
                onClick: () => {
                    const rawName = (refs.presetNameInput.value || '').trim() ||
                        `Preset ${Object.keys(state.savedPresets || {}).length + 1}`;
                    const key = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') ||
                        `preset_${Date.now()}`;
                    state.savedPresets = state.savedPresets || {};
                    state.savedPresets[key] = {
                        ...(state.customRules || {}),
                        name: rawName,
                        defaultBudget: { minPrice: state.minPrice, maxPrice: state.maxPrice },
                    };
                    state.customRules = { ...(state.customRules || {}), templateId: key };
                    refs.presetNameInput.value = '';
                    persist();
                    populateTemplateSelect();
                    setStatus(`Saved preset "${rawName}".`);
                },
            }),
            el('button', {
                type: 'button',
                className: 'mds-btn mds-btn-sm',
                textContent: 'Export JSON',
                onClick: async () => {
                    const json = JSON.stringify(state.customRules || {}, null, 2);
                    try {
                        if (navigator.clipboard && navigator.clipboard.writeText) {
                            await navigator.clipboard.writeText(json);
                            setStatus('Copied custom rules JSON to clipboard.');
                            return;
                        }
                    } catch {
                        // Fall through to inline view
                    }
                    importOpen = true;
                    refs.importBox.style.display = 'flex';
                    refs.importJsonArea.value = json;
                    setStatus('Exported JSON shown below (clipboard unavailable).');
                },
            }),
            el('button', {
                type: 'button',
                className: 'mds-btn mds-btn-sm',
                textContent: 'Import JSON',
                onClick: () => {
                    importOpen = !importOpen;
                    refs.importBox.style.display = importOpen ? 'flex' : 'none';
                },
            }),
        ]);

        refs.customRulesBox = el('div', { style: { display: 'none', flexDirection: 'column', gap: '6px' } }, [
            el('label', { className: 'mds-label' }, ['Template / Saved Preset', refs.templateSelect]),
            fInclude.wrap,
            fMust.wrap,
            fStrict.wrap,
            fDefects.wrap,
            fBonus.wrap,
            el('label', { className: 'mds-label' }, ['Fair ฿ (0 = Auto Median)', refs.customFairPrice]),
            refs.presetNameInput,
            presetActions,
            refs.importBox,
        ]);

        refs.drawer = el('div', { className: 'mds-drawer' }, [
            refs.builtinRulesBox,
            refs.customRulesBox,
        ]);

        // Toggles
        const makeToggle = (labelText, stateKey, onToggle) => {
            const cb = el('input', {
                type: 'checkbox',
                checked: Boolean(state[stateKey]),
                onChange: (e) => {
                    state[stateKey] = Boolean(e.target.checked);
                    persist();
                    if (typeof onToggle === 'function') onToggle(state[stateKey]);
                    if (typeof onStateChange === 'function') onStateChange(stateKey);
                },
            });
            return {
                cb,
                row: el('label', { className: 'mds-check' }, [cb, labelText]),
            };
        };

        const tSafe = makeToggle('Safe only (Local / Mall / Shop+COD)', 'safeOnly');
        const tImport = makeToggle('Allow Import / CN ROM', 'allowImport');
        const tDupes = makeToggle('Auto-hide duplicates', 'hideDupes');
        const tHide = makeToggle('Hide non-matching cards on page', 'hidePageNonMatches', () => {
            state.hidePageNonMatchesExplicit = true;
            persist();
        });
        const tAutoClose = makeToggle('Auto-close verified tabs', 'autoCloseVerifiedTabs');
        const tAutoSelect = makeToggle('Auto-select best option on product page', 'autoSelectVariation');
        tAutoSelect.cb.checked = state.autoSelectVariation !== false;
        refs.safeOnly = tSafe.cb;
        refs.allowImport = tImport.cb;
        refs.hideDupes = tDupes.cb;
        refs.hideNonMatching = tHide.cb;
        refs.autoCloseTabs = tAutoClose.cb;
        refs.autoCloseRow = tAutoClose.row;
        refs.autoSelectVariation = tAutoSelect.cb;
        refs.autoSelectVariationRow = tAutoSelect.row;

        const togglesWrap = el('div', { className: 'mds-toggles' }, [
            tSafe.row,
            tImport.row,
            tDupes.row,
            tHide.row,
            tAutoClose.row,
            tAutoSelect.row,
        ]);

        // Pipeline buttons
        refs.step1Btn = el('button', {
            type: 'button',
            className: 'mds-btn',
            textContent: '1️⃣ Collect Items',
            onClick: () => { if (typeof onStep1 === 'function') onStep1(); },
        });
        refs.step2Btn = el('button', {
            type: 'button',
            className: 'mds-btn',
            textContent: '2️⃣ Verify Details',
            onClick: () => { if (typeof onStep2 === 'function') onStep2(); },
        });
        refs.step3Btn = el('button', {
            type: 'button',
            className: 'mds-btn',
            textContent: '3️⃣ Rank Best Deals',
            onClick: () => { if (typeof onStep3 === 'function') onStep3(); },
        });
        refs.autoRunBtn = el('button', {
            type: 'button',
            className: 'mds-btn mds-btn-primary',
            textContent: '🚀 Auto-Run All',
            onClick: () => { if (typeof onAutoRun === 'function') onAutoRun(); },
        });

        const actions = el('div', { className: 'mds-actions' }, [
            refs.step1Btn,
            refs.step2Btn,
            refs.step3Btn,
            refs.autoRunBtn,
        ]);

        refs.statusLine = el('div', {
            className: 'mds-status',
            textContent: 'Ready. Pool: 0 | Verified: 0 | Matches: 0',
        });

        const body = el('div', { className: 'mds-body' }, [
            el('label', { className: 'mds-label' }, ['Profile', refs.profileSelect]),
            configRow,
            locationRow,
            refs.drawerToggleBtn,
            refs.drawer,
            togglesWrap,
            actions,
            refs.statusLine,
        ]);

        root = el('div', { id: PANEL_ID }, [header, body]);
        isolateKeyboardEvents(root);
        attachDrag(header);
        document.body.appendChild(root);
        syncFromState();
        setVisible(visible);
    }

    function setStatus(text) {
        if (refs.statusLine) {
            refs.statusLine.textContent = String(text || '');
        }
    }

    function updateStats({ pool = 0, verified = 0, matches = 0, note = '' } = {}) {
        const suffix = note ? ` — ${note}` : '';
        setStatus(`Pool: ${pool} | Verified: ${verified} | Matches: ${matches}${suffix}`);
    }

    function setBusy(isBusy) {
        busy = Boolean(isBusy);
        if (refs.step1Btn) refs.step1Btn.disabled = busy;
        if (refs.step3Btn) refs.step3Btn.disabled = busy;
        if (refs.autoRunBtn) refs.autoRunBtn.disabled = busy;
        syncStep2Button();
    }

    function setVisible(nextVisible) {
        visible = Boolean(nextVisible);
        if (root) {
            root.classList.toggle('mds-hidden', !visible);
        }
    }

    function updateAdapterContext(nextAdapter, pathname = '') {
        if (nextAdapter) currentAdapter = nextAdapter;
        currentPathname = pathname;
        if (refs.adapterBadge) {
            refs.adapterBadge.textContent = currentAdapter?.badge || currentAdapter?.name || 'Marketplace';
        }
        syncPaginationUi();
        syncStep2Button();
    }

    function registerExtensionMessaging() {
        if (listenerRegistered) return;
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
            listenerRegistered = true;
            chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
                if (!msg || typeof msg !== 'object') return false;
                if (msg.type === 'TOGGLE_PANEL') {
                    if (!visible) {
                        setVisible(true);
                        state.minimized = false;
                    } else {
                        state.minimized = !state.minimized;
                    }
                    applyMinimizedUi();
                    persist();
                    sendResponse({
                        ok: true,
                        visible,
                        minimized: Boolean(state.minimized),
                    });
                    return true;
                }
                if (msg.type === 'GET_STATUS') {
                    const counts = typeof getCounts === 'function' ? getCounts() : {};
                    sendResponse({
                        ok: true,
                        active: Boolean(currentAdapter && currentAdapter.isActivePage(currentPathname)),
                        adapter: currentAdapter?.badge || currentAdapter?.name || null,
                        profileId: state.profileId,
                        visible,
                        minimized: Boolean(state.minimized),
                        ...counts,
                    });
                    return true;
                }
                return false;
            });
        }
    }

    function mount() {
        if (!document.body) return;
        if (!document.getElementById(PANEL_ID)) {
            buildDom();
        }
        registerExtensionMessaging();
    }

    function unmount() {
        const node = document.getElementById(PANEL_ID);
        if (node) node.remove();
        root = null;
    }

    return {
        mount,
        unmount,
        syncFromState,
        updateStats,
        updateAdapterContext,
        setBusy,
        setStatus,
        setVisible,
        isVisible: () => visible,
        getElement: () => root,
    };
}

exports.default = createPanel;

  }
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
