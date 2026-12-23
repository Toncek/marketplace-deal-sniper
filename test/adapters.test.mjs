import test from 'node:test';
import assert from 'node:assert/strict';

import { facebookMarketplaceAdapter } from '../src/adapters/facebook-marketplace.js';
import { shopeeAdapter } from '../src/adapters/shopee.js';
import { lazadaAdapter } from '../src/adapters/lazada.js';
import { aliexpressAdapter } from '../src/adapters/aliexpress.js';
import { genericClassifiedsAdapter } from '../src/adapters/generic-classifieds.js';

function createMockElement({
  tagName = 'DIV',
  attrs = {},
  innerText = '',
  textContent = '',
  matchesSelectors = [],
  children = [],
  parentElement = null,
  disabled = false,
  onClick = null,
} = {}) {
  const el = {
    tagName: tagName.toUpperCase(),
    attrs: { ...attrs },
    innerText,
    textContent: textContent || innerText,
    children,
    parentElement,
    disabled,
    click() {
      if (typeof onClick === 'function') onClick(this);
    },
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

test('aliexpressAdapter: matchesHost, getItemId, isFeedPage, split prices, +Shipping landed price, badges, and JSON-LD PDP', () => {
  assert.equal(aliexpressAdapter.matchesHost('www.aliexpress.com'), true);
  assert.equal(aliexpressAdapter.matchesHost('aliexpress.us'), true);
  assert.equal(aliexpressAdapter.matchesHost('m.aliexpress.ru'), true);
  assert.equal(aliexpressAdapter.matchesHost('example.com'), false);

  assert.equal(aliexpressAdapter.getItemId('https://www.aliexpress.com/item/1005006123456789.html?spm=a2g0o'), '1005006123456789');
  assert.equal(aliexpressAdapter.getItemId('https://www.aliexpress.us/i/1005009876543210.html'), '1005009876543210');
  assert.equal(aliexpressAdapter.getItemId('https://www.aliexpress.com/wholesale?productId=10050011223344'), '10050011223344');

  assert.equal(aliexpressAdapter.isFeedPage('/w/wholesale-rtx-4070.html'), true);
  assert.equal(aliexpressAdapter.isFeedPage('/item/1005006123456789.html'), false);
  assert.equal(aliexpressAdapter.isFeedPage('/i/1005006123456789.html'), false);

  const card1 = createMockElement({
    tagName: 'DIV',
    matchesSelectors: ['[class*="search-item-card" i]'],
    innerText: 'Choice\nOfficial Store\nXiaomi 15 Ultra 512GB\nTHB\n15,490\n.\n00\n+ Shipping: THB 250.00\nWelcome deal\n500+ sold\n4.9',
    children: [
      createMockElement({
        tagName: 'A',
        attrs: { href: '/item/1005006123456789.html', title: 'Xiaomi 15 Ultra 512GB' },
        matchesSelectors: ['a[href*="/item/"]', 'a[title]'],
      }),
      createMockElement({
        tagName: 'DIV',
        matchesSelectors: ['[class*="price" i]'],
        innerText: 'THB\n15,490\n.\n00',
      }),
    ],
  });

  const card2 = createMockElement({
    tagName: 'DIV',
    matchesSelectors: ['[class*="multi--container" i]'],
    innerText: 'Brand+\nRTX 4070 Super Graphics Card\nUS $\n429\n.\n99\nFree shipping\nShips from Thailand\n10K+ sold\n4.8',
    children: [
      createMockElement({
        tagName: 'A',
        attrs: { href: '/item/1005007778889990.html' },
        matchesSelectors: ['a[href*="/item/"]'],
      }),
      createMockElement({
        tagName: 'DIV',
        matchesSelectors: ['[class*="price" i]'],
        innerText: 'US $\n429\n.\n99',
      }),
    ],
  });

  const body = createMockElement({ tagName: 'BODY', children: [card1, card2] });
  const feedDoc = createMockDoc({ origin: 'https://www.aliexpress.com', pathname: '/wholesale', body });

  const pool = new Map();
  assert.equal(aliexpressAdapter.harvestVisibleCards(pool, feedDoc), 2);

  const item1 = pool.get('1005006123456789');
  assert.ok(item1);
  assert.equal(item1.priceValue, 15740);
  assert.equal(item1.isOfficialMall, true);
  assert.equal(item1.isPreferredSeller, true);
  assert.equal(item1.soldCount, 500);
  assert.equal(item1.rating, 4.9);
  assert.equal(item1.isOverseas, true);
  assert.ok(item1.nonPriceLines.some((l) => /welcome\s*deal/i.test(l)));

  const item2 = pool.get('1005007778889990');
  assert.ok(item2);
  assert.equal(item2.priceValue, 429.99);
  assert.equal(item2.isOfficialMall, true);
  assert.equal(item2.isOverseas, false);
  assert.equal(item2.soldCount, 10000);
  assert.equal(item2.rating, 4.8);

  const pdpDoc = createMockDoc({
    origin: 'https://www.aliexpress.com',
    pathname: '/item/1005006123456789.html',
    body: createMockElement({ tagName: 'BODY', innerText: 'Choice\nOfficial Store\n+ Shipping: THB 250.00' }),
    scripts: [
      JSON.stringify({
        '@type': 'Product',
        name: 'Xiaomi 15 Ultra 512GB Global',
        description: 'Official Global Version',
        brand: { name: 'Xiaomi' },
        aggregateRating: { ratingValue: '4.9' },
        offers: { '@type': 'Offer', price: '15490', priceCurrency: 'THB' },
      }),
    ],
  });

  const pdp = aliexpressAdapter.parseCurrentPdp(pdpDoc);
  assert.equal(pdp.status, 'ok');
  assert.equal(pdp.id, '1005006123456789');
  assert.equal(pdp.title, 'xiaomi 15 ultra 512gb global');
  assert.equal(pdp.priceAmount, 15740);
  assert.equal(pdp.rating, 4.9);
  assert.equal(pdp.isOfficialMall, true);
  assert.equal(pdp.isPreferredSeller, true);
  assert.equal(pdp.isOverseas, true);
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

test('shopeeAdapter: parseSearchApiPayload normalizes 100000x micro-units, bait ranges, soldCount, rating, and variations', () => {
  const payload = {
    data: {
      items: [
        {
          item_basic: {
            shopid: 111,
            itemid: 222,
            name: 'RTX 4060 8GB Gaming GPU',
            price: 189000000,
            price_min: 189000000,
            price_max: 949000000,
            historical_sold: 120,
            item_rating: { rating_star: 4.85 },
            shop_location: 'Bangkok',
            is_official_shop: true,
            shopee_verified: true,
            cb_option: 0,
            tier_variations: [
              { name: 'Model', options: ['GTX 1060 3GB', 'GTX 1660', 'RTX 4060 8GB OC'] },
            ],
          },
        },
        {
          shopid: 333,
          itemid: 444,
          name: 'USB Cable',
          price: 450000000,
          price_min: 450000000,
          price_max: 450000000,
          sold: 15,
          item_rating: { rating_star: 4.5 },
          cb_option: 1,
          tier_variations: [],
        },
      ],
    },
  };

  const parsed = shopeeAdapter.parseSearchApiPayload(payload, 'https://shopee.co.th');
  assert.equal(parsed.length, 2);

  const bait = parsed[0];
  assert.equal(bait.id, '111_222');
  assert.equal(bait.priceValue, 1890);
  assert.equal(bait.priceMin, 1890);
  assert.equal(bait.priceMax, 9490);
  assert.equal(bait.isBaitRange, true);
  assert.equal(bait.soldCount, 120);
  assert.equal(bait.rating, 4.85);
  assert.equal(bait.hasVariations, true);
  assert.equal(bait.isOfficialMall, true);
  assert.equal(bait.isPreferredSeller, true);
  assert.equal(bait.isOverseas, false);
  assert.deepEqual(bait.tierVariations[0].options, ['GTX 1060 3GB', 'GTX 1660', 'RTX 4060 8GB OC']);

  const clean = parsed[1];
  assert.equal(clean.id, '333_444');
  assert.equal(clean.priceValue, 4500);
  assert.equal(clean.priceMin, 4500);
  assert.equal(clean.priceMax, 4500);
  assert.equal(clean.isBaitRange, false);
  assert.equal(clean.soldCount, 15);
  assert.equal(clean.rating, 4.5);
  assert.equal(clean.hasVariations, false);
  assert.equal(clean.isOverseas, true);
});

test('shopeeAdapter: parsePdpApiPayload extracts normalized models[] with modelId, name, price, and stock', () => {
  const pdpJson = {
    data: {
      item: {
        shopid: 111,
        itemid: 222,
        title: 'RTX 4060 8GB Gaming GPU',
        description: 'Official warranty 3 years',
        brand: 'ASUS',
        shop_location: 'Nonthaburi',
        is_official_shop: true,
        historical_sold: 45,
        item_rating: { rating_star: 4.9 },
        tier_variations: [
          { name: 'Edition', options: ['GTX 1060 3GB', 'RTX 4060 8GB OC'] },
        ],
        models: [
          { modelid: 1001, name: 'GTX 1060 3GB', price: 189000000, stock: 5 },
          { modelid: 1002, price: 949000000, normal_stock: 2, extinfo: { tier_index: [1] } },
        ],
      },
    },
  };

  const pdp = shopeeAdapter.parsePdpApiPayload(pdpJson, 'https://shopee.co.th/product/111/222');
  assert.ok(pdp);
  assert.equal(pdp.id, '111_222');
  assert.equal(pdp.priceAmount, 1890);
  assert.equal(pdp.priceMax, 9490);
  assert.equal(pdp.isBaitRange, true);
  assert.equal(pdp.isSold, false);
  assert.equal(pdp.soldCount, 45);
  assert.equal(pdp.rating, 4.9);
  assert.equal(pdp.isOfficialMall, true);
  assert.deepEqual(pdp.models, [
    { modelId: 1001, name: 'GTX 1060 3GB', price: 1890, stock: 5, tierIndex: null, tierLabels: [] },
    { modelId: 1002, name: 'RTX 4060 8GB OC', price: 9490, stock: 2, tierIndex: [1], tierLabels: ['RTX 4060 8GB OC'] },
  ]);
});

test('shopeeAdapter: harvests single-line concatenated Shopee 2026 card DOM via aria-label and inline price/sold', () => {
  const link = createMockElement({
    tagName: 'A',
    attrs: {
      href: '/GTX1660-Ti-GIGABYTE-OC-i.777001.888001',
      'aria-label': 'View product: GTX1660 Ti GIGABYTE OC',
    },
    matchesSelectors: ['a[href*="-i."]', 'a[href*="/product/"]'],
  });
  const card = createMockElement({
    tagName: 'DIV',
    matchesSelectors: ['[data-sqe="item"]'],
    innerText: 'GTX1660 Ti GIGABYTE OC฿5,690ขายแล้ว 1 ชิ้น',
    children: [link],
  });
  const body = createMockElement({ tagName: 'BODY', children: [card] });
  const doc = createMockDoc({ origin: 'https://shopee.co.th', pathname: '/search', body });

  const pool = new Map();
  const added = shopeeAdapter.harvestVisibleCards(pool, doc);
  assert.equal(added, 1);

  const item = pool.get('777001_888001');
  assert.ok(item);
  assert.equal(item.title, 'gtx1660 ti gigabyte oc');
  assert.equal(item.priceValue, 5690);
  assert.equal(item.soldCount, 1);
});

test('shopeeAdapter: mini-page-controller pagination reads current/total pages and respects disabled <a> next button', () => {
  let clicked = false;
  const curEl = createMockElement({
    tagName: 'SPAN',
    matchesSelectors: ['.shopee-mini-page-controller__current'],
    innerText: '1',
  });
  const totalEl = createMockElement({
    tagName: 'SPAN',
    matchesSelectors: ['.shopee-mini-page-controller__total'],
    innerText: '2',
  });
  const enabledNext = createMockElement({
    tagName: 'A',
    attrs: { class: 'shopee-button-outline shopee-mini-page-controller__next-btn' },
    matchesSelectors: ['a.shopee-mini-page-controller__next-btn'],
    onClick: () => {
      clicked = true;
    },
  });
  const enabledDoc = createMockDoc({
    origin: 'https://shopee.co.th',
    pathname: '/search',
    body: createMockElement({ tagName: 'BODY', children: [curEl, totalEl, enabledNext] }),
  });

  assert.equal(shopeeAdapter.getCurrentPageNumber(enabledDoc), 1);
  assert.equal(shopeeAdapter.getTotalPages(enabledDoc), 2);
  assert.equal(shopeeAdapter.goToNextPage(enabledDoc), true);
  assert.equal(clicked, true);

  let disabledClicked = false;
  const disabledAriaNext = createMockElement({
    tagName: 'A',
    attrs: {
      'aria-disabled': 'true',
      class: 'shopee-button-outline shopee-button-outline--disabled shopee-mini-page-controller__next-btn',
    },
    matchesSelectors: ['a.shopee-mini-page-controller__next-btn'],
    onClick: () => {
      disabledClicked = true;
    },
  });
  const disabledAriaDoc = createMockDoc({
    origin: 'https://shopee.co.th',
    pathname: '/search',
    body: createMockElement({ tagName: 'BODY', children: [curEl, totalEl, disabledAriaNext] }),
  });
  assert.equal(shopeeAdapter.goToNextPage(disabledAriaDoc), false);
  assert.equal(disabledClicked, false);

  const disabledClassOnlyNext = createMockElement({
    tagName: 'A',
    attrs: { class: 'shopee-button-outline shopee-button-outline--disabled shopee-mini-page-controller__next-btn' },
    matchesSelectors: ['a.shopee-mini-page-controller__next-btn'],
    onClick: () => {
      disabledClicked = true;
    },
  });
  const disabledClassDoc = createMockDoc({
    origin: 'https://shopee.co.th',
    pathname: '/search',
    body: createMockElement({ tagName: 'BODY', children: [curEl, totalEl, disabledClassOnlyNext] }),
  });
  assert.equal(shopeeAdapter.goToNextPage(disabledClassDoc), false);
  assert.equal(disabledClicked, false);
});

test('shopeeAdapter: parsePdpApiPayload reads snake_case item_id/shop_id, has_stock/is_grayout with stock: null, and tierIndex/tierLabels', () => {
  const pdpJson = {
    data: {
      item: {
        shop_id: 901234,
        item_id: 567890,
        title: 'GPU Multi Option 2026',
        tier_variations: [
          { name: 'เลือกรุ่น', options: ['4060 3X', 'RTX 3070', '5070'] },
          { name: 'ระยะประกัน', options: ['ประกัน7วัน'] },
        ],
        models: [
          {
            model_id: 3001,
            name: '4060 3X,ประกัน7วัน',
            price: 1399000000,
            stock: null,
            has_stock: true,
            is_grayout: false,
            extinfo: { tier_index: [0, 0] },
          },
          {
            model_id: 3002,
            name: 'RTX 3070,ประกัน7วัน',
            price: 1159000000,
            stock: null,
            has_stock: true,
            is_grayout: true,
            extinfo: { tier_index: [1, 0] },
          },
          {
            model_id: 3003,
            price: 2990000000,
            stock: null,
            has_stock: false,
            is_grayout: false,
            extinfo: { tier_index: [2, 0] },
          },
        ],
      },
    },
  };

  const pdp = shopeeAdapter.parsePdpApiPayload(pdpJson, 'https://shopee.co.th/product/901234/567890');
  assert.ok(pdp);
  assert.equal(pdp.id, '901234_567890');
  assert.equal(pdp.isSold, false);
  assert.deepEqual(pdp.models, [
    {
      modelId: 3001,
      name: '4060 3X,ประกัน7วัน',
      price: 13990,
      stock: 1,
      tierIndex: [0, 0],
      tierLabels: ['4060 3X', 'ประกัน7วัน'],
    },
    {
      modelId: 3002,
      name: 'RTX 3070,ประกัน7วัน',
      price: 11590,
      stock: 0,
      tierIndex: [1, 0],
      tierLabels: ['RTX 3070', 'ประกัน7วัน'],
    },
    {
      modelId: 3003,
      name: '5070, ประกัน7วัน',
      price: 29900,
      stock: 0,
      tierIndex: [2, 0],
      tierLabels: ['5070', 'ประกัน7วัน'],
    },
  ]);
});

test('shopeeAdapter: autoSelectVariationOnPdp clicks target tier buttons and skips already-selected and aria-disabled buttons', async () => {
  const clicks = [];
  const btn4060 = createMockElement({
    tagName: 'BUTTON',
    attrs: { class: 'selection-box-unselected' },
    innerText: '4060 3X',
    matchesSelectors: ['button.selection-box-unselected'],
    onClick: () => clicks.push('4060 3X'),
  });
  const btnWarranty = createMockElement({
    tagName: 'BUTTON',
    attrs: { class: 'selection-box-unselected' },
    innerText: 'ประกัน7วัน',
    matchesSelectors: ['button.selection-box-unselected'],
    onClick: () => clicks.push('ประกัน7วัน'),
  });
  const btnDisabled5070 = createMockElement({
    tagName: 'BUTTON',
    attrs: { class: 'selection-box-unselected', 'aria-disabled': 'true' },
    innerText: '5070',
    matchesSelectors: ['button.selection-box-unselected'],
    onClick: () => clicks.push('5070'),
  });
  const doc1 = createMockDoc({
    origin: 'https://shopee.co.th',
    pathname: '/product/901234/567890',
    body: createMockElement({ tagName: 'BODY', children: [btn4060, btnWarranty, btnDisabled5070] }),
  });

  const res1 = await shopeeAdapter.autoSelectVariationOnPdp(
    { name: '4060 3X,ประกัน7วัน', tierLabels: ['4060 3X', 'ประกัน7วัน'] },
    [],
    doc1
  );
  assert.deepEqual(res1, {
    clicked: ['4060 3X', 'ประกัน7วัน'],
    alreadySelected: [],
    failed: [],
  });
  assert.deepEqual(clicks, ['4060 3X', 'ประกัน7วัน']);

  const clicks2 = [];
  const btnSelected4060 = createMockElement({
    tagName: 'BUTTON',
    attrs: { class: 'selection-box-selected' },
    innerText: '4060 3X',
    matchesSelectors: ['button.selection-box-selected'],
    onClick: () => clicks2.push('4060 3X'),
  });
  const btnUnselectedWarranty = createMockElement({
    tagName: 'BUTTON',
    attrs: { class: 'selection-box-unselected' },
    innerText: 'ประกัน7วัน',
    matchesSelectors: ['button.selection-box-unselected'],
    onClick: () => clicks2.push('ประกัน7วัน'),
  });
  const btnDisabledTarget = createMockElement({
    tagName: 'BUTTON',
    attrs: { class: 'selection-box-unselected', 'aria-disabled': 'true' },
    innerText: '5070',
    matchesSelectors: ['button.selection-box-unselected'],
    onClick: () => clicks2.push('5070'),
  });
  const doc2 = createMockDoc({
    origin: 'https://shopee.co.th',
    pathname: '/product/901234/567890',
    body: createMockElement({
      tagName: 'BODY',
      children: [btnSelected4060, btnUnselectedWarranty, btnDisabledTarget],
    }),
  });

  const res2 = await shopeeAdapter.autoSelectVariationOnPdp(
    { tierLabels: ['4060 3X', 'ประกัน7วัน', '5070'] },
    [],
    doc2
  );
  assert.deepEqual(res2, {
    clicked: ['ประกัน7วัน'],
    alreadySelected: ['4060 3X'],
    failed: ['5070'],
  });
  assert.deepEqual(clicks2, ['ประกัน7วัน']);
});

test('goToNextPage(): returns true and clicks enabled Next button, or false when disabled/missing across Shopee, Lazada, AliExpress', () => {
  const cases = [
    {
      name: 'shopeeAdapter',
      adapter: shopeeAdapter,
      origin: 'https://shopee.co.th',
      enabledSel: 'button.shopee-icon-button--right',
      disabledCls: 'shopee-button-solid--disabled',
    },
    {
      name: 'lazadaAdapter',
      adapter: lazadaAdapter,
      origin: 'https://www.lazada.co.th',
      enabledSel: '[title="Next Page"]',
      disabledCls: 'ant-pagination-disabled',
    },
    {
      name: 'aliexpressAdapter',
      adapter: aliexpressAdapter,
      origin: 'https://www.aliexpress.com',
      enabledSel: 'button[aria-label*="next" i]',
      disabledCls: 'comet-pagination-disabled',
    },
  ];

  for (const tc of cases) {
    let clicked = false;
    const enabledBtn = createMockElement({
      tagName: 'BUTTON',
      matchesSelectors: [tc.enabledSel],
      onClick: () => {
        clicked = true;
      },
    });
    const enabledDoc = createMockDoc({
      origin: tc.origin,
      pathname: '/search',
      body: createMockElement({ tagName: 'BODY', children: [enabledBtn] }),
    });
    assert.equal(tc.adapter.goToNextPage(enabledDoc), true, `${tc.name} should return true on enabled Next`);
    assert.equal(clicked, true, `${tc.name} should click enabled Next`);

    let disabledClicked = false;
    const disabledBtn = createMockElement({
      tagName: 'BUTTON',
      attrs: { 'aria-disabled': 'true', class: tc.disabledCls },
      disabled: true,
      matchesSelectors: [tc.enabledSel],
      onClick: () => {
        disabledClicked = true;
      },
    });
    const disabledDoc = createMockDoc({
      origin: tc.origin,
      pathname: '/search',
      body: createMockElement({ tagName: 'BODY', children: [disabledBtn] }),
    });
    assert.equal(tc.adapter.goToNextPage(disabledDoc), false, `${tc.name} should return false on disabled Next`);
    assert.equal(disabledClicked, false, `${tc.name} must not click disabled Next`);

    const missingDoc = createMockDoc({
      origin: tc.origin,
      pathname: '/search',
      body: createMockElement({ tagName: 'BODY', children: [] }),
    });
    assert.equal(tc.adapter.goToNextPage(missingDoc), false, `${tc.name} should return false when Next is missing`);
  }
});
