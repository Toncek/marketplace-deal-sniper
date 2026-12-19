import { detectAdapter } from './adapters/index.js';
import { getProfile, PROFILES } from './profiles/index.js';
import {
    loadState,
    saveState,
    loadEnrichCache,
    saveEnrichCache,
    hydrateFromExtensionStorage,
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
import { createPanel } from './ui/panel.js';
import { createModal } from './ui/modal.js';

const BADGE_CLASS = 'mds-card-badge';

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function jitterMs(min = 420, max = 680) {
    return min + Math.floor(Math.random() * (max - min + 1));
}

function buildEffectiveProfile(state) {
    const base = getProfile(state.profileId, state);
    if (!base || state.profileId === 'custom') return base;

    const incRaw = String(state.extraInclude || '').trim();
    const excRaw = String(state.extraExclude || '').trim();
    if (!incRaw && !excRaw) return base;

    const copy = {
        ...base,
        rejectionRules: Array.isArray(base.rejectionRules) ? [...base.rejectionRules] : [],
        models: Array.isArray(base.models) ? [...base.models] : undefined,
        catalog: Array.isArray(base.catalog) ? [...base.catalog] : undefined,
    };

    if (excRaw) {
        const compiledExc = compileUserPattern(excRaw);
        if (compiledExc && compiledExc.regex) {
            copy.rejectionRules.push({ reason: 'extra-exclude', re: compiledExc.regex });
        }
    }

    if (incRaw) {
        const compiledInc = compileUserPattern(incRaw);
        if (compiledInc && compiledInc.regex) {
            const extraItem = {
                id: 'extra_include_override',
                name: incRaw,
                tier: 1,
                specScore: 75,
                fairPrice: null,
                patterns: [compiledInc.regex],
            };
            if (Array.isArray(copy.models)) copy.models.push(extraItem);
            else if (Array.isArray(copy.catalog)) copy.catalog.push(extraItem);
            else copy.catalog = [extraItem];
        }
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
            badge.textContent = `★${Math.round(match.score || 0)} ${match.tier}${disc}`;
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

export function initMarketplaceDealSniper() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;

    const adapter = detectAdapter(window.location.hostname);
    if (!adapter) return null;

    if (window.__mdsSniperBootstrapped) return window.__mdsSniperBootstrapped;

    let state = loadState();
    let enrichCache = loadEnrichCache();
    const collectedPool = new Map();
    let hasRunStep3 = false;
    let lastMatches = [];
    let lastKilled = [];
    let stopSignal = false;
    let lastHref = window.location.href;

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
        panel.updateStats({ ...getCounts(), note });
    }

    async function runStep1Collect() {
        if (!adapter.isActivePage(window.location.pathname)) return;
        stopSignal = false;
        panel.setBusy(true);
        const totalSec = Math.max(1, Number(state.scrollSec) || 25);
        const target = adapter.getScrollTarget(document, window);

        try {
            adapter.harvestVisibleCards(collectedPool, document);
            if (typeof adapter.isFeedPage === 'function' && !adapter.isFeedPage(window.location.pathname)) {
                if (typeof adapter.parseCurrentPdp === 'function') {
                    const pdp = adapter.parseCurrentPdp(document);
                    if (pdp && pdp.id) {
                        collectedPool.set(pdp.id, {
                            id: pdp.id,
                            url: pdp.url,
                            title: pdp.title || `Listing ${pdp.id}`,
                            price: pdp.price || 'N/A',
                            priceValue: pdp.priceAmount ?? null,
                            location: pdp.location || '',
                            description: pdp.description || '',
                            orderSeen: collectedPool.size,
                        });
                        enrichCache[pdp.id] = { ...pdp, cachedAt: Date.now() };
                        saveEnrichCache(enrichCache);
                    }
                }
                refreshPanelCounts('Harvested active PDP');
                return;
            }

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
            refreshPanelCounts('Collect complete');
        } finally {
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

    async function runStep2Verify() {
        stopSignal = false;
        panel.setBusy(true);
        const profile = buildEffectiveProfile(state);

        try {
            if (!adapter.supportsBackgroundFetch) {
                adapter.harvestVisibleCards(collectedPool, document);
                if (
                    typeof adapter.parseCurrentPdp === 'function' &&
                    typeof adapter.isFeedPage === 'function' &&
                    !adapter.isFeedPage(window.location.pathname)
                ) {
                    const pdp = adapter.parseCurrentPdp(document);
                    if (pdp && pdp.id) {
                        collectedPool.set(pdp.id, {
                            ...(collectedPool.get(pdp.id) || {}),
                            id: pdp.id,
                            url: pdp.url,
                            title: pdp.title || `Listing ${pdp.id}`,
                            price: pdp.price || 'N/A',
                            priceValue: pdp.priceAmount ?? null,
                            location: pdp.location || '',
                            description: pdp.description || '',
                        });
                        enrichCache[pdp.id] = { ...pdp, cachedAt: Date.now() };
                        saveEnrichCache(enrichCache);
                        refreshPanelCounts('Parsed active PDP');
                        return;
                    }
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
        const profile = buildEffectiveProfile(state);
        const snaps = Array.from(collectedPool.values());

        const result = typeof scorerModule.evaluatePool === 'function'
            ? scorerModule.evaluatePool(snaps, enrichCache, profile, state, adapter)
            : evaluatePoolFallback(snaps, enrichCache, profile, state, adapter);

        const matches = Array.isArray(result?.matches)
            ? result.matches
            : (Array.isArray(result) ? result.filter((e) => !e.rejected) : []);
        const killed = Array.isArray(result?.killed)
            ? result.killed
            : (Array.isArray(result) ? result.filter((e) => e.rejected) : []);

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
            state = saveState(s);
        },
        getCounts,
        onResetPool: () => {
            stopSignal = true;
            collectedPool.clear();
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
            state = saveState(s);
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
                    state = saveState(state);
                }
            }
            if (hasRunStep3) runStep3Evaluate(true);
        },
        onVerifyOne: async (entry) => {
            if (!adapter.supportsBackgroundFetch || !entry?.id) return;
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

    function handleRouteChange() {
        if (window.location.href === lastHref) return;
        lastHref = window.location.href;
        stopSignal = true;
        syncRouteState();
    }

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
            if (added > 0) refreshPanelCounts();
        }, 450);
    }, { passive: true });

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

    // Hydrate from extension storage if available, then mount
    hydrateFromExtensionStorage(({ state: hydratedState, enrichCache: hydratedCache }) => {
        if (hydratedState) state = hydratedState;
        if (hydratedCache) enrichCache = hydratedCache;
        if (!state.profileId || (!PROFILES[state.profileId] && state.profileId !== 'custom')) {
            state.profileId = 'smartphones';
        }
        syncRouteState();
        panel.syncFromState();
        refreshPanelCounts();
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
