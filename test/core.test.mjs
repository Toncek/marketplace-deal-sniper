import test from 'node:test';
import assert from 'node:assert/strict';

import {
  wb,
  normalizeText,
  isNegatedAt,
  hasUnnegatedPattern,
} from '../src/core/text.js';
import {
  parsePriceRange,
  resolveEffectivePrice,
  isPlaceholderPrice,
} from '../src/core/pricing.js';
import { matchCatalogItem } from '../src/core/matcher.js';
import {
  evaluateCandidate,
  dedupeEvaluated,
  sortEvaluated,
  generateTopMarkdown,
} from '../src/core/scorer.js';
import {
  CACHE_TTL_MS,
  getDefaultState,
  loadState,
  saveState,
  loadEnrichCache,
  saveEnrichCache,
} from '../src/core/storage.js';
import { smartphonesProfile } from '../src/profiles/smartphones.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getValue: (key, def = null) => (store.has(key) ? store.get(key) : def),
    setValue: (key, val) => {
      store.set(key, val);
    },
  };
}

test('text.js: wb handles Thai word boundaries and prevents ASCII substring collisions', () => {
  const oneplusRe = wb('(?:one\\s*plus|1\\+|วันพลัส)\\s*13(?!\\s*(?:r|s|t|pro|\\d))');
  const s25uRe = wb('(?:samsung|ซัมซุง)\\s*s\\s*25\\s*อัลตร้า');
  const mi15Re = wb('(?:xiaomi|เสี่ยวหมี่)\\s*15(?!\\s*(?:t|ultra|pro|\\d))');

  assert.equal(oneplusRe.test('ขายวันพลัส 13สภาพดี 256GB'), true);
  assert.equal(s25uRe.test('ซัมซุง s25 อัลตร้าศูนย์ไทย'), true);
  assert.equal(mi15Re.test('ส่งต่อเสี่ยวหมี่15สีดำ'), true);

  // Must not match ASCII neighbor expansions
  assert.equal(oneplusRe.test('วันพลัส 130'), false);
  assert.equal(mi15Re.test('เสี่ยวหมี่15a'), false);

  // normalizeText preserves Thai Sara Am (ำ) after NFKC
  assert.equal(normalizeText('  ซัมซุง  Ｓ２５  สีดำ  '), 'ซัมซุง s25 สีดำ');
});

test('text.js + scorer.js: clause-aware negation keeps clean negated phrasing and rejects real defects', () => {
  assert.equal(hasUnnegatedPattern('ไม่เคยเปลี่ยนจอ ไม่เบิร์น', /(?:เปลี่ยนจอ|เบิร์น)/gi), false);
  assert.equal(hasUnnegatedPattern('จอสวย แต่มีจุดดำ', /(?:จุดดำ|dead\s*pixel)/gi), true);
  assert.equal(isNegatedAt('no box, iphone 15', 8), false);

  const cleanPhone = evaluateCandidate(
    {
      id: 'neg-clean',
      title: 'OnePlus 13 สีดำ 256GB',
      description: 'สภาพสวย ไม่เคยเปลี่ยนจอ ไม่เบิร์น ครบกล่อง',
      priceValue: 15500,
    },
    smartphonesProfile,
    {}
  );
  assert.equal(cleanPhone.rejected, false, `Expected clean negated listing to pass, got ${cleanPhone.rejectReason}`);
  assert.equal(cleanPhone.status, 'MATCH');

  const defectivePhone = evaluateCandidate(
    {
      id: 'neg-defect',
      title: 'OnePlus 13 สีดำ 256GB',
      description: 'จอสวย แต่มีจุดดำ มุมขวาบน',
      priceValue: 15500,
    },
    smartphonesProfile,
    {}
  );
  assert.equal(defectivePhone.rejected, true);
  assert.equal(defectivePhone.rejectReason, 'Dead Pixel / Green-Pink Line');
});

test('pricing.js: parsePriceRange detects Shopee/Lazada SKU bait ranges vs normal ranges', () => {
  const bait = parsePriceRange('฿199 - ฿18,900');
  assert.ok(bait);
  assert.equal(bait.min, 199);
  assert.equal(bait.max, 18900);
  assert.equal(bait.isBaitRange, true);

  const normalRange = parsePriceRange('฿15,000 - ฿16,000');
  assert.ok(normalRange);
  assert.equal(normalRange.min, 15000);
  assert.equal(normalRange.max, 16000);
  assert.equal(normalRange.isBaitRange, false);

  assert.equal(parsePriceRange('199 - 18900'), null);
});

