import test from 'node:test';
import assert from 'node:assert/strict';

import { facebookMarketplaceAdapter } from '../src/adapters/facebook-marketplace.js';
import { shopeeAdapter } from '../src/adapters/shopee.js';
import { lazadaAdapter } from '../src/adapters/lazada.js';
import { genericClassifiedsAdapter } from '../src/adapters/generic-classifieds.js';

function createMockElement({
  tagName = 'DIV',
  attrs = {},
  innerText = '',
  textContent = '',
  matchesSelectors = [],
  children = [],
  parentElement = null,
} = {}) {
  const el = {
    tagName: tagName.toUpperCase(),
    attrs: { ...attrs },
    innerText,
    textContent: textContent || innerText,
    children,
    parentElement,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
    },
    matches(selector) {
      const parts = selector.split(',').map((s) => s.trim());
      return parts.some((p) => matchesSelectors.includes(p));
    },
    querySelectorAll(selector) {
      const out = [];
      const visit = (node) => {
        for (const child of node.children || []) {
          if (child.matches(selector)) out.push(child);
          visit(child);
        }
      };
      visit(this);
      return out;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
  };
  for (const child of children) {
    child.parentElement = el;
  }
  return el;
}

function createMockDoc({ origin, pathname = '/', href, body, outerHTML = '', scripts = [] }) {
  const rootEl = body || createMockElement({ tagName: 'BODY' });
  return {
    location: {
      origin,
      pathname,
      href: href || `${origin}${pathname}`,
    },
    documentElement: { outerHTML },
    body: rootEl,
    querySelector(selector) {
      if (selector === '[role="main"]' || selector === '#container, [role="main"], main' || selector === '[role="main"], main') {
        return rootEl;
      }
      return rootEl.querySelector(selector);
    },
    querySelectorAll(selector) {
      if (selector === 'script[type="application/ld+json"]') {
        return scripts.map((s) => ({ textContent: s }));
      }
      return rootEl.querySelectorAll(selector);
    },
  };
}

test('facebookMarketplaceAdapter: parses 40-level nested __bbox Relay JSON, meta fallback, and sold/pending flags', () => {
  const itemId = '987654321098765';
  const leafPayload = {
    id: itemId,
    marketplace_listing_title: 'OnePlus 13 256GB',
    listing_price: { formatted_amount: '฿14,900', amount: '14900' },
    redacted_description: { text: 'สภาพดี ครบกล่อง ประกันเหลือ' },
    is_sold: false,
    is_pending: true,
    creation_time: 1730000000,
    location_text: { text: 'Chiang Mai' },
    marketplace_listing_seller: { name: 'Tester', join_time: 1600000000 },
  };

  // Wrap 42 levels deep in __bbox objects
  let nested = leafPayload;
  for (let i = 0; i < 42; i++) {
    nested = { __bbox: { result: { data: nested } } };
  }

  const html = `
    <html>
      <head>
        <meta content="Fallback Meta Title | Facebook" property="og:title">
      </head>
      <body>
        <script type="application/json">${JSON.stringify(nested)}</script>
      </body>
    </html>
  `;

  const parsed = facebookMarketplaceAdapter.parseListingHtml(html, itemId);
  assert.equal(parsed.status, 'ok');
  assert.equal(parsed.title, 'OnePlus 13 256GB');
  assert.equal(parsed.priceAmount, 14900);
  assert.equal(parsed.description, 'สภาพดี ครบกล่อง ประกันเหลือ');
  assert.equal(parsed.isSold, false);
  assert.equal(parsed.isPending, true);
  assert.equal(parsed.location, 'Chiang Mai');

  // Verify meta fallback + is_sold detection when JSON lacks description/title
  const soldMetaHtml = `
    <html>
      <head>
        <meta content="RTX 3060 12GB - Facebook Marketplace" property="og:title">
        <meta content="ขายแล้ว ปิดการขาย &amp; ขอบคุณครับ" property="og:description">
      </head>
      <body>
        <script>{"is_sold":true,"listing_price":{"amount":"6200"}}</script>
      </body>
    </html>
  `;
  const parsedSold = facebookMarketplaceAdapter.parseListingHtml(soldMetaHtml, '111222333');
  assert.equal(parsedSold.status, 'ok');
  assert.equal(parsedSold.title, 'RTX 3060 12GB');
  assert.equal(parsedSold.description, 'ขายแล้ว ปิดการขาย & ขอบคุณครับ');
  assert.equal(parsedSold.isSold, true);
  assert.equal(parsedSold.priceAmount, 6200);
});

