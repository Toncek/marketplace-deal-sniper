import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveMatchingVariations } from '../src/core/variations.js';
import { matchCatalogItem } from '../src/core/matcher.js';
import { evaluateCandidate } from '../src/core/scorer.js';
import { pcComponentsProfile } from '../src/profiles/pc-components.js';
import { shopeeAdapter } from '../src/adapters/shopee.js';

const BAIT_TITLE = 'RTX 4060 8GB Gaming GPU';

const SHOPEE_BAIT_MODELS = [
  { modelId: 101, name: 'GTX 1060 3GB', price: 189000000, stock: 5 },
  { modelId: 102, name: 'GTX 1660', price: 349000000, stock: 3 },
  { modelId: 103, name: 'RTX 4060 8GB OC', price: 949000000, stock: 2 },
];

test('variations.js + scorer.js: resolves real RTX 4060 SKU price on Shopee bait card (micro-units)', () => {
  const cardMatch = matchCatalogItem(BAIT_TITLE, pcComponentsProfile);
  assert.ok(cardMatch);
  assert.equal(cardMatch.id, 'rtx_4060');

  const res = resolveMatchingVariations(
    SHOPEE_BAIT_MODELS,
    pcComponentsProfile,
    {},
    cardMatch.model,
    BAIT_TITLE
  );
  assert.equal(res.status, 'matched');
  assert.equal(res.realPrice, 9490);
  assert.equal(res.matchedVariantName, 'RTX 4060 8GB OC');
  assert.equal(res.isBaitCard, true);
  assert.equal(res.cheapestOverallPrice, 1890);

  const evaluated = evaluateCandidate(
    {
      id: 'shopee-bait-4060',
      title: BAIT_TITLE,
      priceValue: 1890,
      priceMax: 9490,
      isBaitRange: true,
      needsOptionCheck: true,
      models: SHOPEE_BAIT_MODELS,
    },
    pcComponentsProfile,
    {}
  );
  assert.equal(evaluated.rejected, false);
  assert.equal(evaluated.status, 'MATCH');
  assert.equal(evaluated.price, 9490);
  assert.equal(evaluated.matchedVariantName, 'RTX 4060 8GB OC');
  assert.equal(evaluated.isBaitCard, true);
  assert.equal(evaluated.cheapestOverallPrice, 1890);
  assert.equal(evaluated.needsOptionCheck, false);
  assert.ok(evaluated.tags.includes('✅ Real SKU: RTX 4060 8GB OC'));
  assert.ok(evaluated.tags.includes('⚠️ Bait Card'));
});

test('variations.js + scorer.js: out-of-stock target SKU returns bait_no_match and rejects with bait-options-no-match', () => {
  const cardMatch = matchCatalogItem(BAIT_TITLE, pcComponentsProfile);
  assert.ok(cardMatch);

  const outOfStockModels = [
    { modelId: 101, name: 'GTX 1060 3GB', price: 189000000, stock: 5 },
    { modelId: 102, name: 'GTX 1660', price: 349000000, stock: 3 },
    { modelId: 103, name: 'RTX 4060 8GB OC', price: 949000000, stock: 0 },
  ];

  const res = resolveMatchingVariations(
    outOfStockModels,
    pcComponentsProfile,
    {},
    cardMatch.model,
    BAIT_TITLE
  );
  assert.equal(res.status, 'bait_no_match');
  assert.equal(res.cheapestOverallPrice, 1890);
  assert.equal(res.outOfStockMatches.length, 1);

  const evaluated = evaluateCandidate(
    {
      id: 'shopee-bait-oos',
      title: BAIT_TITLE,
      priceValue: 1890,
      priceMax: 9490,
      isBaitRange: true,
      models: outOfStockModels,
    },
    pcComponentsProfile,
    {}
  );
  assert.equal(evaluated.rejected, true);
  assert.equal(evaluated.rejectReason, 'bait-options-no-match');
  assert.ok(evaluated.warnings.includes('bait-no-match'));
});

test('variations.js: pure attribute options ("Black", "White") inherit baseTitle and return matched', () => {
  const cardMatch = matchCatalogItem(BAIT_TITLE, pcComponentsProfile);
  assert.ok(cardMatch);

  const attrModels = [
    { modelId: 201, name: 'Black', price: 8900, stock: 4 },
    { modelId: 202, name: 'White', price: 9200, stock: 2 },
  ];

  const res = resolveMatchingVariations(
    attrModels,
    pcComponentsProfile,
    {},
    cardMatch.model,
    BAIT_TITLE
  );
  assert.equal(res.status, 'matched');
  assert.equal(res.realPrice, 8900);
  assert.equal(res.matchedVariantName, 'Black');
  assert.equal(res.isBaitCard, false);
  assert.equal(res.cheapestOverallPrice, 8900);
});

