import {
    decodeHtmlEntities,
    extractMetaContent,
    normalizeText,
} from '../core/text.js';
import {
    PRICE_LINE_RE,
    parsePriceNumber,
    parsePriceRange,
} from '../core/pricing.js';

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

export const genericClassifiedsAdapter = {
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