test('shopeeAdapter: getItemId and harvestVisibleCards detect Mall, Overseas, sold count, and SKU bait range', () => {
  assert.equal(shopeeAdapter.matchesHost('shopee.co.th'), true);
  assert.equal(shopeeAdapter.getItemId('https://shopee.co.th/Xiaomi-15-i.123.456'), '123_456');
  assert.equal(shopeeAdapter.getItemId('/product/123/456?x=1'), '123_456');

  const card1 = createMockElement({
    tagName: 'DIV',
    matchesSelectors: ['[data-sqe="item"]'],
    innerText: 'Shopee Mall\nXiaomi 15 256GB\n฿199 - ฿18,900\nขายแล้ว 1.2พัน\n4.9\nOverseas',
    children: [
      createMockElement({
        tagName: 'A',
        attrs: { href: '/Xiaomi-15-i.123.456' },
        matchesSelectors: ['a[href*="-i."]', 'a[href*="/product/"]'],
      }),
      createMockElement({
        tagName: 'SPAN',
        matchesSelectors: ['[data-sqe="mall"]'],
        innerText: 'Mall',
      }),
      createMockElement({
        tagName: 'DIV',
        matchesSelectors: ['[data-sqe="name"]'],
        innerText: 'Xiaomi 15 256GB',
      }),
      createMockElement({
        tagName: 'DIV',
        matchesSelectors: ['[data-sqe="price"]'],
        innerText: '฿199 - ฿18,900',
      }),
    ],
  });

  const body = createMockElement({ tagName: 'BODY', children: [card1] });
  const doc = createMockDoc({ origin: 'https://shopee.co.th', pathname: '/search', body });

  const pool = new Map();
  const added = shopeeAdapter.harvestVisibleCards(pool, doc);
  assert.equal(added, 1);

  const item = pool.get('123_456');
  assert.ok(item);
  assert.equal(item.isOfficialMall, true);
  assert.equal(item.isOverseas, true);
  assert.equal(item.soldCount, 1200);
  assert.equal(item.rating, 4.9);
  assert.equal(item.isBaitRange, true);
  assert.equal(item.priceValue, 199);
  assert.equal(item.priceMax, 18900);
});

