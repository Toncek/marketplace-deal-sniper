import {
    decodeHtmlEntities,
    extractMetaContent,
    formatEnum,
    safeJsonStringUnescape,
} from '../core/text.js';
import {
    PRICE_LINE_RE,
    parsePriceNumber,
} from '../core/pricing.js';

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

export const facebookMarketplaceAdapter = {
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