test('pricing.js: resolveEffectivePrice extracts real price from description when card uses placeholder', () => {
  assert.equal(isPlaceholderPrice(1), true);
  assert.equal(isPlaceholderPrice(12345), true);
  assert.equal(isPlaceholderPrice(15500), false);

  const fromBait1 = resolveEffectivePrice({
    title: 'Xiaomi 15 256GB',
    priceText: '฿1',
    priceValue: 1,
    description: 'ปล่อยต่อราคา 14,500 บาท สภาพดี',
  });
  assert.equal(fromBait1.effectivePrice, 14500);
  assert.equal(fromBait1.source, 'text');
  assert.equal(fromBait1.replacedPlaceholder, true);

  const fromSeq12345 = resolveEffectivePrice({
    title: 'OnePlus 13',
    priceText: '฿12,345',
    priceValue: 12345,
    description: 'ขายที่ 15,200.- นัดรับได้',
  });
  assert.equal(fromSeq12345.effectivePrice, 15200);
  assert.equal(fromSeq12345.source, 'text');
  assert.equal(fromSeq12345.replacedPlaceholder, true);
});

test('matcher.js + scorer.js: evaluateCandidate, dedupeEvaluated, sortEvaluated, generateTopMarkdown', () => {
  const match = matchCatalogItem('ซัมซุง s25 อัลตร้า 512GB ศูนย์ไทย', smartphonesProfile);
  assert.ok(match);
  assert.equal(match.id, 'samsung_s25_ultra');

  const ev1 = evaluateCandidate(
    {
      id: 'c1',
      url: 'https://www.facebook.com/marketplace/item/101/?fbclid=abc123',
      title: 'OnePlus 13 ศูนย์ไทย สีดำ 256GB',
      priceValue: 13500,
      sellerId: 'seller-1',
    },
    smartphonesProfile,
    { minPrice: 9500, maxPrice: 24000 }
  );
  const ev1Dupe = evaluateCandidate(
    {
      id: 'c1-dup',
      url: 'https://www.facebook.com/marketplace/item/101/?utm_source=feed',
      title: 'OnePlus 13 ศูนย์ไทย ครบกล่อง',
      priceValue: 13500,
      sellerId: 'seller-1',
      isMall: true,
    },
    smartphonesProfile,
    { minPrice: 9500, maxPrice: 24000 }
  );
  const ev2 = evaluateCandidate(
    {
      id: 'c2',
      url: 'https://www.facebook.com/marketplace/item/202/',
      title: 'Xiaomi 15 สีดำ 256GB ศูนย์ไทย',
      priceValue: 15500,
      sellerId: 'seller-2',
    },
    smartphonesProfile,
    { minPrice: 9500, maxPrice: 24000 }
  );
  const evRejected = evaluateCandidate(
    {
      id: 'c3',
      title: 'Xiaomi 15 จอแตก',
      priceValue: 10000,
    },
    smartphonesProfile,
    { minPrice: 9500, maxPrice: 24000 }
  );

  assert.equal(ev1.rejected, false);
  assert.equal(ev1Dupe.rejected, false);
  assert.equal(ev2.rejected, false);
  assert.equal(evRejected.rejected, true);

  const deduped = dedupeEvaluated([ev1, ev1Dupe, ev2, evRejected]);
  assert.equal(deduped.length, 3);
  const kept101 = deduped.find((x) => x.url.includes('/101/'));
  assert.equal(kept101.id, 'c1-dup'); // Higher-scoring duplicate kept

  const sorted = sortEvaluated(deduped);
  assert.equal(sorted[0].id, 'c1-dup');
  assert.equal(sorted[sorted.length - 1].rejected, true);

  const md = generateTopMarkdown(sorted, { limit: 5, title: 'Deal Summary' });
  assert.match(md, /## Deal Summary \(2\)/);
  assert.match(md, /OnePlus 13/);
  assert.match(md, /Xiaomi 15/);
  assert.doesNotMatch(md, /จอแตก/);
});

test('storage.js: state persistence merges defaults and loadEnrichCache/saveEnrichCache prune expired TTL entries', () => {
  const storageImpl = createMemoryStorage();
  const defaults = getDefaultState();
  assert.equal(defaults.profileId, 'smartphones');

  saveState(
    {
      profileId: 'pc_components',
      minPrice: 5000,
      localZones: 'เชียงใหม่, ลำพูน',
      customRules: { templateId: 'gpu_3060_12gb', targetFairPrice: 7000 },
    },
    storageImpl
  );

  const loaded = loadState(storageImpl);
  assert.equal(loaded.profileId, 'pc_components');
  assert.equal(loaded.minPrice, 5000);
  assert.equal(loaded.localZones, 'เชียงใหม่, ลำพูน');
  assert.equal(loaded.customRules.targetFairPrice, 7000);
  assert.equal(loaded.customRules.minCleanRatio, 0.5); // Default preserved

  const now = 1_700_000_000_000;
  const savedCache = saveEnrichCache(
    {
      fresh: { status: 'ok', title: 'Fresh Item', cachedAt: now - 1000 },
      expired: { status: 'ok', title: 'Expired Item', cachedAt: now - CACHE_TTL_MS - 1 },
      invalid: { status: 'ok', title: 'No Timestamp' },
    },
    storageImpl,
    now
  );

  assert.ok(savedCache.fresh);
  assert.equal(savedCache.expired, undefined);
  assert.equal(savedCache.invalid, undefined);

  const reloadedCache = loadEnrichCache(storageImpl, now);
  assert.deepEqual(Object.keys(reloadedCache), ['fresh']);
});