test('lazadaAdapter: getItemId, LazMall, Overseas, rating/sold harvest, and JSON-LD Product parsing', () => {
  assert.equal(lazadaAdapter.matchesHost('www.lazada.co.th'), true);
  assert.equal(lazadaAdapter.getItemId('https://www.lazada.co.th/products/rtx-4070-i987654321-s111.html'), '987654321');
  assert.equal(lazadaAdapter.getItemId('https://www.lazada.co.th/products/test.html?itemId=555666'), '555666');

  const card = createMockElement({
    tagName: 'DIV',
    matchesSelectors: ['[data-qa-locator="product-item"]'],
    innerText: 'LazMall\nRTX 4070 Super 12GB\n฿18,500\nขายแล้ว 250\n4.8\nส่งจากต่างประเทศ',
    children: [
      createMockElement({
        tagName: 'A',
        attrs: { href: '/products/rtx-4070-super-i987654321.html', title: 'RTX 4070 Super 12GB' },
        matchesSelectors: ['a[href*="/products/"]', 'a[title]'],
      }),
      createMockElement({
        tagName: 'SPAN',
        matchesSelectors: ['[class*="lazmall" i]'],
        innerText: 'LazMall',
      }),
      createMockElement({
        tagName: 'DIV',
        matchesSelectors: ['[class*="price" i]'],
        innerText: '฿18,500',
      }),
    ],
  });

  const body = createMockElement({ tagName: 'BODY', children: [card] });
  const feedDoc = createMockDoc({ origin: 'https://www.lazada.co.th', pathname: '/catalog/', body });

  const pool = new Map();
  assert.equal(lazadaAdapter.harvestVisibleCards(pool, feedDoc), 1);
  const item = pool.get('987654321');
  assert.ok(item);
  assert.equal(item.isOfficialMall, true);
  assert.equal(item.isOverseas, true);
  assert.equal(item.soldCount, 250);
  assert.equal(item.rating, 4.8);
  assert.equal(item.priceValue, 18500);

  const pdpDoc = createMockDoc({
    origin: 'https://www.lazada.co.th',
    pathname: '/products/rtx-4070-super-i987654321.html',
    body: createMockElement({ tagName: 'BODY', innerText: 'LazMall' }),
    scripts: [
      JSON.stringify({
        '@type': 'Product',
        name: 'ASUS Dual RTX 4070 Super',
        description: 'Official Thai Warranty 3 Years',
        brand: { name: 'ASUS' },
        aggregateRating: { ratingValue: '4.9' },
        offers: { '@type': 'Offer', price: '18500', priceCurrency: 'THB' },
      }),
    ],
  });

  const pdp = lazadaAdapter.parseCurrentPdp(pdpDoc);
  assert.equal(pdp.status, 'ok');
  assert.equal(pdp.id, '987654321');
  assert.equal(pdp.title, 'asus dual rtx 4070 super');
  assert.equal(pdp.priceAmount, 18500);
  assert.equal(pdp.rating, 4.9);
  assert.equal(pdp.isOfficialMall, true);
});

test('genericClassifiedsAdapter: matches Kaidee/Carousell/eBay hosts and parses JSON-LD Product/Offer', () => {
  assert.equal(genericClassifiedsAdapter.matchesHost('www.kaidee.com'), true);
  assert.equal(genericClassifiedsAdapter.matchesHost('www.carousell.sg'), true);
  assert.equal(genericClassifiedsAdapter.matchesHost('www.ebay.com'), true);
  assert.equal(genericClassifiedsAdapter.matchesHost('example.com'), false);

  assert.equal(genericClassifiedsAdapter.getItemId('https://www.kaidee.com/product-368123456'), '368123456');
  assert.equal(genericClassifiedsAdapter.getItemId('https://www.carousell.sg/p/sony-a7-iv-12345678/'), '12345678');
  assert.equal(genericClassifiedsAdapter.getItemId('https://www.ebay.com/itm/285512345678'), '285512345678');

  const html = `
    <html>
      <head>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@type": "Product",
            "name": "Sony A7 IV Mirrorless Body",
            "description": "Low shutter count 2,400",
            "brand": "Sony",
            "offers": {
              "@type": "Offer",
              "price": "48500",
              "priceCurrency": "THB",
              "availability": "https://schema.org/InStock",
              "itemCondition": "https://schema.org/UsedCondition",
              "seller": { "name": "CameraSeller" }
            }
          }
        </script>
      </head>
      <body></body>
    </html>
  `;

  const parsed = genericClassifiedsAdapter.parseJsonLdProduct(html);
  assert.equal(parsed.status, 'ok');
  assert.equal(parsed.title, 'Sony A7 IV Mirrorless Body');
  assert.equal(parsed.priceAmount, 48500);
  assert.equal(parsed.currency, 'THB');
  assert.equal(parsed.isSold, false);
  assert.equal(parsed.sellerName, 'CameraSeller');
  assert.ok(parsed.specs.some(([k, v]) => k === 'Brand' && v === 'Sony'));
});
