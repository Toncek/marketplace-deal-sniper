import { detectAdapter } from './adapters/index.js';
import { getProfile, PROFILES } from './profiles/index.js';
import {
    loadState,
    saveState,
    loadEnrichCache,
    saveEnrichCache,
    hydrateFromExtensionStorage,
    watchEnrichCache,
    loadPoolSnapshot,
    savePoolSnapshot,
} from './core/storage.js';
import {
    evaluateCandidate,
    estimatePrelimPriority,
    classifyCandidate,
    sortEvaluated,
    dedupeEvaluated,
} from './core/scorer.js';
import * as scorerModule from './core/scorer.js';
import { matchCatalogItem } from './core/matcher.js';
import { resolveEffectivePrice } from './core/pricing.js';
import { compileUserPattern, computeTrimmedMedian } from './core/rules.js';
import { formatEnum } from './core/text.js';
import { createPanel } from './ui/panel.js';
import { createModal } from './ui/modal.js';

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

export function initMarketplaceDealSniper() {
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

export default initMarketplaceDealSniper;
