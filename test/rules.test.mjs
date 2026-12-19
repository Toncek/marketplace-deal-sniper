import test from 'node:test';
import assert from 'node:assert/strict';

import {
  compileUserPattern,
  parseWeightedTargets,
  computeTrimmedMedian,
} from '../src/core/rules.js';
import { evaluateCandidate, evaluatePool } from '../src/core/scorer.js';
import { createCustomProfile } from '../src/profiles/custom.js';
import { smartphonesProfile } from '../src/profiles/smartphones.js';
import { pcComponentsProfile } from '../src/profiles/pc-components.js';

test('rules.js: compileUserPattern supports empty, /regex/flags, raw regex, keywords, and invalid syntax', () => {
  const empty = compileUserPattern('   ');
  assert.equal(empty.regex, null);
  assert.equal(empty.error, null);
  assert.deepEqual(empty.terms, []);

  const literal = compileUserPattern('/rtx\\s*3060/g');
  assert.ok(literal.regex instanceof RegExp);
  assert.equal(literal.error, null);
  assert.equal(literal.regex.flags.includes('i'), true);
  assert.equal(literal.regex.flags.includes('g'), false);
  assert.equal(literal.regex.test('RTX 3060 12GB'), true);

  const rawRe = compileUserPattern('rtx\\s*3060.*12\\s*g');
  assert.ok(rawRe.regex instanceof RegExp);
  assert.equal(rawRe.error, null);
  assert.equal(rawRe.regex.test('GeForce RTX 3060 12GB OC'), true);
  assert.equal(rawRe.regex.test('RTX 3060 8GB'), false);

  const keywords = compileUserPattern('synnex, ascenti, ครบกล่อง');
  assert.ok(keywords.regex instanceof RegExp);
  assert.equal(keywords.error, null);
  assert.deepEqual(keywords.terms, ['synnex', 'ascenti', 'ครบกล่อง']);
  assert.equal(keywords.regex.test('ประกัน Synnex'), true);
  assert.equal(keywords.regex.test('อุปกรณ์ครบกล่อง'), true);

  const invalid = compileUserPattern('/([unclosed/i');
  assert.equal(invalid.regex, null);
  assert.equal(typeof invalid.error, 'string');
  assert.ok(invalid.error.length > 0);
});

test('rules.js: parseWeightedTargets parses weighted and plain target lines', () => {
  const parsed = parseWeightedTargets(
    'rtx\\s*3060.*12\\s*g => 6,800\n' +
    'rx\\s*6700\\s*xt => 7.6k\n' +
    'intel arc b580\n' +
    'custom item => auto\n'
  );

  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].fairPrice, 6800);
  assert.ok(parsed[0].regex.test('RTX 3060 12GB'));
  assert.equal(parsed[1].fairPrice, 7600);
  assert.equal(parsed[2].fairPrice, null);
  assert.ok(parsed[2].regex.test('Intel Arc B580'));
  assert.equal(parsed[3].fairPrice, null);
});

test('custom.js: gpu_3060_12gb matches 12GB-class GPUs and enforces strict/defect exclusions', () => {
  const gpuProfile = createCustomProfile({ templateId: 'gpu_3060_12gb' });
  const state = { minPrice: 4500, maxPrice: 12000 };

  const positiveTitles = [
    { title: 'RTX 3060 12GB', priceValue: 6000 },
    { title: 'RX 6700 XT', priceValue: 6800 },
    { title: 'RX 6750 XT', priceValue: 7000 },
    { title: 'RX 6800', priceValue: 8200 },
    { title: 'Intel Arc B580', priceValue: 7400 },
    { title: 'RTX 4060 Ti 16GB', priceValue: 11200 },
  ];

  for (const item of positiveTitles) {
    const ev = evaluateCandidate({ id: item.title, ...item }, gpuProfile, state);
    assert.equal(ev.rejected, false, `Expected "${item.title}" to match, rejected with ${ev.rejectReason}`);
    assert.equal(ev.status, 'MATCH');
  }

  const strictRejects = [
    'RTX 3060 8GB',
    'RTX 3060 Laptop',
    'Prebuilt Gaming PC RTX 3060 12GB',
    'RTX 3060 กล่องเปล่า',
  ];

  for (const title of strictRejects) {
    const ev = evaluateCandidate({ id: title, title, priceValue: 6000 }, gpuProfile, state);
    assert.equal(ev.rejected, true, `Expected "${title}" to be rejected`);
  }

  const minedDefect = evaluateCandidate(
    { id: 'def', title: 'RTX 3060 12GB การ์ดขุด ภาพลาย', priceValue: 5500 },
    gpuProfile,
    state
  );
  assert.equal(minedDefect.rejected, true);
  assert.equal(minedDefect.rejectReason, 'Custom Defect Rule');

  const negatedDefect = evaluateCandidate(
    { id: 'clean-neg', title: 'RTX 3060 12GB ประกัน Synnex ไม่เคยขุด ไม่ภาพลาย', priceValue: 5800 },
    gpuProfile,
    state
  );
  assert.equal(
    negatedDefect.rejected,
    false,
    `Expected negated defect listing to be kept, got ${negatedDefect.rejectReason}`
  );
});

