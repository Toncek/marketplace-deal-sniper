/**
 * Deal scoring, rejection filtering, classification, deduplication,
 * background-fetch prioritization, dynamic market-median pool evaluation,
 * and Markdown reporting.
 */

import {
  B_L,
  B_R,
  normalizeText,
  hasUnnegatedPattern,
  formatEnum,
} from './text.js';
import { resolveEffectivePrice, isPlaceholderPrice } from './pricing.js';
import { matchCatalogItem } from './matcher.js';
import { compileUserPattern, computeTrimmedMedian } from './rules.js';
import { resolveMatchingVariations } from './variations.js';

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
export function buildLocalZoneRegex(localZones) {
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
export function findCommonRejection(candidate, profile = {}, state = {}) {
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
export function classifyCandidate(candidateOrMetrics, match, priceInfo, context = {}) {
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
export function estimatePrelimPriority(snap, profile = {}, state = {}) {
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
export function evaluateCandidate(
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
export function sortEvaluated(items, sortMode = 'score_desc') {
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
export function dedupeEvaluated(items) {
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
export function evaluatePool(snaps, enrichCache, profile = {}, state = {}, adapterCapabilities = {}) {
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
export function generateTopMarkdown(items, options = {}) {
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