test('scorer.js: unverified needsOptionCheck card below clean floor is not hard-rejected and carries check-options warning', () => {
  const unverifiedSingle = evaluateCandidate(
    {
      id: 'shopee-unverified-single',
      title: BAIT_TITLE,
      priceValue: 1890,
      needsOptionCheck: true,
    },
    pcComponentsProfile,
    {}
  );
  assert.equal(unverifiedSingle.rejected, false);
  assert.equal(unverifiedSingle.status, 'MATCH');
  assert.equal(unverifiedSingle.price, 1890);
  assert.equal(unverifiedSingle.needsOptionCheck, true);
  assert.ok(unverifiedSingle.warnings.includes('check-options'));

  const unverifiedRange = evaluateCandidate(
    {
      id: 'shopee-unverified-range',
      title: BAIT_TITLE,
      priceValue: 1890,
      priceMax: 4990,
      isBaitRange: true,
      needsOptionCheck: true,
    },
    pcComponentsProfile,
    {}
  );
  assert.equal(unverifiedRange.rejected, false);
  assert.equal(unverifiedRange.needsOptionCheck, true);
  assert.ok(unverifiedRange.warnings.includes('check-options'));
});

test('variations.js + shopeeAdapter: 2026 2-tier multi-GPU listing resolves "4060 3X,ประกัน7วัน" for "rtx 4060" and excludes other GPUs and OOS 5070', () => {
  const title = 'การ์ดจอแยกหลายรุ่น RTX 5070 / RTX 4060 / GTX 1660ti มือสองสภาพดี';
  const gpuOptions = [
    '4060 3X',
    '4060Ti ขาวล้วน',
    'GTX 1660ti',
    'RTX 3050',
    'RTX 3070',
    'Rx6600XT',
    'RTX 5060',
    '5070🔥🔥🔥',
  ];
  const pdpJson = {
    data: {
      item: {
        shop_id: 880011,
        item_id: 220033,
        title,
        tier_variations: [
          { name: 'เลือกรุ่น', options: gpuOptions },
          { name: 'ระยะประกัน', options: ['ประกัน7วัน'] },
        ],
        models: [
          { model_id: 1, name: '4060 3X,ประกัน7วัน', price: 1399000000, stock: null, has_stock: true, extinfo: { tier_index: [0, 0] } },
          { model_id: 2, name: '4060Ti ขาวล้วน,ประกัน7วัน', price: 2000000000, stock: null, has_stock: true, extinfo: { tier_index: [1, 0] } },
          { model_id: 3, name: 'GTX 1660ti,ประกัน7วัน', price: 659000000, stock: null, has_stock: true, extinfo: { tier_index: [2, 0] } },
          { model_id: 4, name: 'RTX 3050,ประกัน7วัน', price: 899000000, stock: null, has_stock: true, extinfo: { tier_index: [3, 0] } },
          { model_id: 5, name: 'RTX 3070,ประกัน7วัน', price: 1159000000, stock: null, has_stock: true, extinfo: { tier_index: [4, 0] } },
          { model_id: 6, name: 'Rx6600XT,ประกัน7วัน', price: 969000000, stock: null, has_stock: true, extinfo: { tier_index: [5, 0] } },
          { model_id: 7, name: 'RTX 5060,ประกัน7วัน', price: 1999000000, stock: null, has_stock: true, extinfo: { tier_index: [6, 0] } },
          { model_id: 8, name: '5070🔥🔥🔥,ประกัน7วัน', price: 2990000000, stock: null, has_stock: false, extinfo: { tier_index: [7, 0] } },
        ],
      },
    },
  };

  const pdp = shopeeAdapter.parsePdpApiPayload(pdpJson, 'https://shopee.co.th/product/880011/220033');
  assert.ok(pdp);
  assert.equal(pdp.models.find((m) => m.modelId === 8).stock, 0);

  const cardMatch = matchCatalogItem(title, pcComponentsProfile);
  const res = resolveMatchingVariations(
    pdp.models,
    pcComponentsProfile,
    { lastSearchQuery: 'rtx 4060' },
    cardMatch?.model || null,
    title
  );

  assert.equal(res.status, 'matched');
  assert.equal(res.matchedVariantName, '4060 3X,ประกัน7วัน');
  assert.equal(res.realPrice, 13990);
  assert.equal(res.isBaitCard, true);
  assert.equal(res.cheapestOverallPrice, 6590);
  assert.deepEqual(res.bestOption.tierLabels, ['4060 3X', 'ประกัน7วัน']);
  assert.deepEqual(
    res.matchedOptions.map((o) => o.name),
    ['4060 3X,ประกัน7วัน']
  );
  assert.equal(res.outOfStockMatches.length, 0);
});
