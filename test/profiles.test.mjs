import test from 'node:test';
import assert from 'node:assert/strict';

import { evaluateCandidate } from '../src/core/scorer.js';
import { smartphonesProfile } from '../src/profiles/smartphones.js';
import { pcComponentsProfile } from '../src/profiles/pc-components.js';
import { camerasProfile } from '../src/profiles/cameras.js';

test('smartphonesProfile: defect rejections, back crack retention, frame scratch 0-penalty, and China ROM handling', () => {
  // Cracked screen rejected
  const crackedScreen = evaluateCandidate(
    { id: 'sp-1', title: 'Samsung S25 Ultra 256GB จอแตก', priceValue: 16000 },
    smartphonesProfile,
    {}
  );
  assert.equal(crackedScreen.rejected, true);

  // Camera lens scratch rejected
  const camScratch = evaluateCandidate(
    { id: 'sp-2', title: 'Xiaomi 15 Ultra 512GB เลนส์กล้องเป็นรอย', priceValue: 18000 },
    smartphonesProfile,
    {}
  );
  assert.equal(camScratch.rejected, true);
  assert.equal(camScratch.rejectReason, 'Camera Scratch / Defect');

  // Cracked back glass kept with Back Crack tag and reduced floor & fairPrice
  const cleanFloorAdj = smartphonesProfile.getFloorAdjustment('oneplus 13 สภาพดี', {});
  const backCrackFloorAdj = smartphonesProfile.getFloorAdjustment('oneplus 13 ฝาหลังแตก', {});
  assert.equal(cleanFloorAdj, 0);
  assert.equal(backCrackFloorAdj, -1500);

  const cleanPhone = evaluateCandidate(
    { id: 'sp-3a', title: 'OnePlus 13 สีดำ 256GB', priceValue: 12000 },
    smartphonesProfile,
    {}
  );
  const backCrackPhone = evaluateCandidate(
    { id: 'sp-3b', title: 'OnePlus 13 สีดำ 256GB ฝาหลังแตก', priceValue: 12000 },
    smartphonesProfile,
    {}
  );
  assert.equal(backCrackPhone.rejected, false);
  assert.ok(backCrackPhone.tags.includes('🩹 Back Crack'));
  assert.ok(backCrackPhone.fairPrice < cleanPhone.fairPrice);

  // Frame/body scratches kept with 0 scoreDelta penalty
  const frameScratchSignals = smartphonesProfile.analyzeSignals({
    text: 'oneplus 13 256gb ขอบเครื่องมีรอย',
    model: smartphonesProfile.models.find((m) => m.id === 'oneplus_13'),
    isImport: false,
  });
  assert.equal(frameScratchSignals.scoreDelta, 0);

  // Cheap China ROM vs overpriced China ROM vs allowImport: false
  const cheapCn = evaluateCandidate(
    { id: 'sp-4a', title: 'Vivo X200 Pro รอมจีน 13,200', priceValue: 13200 },
    smartphonesProfile,
    { allowImport: true }
  );
  assert.equal(cheapCn.rejected, false);
  assert.ok(cheapCn.tags.includes('🇨🇳 CN ROM'));
  assert.ok(cheapCn.score > 10);

  const overpricedCn = evaluateCandidate(
    { id: 'sp-4b', title: 'Vivo X200 Pro รอมจีน', priceValue: 22000 },
    smartphonesProfile,
    { allowImport: true }
  );
  assert.equal(overpricedCn.rejected, false);
  assert.ok(cheapCn.score > overpricedCn.score + 40);

  const x200UltraAllowed = evaluateCandidate(
    { id: 'sp-4c', title: 'Vivo X200 Ultra 512GB', priceValue: 18500 },
    smartphonesProfile,
    { allowImport: true }
  );
  assert.equal(x200UltraAllowed.rejected, false);
  assert.equal(x200UltraAllowed.isImport, true);

  const blockedCn = evaluateCandidate(
    { id: 'sp-4d', title: 'Vivo X200 Pro รอมจีน 13,200', priceValue: 13200 },
    smartphonesProfile,
    { allowImport: false }
  );
  assert.equal(blockedCn.rejected, true);
  assert.equal(blockedCn.rejectReason, 'overseas-import');

  const blockedUltra = evaluateCandidate(
    { id: 'sp-4e', title: 'Vivo X200 Ultra 512GB', priceValue: 18500 },
    smartphonesProfile,
    { allowImport: false }
  );
  assert.equal(blockedUltra.rejected, true);
  assert.equal(blockedUltra.rejectReason, 'overseas-import');
});