test('scorer.js: evaluatePool computes auto live market median with blank_auto (targetFairPrice: 0)', () => {
  const autoProfile = createCustomProfile({
    templateId: 'blank_auto',
    include: 'sony wh-1000xm5',
  });
  assert.equal(autoProfile.catalog[0].fairPrice, null);

  const pool = [
    { id: 'm1', title: 'Sony WH-1000XM5', priceValue: 6800 },
    { id: 'm2', title: 'Sony WH-1000XM5', priceValue: 7000 },
    { id: 'm3', title: 'Sony WH-1000XM5', priceValue: 7100 },
    { id: 'm4', title: 'Sony WH-1000XM5', priceValue: 7200 },
    { id: 'm5', title: 'Sony WH-1000XM5', priceValue: 7400 },
    { id: 'm6', title: 'Sony WH-1000XM5', priceValue: 7500 },
    { id: 'outlier', title: 'Sony WH-1000XM5', priceValue: 18500 },
    { id: 'bargain', title: 'Sony WH-1000XM5', priceValue: 4900 },
  ];

  const expectedMedian = Math.round(computeTrimmedMedian(pool.map((p) => p.priceValue)));
  const res = evaluatePool(pool, {}, autoProfile, { minPrice: 1000, maxPrice: 50000 });

  assert.equal(res.ranked.length, 8);
  assert.equal(res.ranked[0].id, 'bargain');
  assert.equal(res.ranked[0].marketPrice, expectedMedian);
  assert.ok(res.ranked[0].savings > 0);
  assert.equal(res.ranked[0].savings, expectedMedian - 4900);
});

test('scorer.js: global extraInclude and extraExclude filter built-in profiles', () => {
  const phoneKeep = evaluateCandidate(
    { id: 'p1', title: 'OnePlus 13 ศูนย์ไทย สีดำ', priceValue: 15000 },
    smartphonesProfile,
    { extraInclude: 'OnePlus', extraExclude: 'Vivo' }
  );
  assert.equal(phoneKeep.rejected, false);

  const phoneMissingInc = evaluateCandidate(
    { id: 'p2', title: 'Xiaomi 15 ศูนย์ไทย สีดำ', priceValue: 15000 },
    smartphonesProfile,
    { extraInclude: 'OnePlus' }
  );
  assert.equal(phoneMissingInc.rejected, true);
  assert.equal(phoneMissingInc.rejectReason, 'missing-extra-include');

  const gpuExcluded = evaluateCandidate(
    { id: 'g1', title: 'RTX 4070 Super Zotac 12GB', priceValue: 17000 },
    pcComponentsProfile,
    { extraExclude: 'zotac' }
  );
  assert.equal(gpuExcluded.rejected, true);
  assert.equal(gpuExcluded.rejectReason, 'extra-exclude');

  const gpuIncluded = evaluateCandidate(
    { id: 'g2', title: 'RTX 4070 Super ASUS TUF 12GB', priceValue: 17000 },
    pcComponentsProfile,
    { extraInclude: 'asus', extraExclude: 'zotac' }
  );
  assert.equal(gpuIncluded.rejected, false);
});
