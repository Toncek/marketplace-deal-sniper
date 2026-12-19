/**
 * Catalog item matcher with earliest-position matching, same-span tier tie-breaking,
 * fuzzy adjacent brand matching, exclude-context guards, and ambiguous variant hooks.
 */

import {
  normalizeText,
  stripHashtagFooter,
  stripComparisonClauses,
  levenshtein1,
  isNegatedAt,
  hasUnnegatedPattern,
} from './text.js';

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
export function matchCatalogItem(rawText, profile) {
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