test('pcComponentsProfile: matches GPUs/CPUs, ignores laptops, rejects defects, keeps shroud scuffs, boosts Synnex, and asks FurMark/GPU-Z', () => {
  for (const [title, priceValue, expectedId] of [
    ['RTX 4070 Super', 16500, 'rtx_4070_super'],
    ['RTX 3060 12GB', 5800, 'rtx_3060_12gb'],
    ['RX 6700 XT', 6500, 'rx_6700_xt'],
    ['Ryzen 7 7800X3D', 11000, 'ryzen_7_7800x3d'],
  ]) {
    const ev = evaluateCandidate({ id: expectedId, title, priceValue }, pcComponentsProfile, {});
    assert.equal(ev.rejected, false, `Expected ${title} to match, got ${ev.rejectReason}`);
    assert.equal(ev.model.id, expectedId);
  }

  const laptopIgnored = evaluateCandidate(
    { id: 'pc-lap', title: 'ROG Strix RTX 4070 Laptop 16GB', priceValue: 32000 },
    pcComponentsProfile,
    {}
  );
  assert.equal(laptopIgnored.rejected, true);
  assert.equal(laptopIgnored.rejectReason, 'excluded-context');

  for (const bad of [
    'RTX 3060 12GB Error 43',
    'RX 6700 XT mining card',
    'Ryzen 7 7800X3D ขางอ bent pin',
  ]) {
    const ev = evaluateCandidate({ id: bad, title: bad, priceValue: 6000 }, pcComponentsProfile, {});
    assert.equal(ev.rejected, true, `Expected "${bad}" to be rejected`);
  }

  // Shroud scuffs kept without penalty
  const shroudScuff = evaluateCandidate(
    { id: 'pc-scuff', title: 'RTX 4070 Super มีรอยขีดที่ฝาครอบ', priceValue: 16500 },
    pcComponentsProfile,
    {}
  );
  assert.equal(shroudScuff.rejected, false);

  // Synnex warranty boost
  const plainGpu = evaluateCandidate(
    { id: 'pc-plain', title: 'RTX 4070 Super', priceValue: 16500 },
    pcComponentsProfile,
    {}
  );
  const synnexGpu = evaluateCandidate(
    { id: 'pc-synnex', title: 'RTX 4070 Super ประกัน Synnex', priceValue: 16500 },
    pcComponentsProfile,
    {}
  );
  assert.ok(synnexGpu.tags.includes('🛡️ TH Warranty'));
  assert.ok(synnexGpu.score > plainGpu.score);

  const inquiry = pcComponentsProfile.buildInquiryMessage(synnexGpu, {});
  assert.match(inquiry, /FurMark/i);
  assert.match(inquiry, /GPU-Z/i);
});

test('camerasProfile: matches Sony A7 IV / Fujifilm X100VI, rejects fungus/scratched lens/laser burn, keeps body wear, scores shutter count', () => {
  const a7iv = evaluateCandidate(
    { id: 'cam-1', title: 'Sony A7 IV body', priceValue: 48000 },
    camerasProfile,
    {}
  );
  assert.equal(a7iv.rejected, false);
  assert.equal(a7iv.model.id, 'sony_a7_iv');

  const x100vi = evaluateCandidate(
    { id: 'cam-2', title: 'Fujifilm X100VI Silver', priceValue: 48000 },
    camerasProfile,
    {}
  );
  assert.equal(x100vi.rejected, false);
  assert.equal(x100vi.model.id, 'fujifilm_x100vi');

  for (const bad of [
    'Sony A7 IV มีราขึ้นในเซนเซอร์ fungus',
    'Fujifilm X100VI หน้าเลนส์เป็นรอย',
    'Sony A7 IV เซนเซอร์ไหม้ เลเซอร์',
  ]) {
    const ev = evaluateCandidate({ id: bad, title: bad, priceValue: 42000 }, camerasProfile, {});
    assert.equal(ev.rejected, true, `Expected "${bad}" to be rejected`);
  }

  // Body wear kept
  const bodyWear = evaluateCandidate(
    { id: 'cam-wear', title: 'Sony A7 IV บอดี้มีรอยถลอกตามมุม ใช้งานปกติ', priceValue: 47000 },
    camerasProfile,
    {}
  );
  assert.equal(bodyWear.rejected, false);

  // <5000 shutter count bonus vs >80000 shutter count penalty
  const lowSc = evaluateCandidate(
    { id: 'cam-low-sc', title: 'Sony A7 IV body, shutter count 2500', priceValue: 48000 },
    camerasProfile,
    {}
  );
  const highSc = evaluateCandidate(
    { id: 'cam-high-sc', title: 'Sony A7 IV body, shutter count 95000', priceValue: 48000 },
    camerasProfile,
    {}
  );
  assert.equal(lowSc.rejected, false);
  assert.equal(highSc.rejected, false);
  assert.ok(lowSc.tags.includes('📷 <5k SC'));
  assert.ok(highSc.tags.includes('📷 High SC'));
  assert.ok(lowSc.score > highSc.score);
});
