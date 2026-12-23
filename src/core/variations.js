/**
 * SKU / variation price resolution for multi-option marketplace listings
 * (e.g., Shopee/Lazada "bait card" listings where the hero image/title shows
 * a flagship model while the cheapest option is a lower-tier model or accessory).
 */

import { normalizeText, hasUnnegatedPattern } from './text.js';
import { compileUserPattern } from './rules.js';
import { matchCatalogItem } from './matcher.js';

export const COMPETING_GPU_RE =
  /(?<![a-z0-9])(?:(?:(?:gt|gtx|rtx|rx)\s*)?(?:1060|1070|1080|1650|1660|2060|2070|2080|3050|3060|3070|3080|3090|4060|4070|4080|4090|5060|5070|5080|5090|6600|6650|6700|6750|6800|6900|7600|7700|7800|7900|9070)(?:\s*(?:ti|super|xt|xtx|gre))?|arc\s*[ab]\d{3})(?![a-z0-9])/i;

const GPU_MODEL_TOKEN_RE =
  /(?<![a-z0-9])(?:(gt|gtx|rtx|rx)\s*)?(1060|1070|1080|1650|1660|2060|2070|2080|3050|3060|3070|3080|3090|4060|4070|4080|4090|5060|5070|5080|5090|6600|6650|6700|6750|6800|6900|7600|7700|7800|7900|9070)(?:\s*(ti\s*super|ti|super|xtx|xt|gre))?(?![a-z0-9])/i;

export const ACCESSORY_OPTION_RE =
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
export function resolveMatchingVariations(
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
