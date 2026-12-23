# Marketplace Deal Sniper

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![CI](https://github.com/Toncek/marketplace-deal-sniper/actions/workflows/ci.yml/badge.svg)](https://github.com/Toncek/marketplace-deal-sniper/actions/workflows/ci.yml)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-blue.svg)](#architecture)
[![Dual Build](https://img.shields.io/badge/build-Userscript%20%2B%20MV3%20Extension-7c3aed.svg)](#installation)

A **zero-dependency browser userscript, Manifest V3 extension, and deal-valuation engine** that hunts underpriced listings, filters out scams/defects/SKU-bait ads, and ranks true value across **Facebook Marketplace, Shopee, Lazada, AliExpress, Kaidee, Carousell, and eBay**.

Built with a **Universal Custom Regex & Rule Engine** so you can hunt **anything** — from flagship phones and `RTX 3060 12GB`-class GPUs to 32GB developer laptops, mirrorless cameras, or custom niche gear — using either built-in hardware valuation catalogs or your own include/exclude/defect rules with **Live Auto Market Median** pricing.

---

## Why Dual-Target (Userscript + MV3 Browser Extension)?

Instead of forcing a trade-off between quick sharing and a polished browser experience, `npm run build` compiles the same modular `src/` codebase into **both targets** with zero build dependencies:

| Target | Artifact | Best For | Cross-Site Sync |
| :--- | :--- | :--- | :--- |
| **Userscript** | [`dist/marketplace-deal-sniper.user.js`](./dist/marketplace-deal-sniper.user.js) | 1-click install in **Tampermonkey / Violentmonkey**, automatic `@updateURL` updates, mobile browsers | `GM_getValue` / `GM_setValue` + `localStorage` fallback |
| **MV3 Extension** | [`dist/extension/`](./dist/extension) | Clean **Chrome / Brave / Edge / Firefox** `Load unpacked` install with a toolbar popup & zero extra manager extension | `chrome.storage.local` + `localStorage` fallback |

---

## Installation

### Option 1: 1-Click Userscript (Tampermonkey / Violentmonkey)
1. Install [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. Choose either the **All-in-One** bundle or a lightweight **Standalone Per-Marketplace Userscript** (bundles only that site's adapter):

#### Standalone Per-Marketplace Userscripts

| Script | Scope | 1-Click Install |
| :--- | :--- | :--- |
| **Shopee Deal Sniper** | Shopee (`.co.th`, `.sg`, `.com.my`, `.ph`, `.vn`, `.co.id`, `.tw`, `.com.br`) | [Install `shopee-deal-sniper.user.js`](https://raw.githubusercontent.com/Toncek/marketplace-deal-sniper/main/dist/shopee-deal-sniper.user.js) |
| **FB Marketplace Deal Sniper** | Facebook Marketplace (`www`, `web`, `m.facebook.com`) | [Install `fb-marketplace-deal-sniper.user.js`](https://raw.githubusercontent.com/Toncek/marketplace-deal-sniper/main/dist/fb-marketplace-deal-sniper.user.js) |
| **Lazada Deal Sniper** | Lazada (`.co.th`, `.sg`, `.com.my`, `.com.ph`, `.vn`, `.co.id`) | [Install `lazada-deal-sniper.user.js`](https://raw.githubusercontent.com/Toncek/marketplace-deal-sniper/main/dist/lazada-deal-sniper.user.js) |
| **AliExpress Deal Sniper** | AliExpress (`aliexpress.com`, `aliexpress.us`) | [Install `aliexpress-deal-sniper.user.js`](https://raw.githubusercontent.com/Toncek/marketplace-deal-sniper/main/dist/aliexpress-deal-sniper.user.js) |
| **Marketplace Deal Sniper (All-in-One)** | All 7 marketplaces (FB, Shopee, Lazada, AliExpress, Kaidee, Carousell, eBay) | [Install `marketplace-deal-sniper.user.js`](https://raw.githubusercontent.com/Toncek/marketplace-deal-sniper/main/dist/marketplace-deal-sniper.user.js) |

### Option 2: Browser Extension (Manifest V3 — Load Unpacked)
1. Clone or download this repository (or run `npm run build` locally).
2. Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the [`dist/extension/`](./dist/extension) folder.
4. Visit any supported marketplace and use the floating sniper panel or toolbar popup.

---

## Architecture

```mermaid
flowchart LR
    subgraph Sites["Site Adapters (src/adapters/)"]
        FB["Facebook Marketplace<br/>(Deep __bbox Relay + Polite Fetch)"]
        SH["Shopee<br/>(Passive DOM + SKU Bait Filter)"]
        LZ["Lazada<br/>(Passive DOM + LazMall/JSON-LD)"]
        AE["AliExpress<br/>(Passive DOM + Split Price/Shipping)"]
        GC["Kaidee / Carousell / eBay<br/>(Semantic Cards + JSON-LD)"]
    end

    subgraph Pipeline["3-Step Pipeline (src/main.js)"]
        S1["1. Auto-Scroll & Harvest<br/>(Virtualized DOM Safe)"]
        S2["2. Verify Details<br/>(Prioritized Fetch or Live PDP)"]
        S3["3. Evaluate, Rank & Export<br/>(Badges + Split Modal + MD)"]
    end

    subgraph Core["Valuation & Rule Engine (src/core/)"]
        TX["Text & Clause-Aware Negation"]
        PR["Price & Bait-Range Resolver"]
        MT["Earliest-Position Catalog Matcher"]
        RL["Universal Regex & Live Median"]
        SC["Two-Pass Scorer & Scam Dampener"]
    end

    subgraph Profiles["Category Profiles (src/profiles/)"]
        P1["Smartphones (36 Flagships)"]
        P2["PC Components (31 GPUs & 16 CPUs)"]
        P3["Cameras (19 Bodies)"]
        P4["Custom Rules + Templates"]
    end

    Sites --> Pipeline
    Pipeline --> Core
    Profiles --> Core
```

---

## Universal Custom Rules (Hunt Anything)

Switch the profile dropdown to **`🎯 Custom Rules (Any Item)`** (or expand **`🎯 Regex & Rules`** on any built-in profile for quick `Extra Include` / `Extra Exclude` overrides):

### Example: Hunting an `RTX 3060 12GB`-Class GPU (12GB+ VRAM)
Built right in as the **`GPU ~RTX 3060 12GB Class`** template:

- **Include (`pattern => optional fair ฿`, or `0` for Auto Market Median):**
  ```text
  rtx\s*3060.*12\s*g => 6800
  rtx\s*3060(?!.*8\s*g) => 6800
  rx\s*67[05]0\s*xt => 7600
  rx\s*6800(?!\s*xt) => 9200
  (?:intel\s*)?arc\s*b580 => 8200
  rtx\s*4060\s*ti.*16\s*g => 12500
  ```
- **Strict Exclude** *(hard-blocks regardless of phrasing)*:
  `8gb, 8 g, laptop, notebook, prebuilt, ครบชุด, จัดสเปค, box only, กล่องเปล่า, เฉพาะกล่อง, ซาก`
- **Defect Exclude** *(negation-aware — `"ไม่เคยขุด ไม่ภาพลาย"` passes, while `"การ์ดขุด ภาพลาย"` is killed!)*:
  `ภาพลาย, artifact, error 43, โค้ด 43, ขุด, mining, รีบอล, อบชิป, เปิดไม่ติด, ภาพไม่ออก, no display`
- **Bonus Signals** *(+4 each, up to +14)*:
  `synnex, ascenti, strek, advice, jib, warranty, ประกัน, ครบกล่อง, ใบเสร็จ, receipt, 3 พัดลม`

### Live Auto Market Median
When `Target Fair Price` is `0` (or omitted on a custom line), the engine runs a **two-pass pool evaluation**:
1. **Pass 1** filters out scams, defects, bait ranges, and strict exclusions, then collects clean in-budget prices per target rule.
2. **Pass 2** computes a **10%-trimmed median** (`computeTrimmedMedian`) of the live feed and ranks every item by real savings below that live market median.

Custom rules and presets can be saved to cross-site storage or exported/imported as JSON.

---

## Supported Marketplaces

| Marketplace | Domains | Background Verification | Key Capabilities |
| :--- | :--- | :--- | :--- |
| **Facebook Marketplace** | `www.facebook.com`, `web.facebook.com`, `m.facebook.com` | Yes (polite 2-worker fetch, 420–680ms jitter, stops on HTTP 429) | Iterative 40+ level `__bbox` Relay JSON parser, `is_sold`/`is_pending` filter, `creation_time` freshness, seller age check, strikethrough & placeholder (`฿1`/`฿12,345`) real-price recovery |
| **Shopee** | `shopee.co.th`, `.sg`, `.com.my`, `.ph`, `.vn`, `.co.id` | Passive (DOM cards + active PDP) | Multi-SKU bait-range detection (`฿199 - ฿18,900`), Mall / Preferred badges, star rating, sold volume parsing (`1.2พัน` / `1.2k`), Overseas origin tag |
| **Lazada** | `lazada.co.th`, `.sg`, `.com.my`, `.com.ph`, `.vn`, `.co.id` | Passive (DOM cards + active PDP) | `[data-qa-locator="product-item"]` harvester, LazMall trust boost, rating/sold parsing, Overseas flag, JSON-LD PDP inspection |
| **AliExpress** | `aliexpress.com`, `*.aliexpress.com`, `aliexpress.us`, `*.aliexpress.us` | Passive (DOM cards + active PDP) | Split price-span joining, landed shipping cost addition, Choice / Official Store / Brand+ badges, rating & sold volume parsing, Welcome deal tagging, JSON-LD PDP inspection |
| **Kaidee / Carousell / eBay** | `kaidee.com`, `carousell.*`, `ebay.*` | Passive (DOM cards + active PDP) | Semantic listing card harvesting, JSON-LD `@type: Product`/`Offer` & OpenGraph metadata extraction |

### Shopee Multi-Page Pagination & Real SKU/Variation Price Resolution

Shopee search feeds frequently feature `"picture says RTX 4060, cheapest option is GTX 1060"` bait cards (e.g., `฿1,890 - ฿9,490`), where the low headline price belongs to a cheaper option or accessory. The sniper resolves these accurately without scraping protected endpoints or bypassing CAPTCHAs:

1. **Multi-Page Pagination:** During Step 1 on paged marketplaces (Shopee, Lazada, AliExpress), the collector scrolls the current page, harvests cards, and clicks the page's enabled Next button (`goToNextPage`) across up to `maxPages` pages.
2. **Passive `document-start` API Interception:** Both the userscripts (`@run-at document-start`) and MV3 extension (`"run_at": "document_start"`) wrap `fetch` and `XMLHttpRequest` before Shopee fires its search (`search_items`) and product (`pdp/get_pc`, `item/get`) requests, passively reading the browser's own JSON responses (converting Shopee's `100000x` micro-unit prices and extracting `tier_variations` and `models[]`).
3. **Tab-Based Option Verification & Cross-Tab Sync:** Unverified multi-option cards below the clean floor receive a `needsOptionCheck` (`check-options`) flag instead of being blindly discarded. Opening candidate product tabs (e.g., via `GM_openInTab`) lets the PDP tab capture exact per-SKU prices and stock, resolve the true matching variant (`resolveMatchingVariations`), reject bait listings whose target SKU is missing or out of stock (`bait-options-no-match`), and live-update the search tab cards and scores automatically via `GM_addValueChangeListener` / storage sync.

---

## Built-in Category Profiles

| Profile | Catalog Coverage | Hard Rejections | Tolerated Cosmetics / Imports | Valuation & Inquiry Signals |
| :--- | :--- | :--- | :--- | :--- |
| **Smartphones (Flagships)** | 36 models (Xiaomi 14/15/17 Ultra, OPPO Find X8/X9/X10 & X8 Ultra, Vivo X100/X200/X300 & X200 Ultra, Samsung S24–S26 Ultra, OnePlus 13/15, iQOO 13/15, POCO F7/F8, Honor Magic 7/8 Pro, Realme GT7/8 Pro) | Cracked/replaced/burned/lined screens, **camera lens scratches/cracks/blur**, carrier/finance locks, water/board repair, dead/parts, installment bait | **Frame/body scratches (`0` penalty)**, **cracked back glass (`🩹 Back Crack`, `-฿1,200` fair adjustment)**, **China ROM** (allowed when `Allow Import` is checked, benchmarked at `0.85×` Global fair price) | Storage (`128GB–1TB`), battery health %, TH Official vs CN ROM, warranty, BNIB/Mint, tailored TH inquiry (CN Google Play check vs TH Official) |
| **PC Components** | 31 desktop GPUs (RTX 50/40/30 series, RX 9000/7000/6800, Intel Arc B580) + 16 CPUs (Ryzen 9000/7000/5000X3D, Core Ultra, Intel 13th/14th Gen) | Dead/no display, artifacts, Error 43, reballed/mining, bent pins, empty boxes, **laptop/prebuilt guard** | Shroud/backplate cosmetic scuffs (`0` penalty), missing box (`-2`) | TH distributors (`Synnex`, `Ascenti`, `Strek`, `Advice`, `JIB`, `Ingram`), Box + Receipt, 16GB/12GB VRAM, FurMark/GPU-Z inquiry |
| **Cameras** | 19 mirrorless & compact bodies (Sony A7/A7C/A7R/FX3/FX30/A6700, Fujifilm X100VI/X-T5/X-S20/X-M5, Canon R5/R6 II/R8, Nikon Zf/Z6 III/Z8, Ricoh GR III/IIIx) | Lens/sensor fungus or haze, **scratched/cracked lens glass**, laser-burned sensor, shutter/IBIS errors | Body paint/corner wear (`0` penalty) | Shutter count (`<5k` bonus, `>80k` penalty), bundled kit/prime lens, TH warranty |
| **🎯 Custom Rules** | User-defined regex, keywords, or `pattern => fairPrice` + 3 built-in templates | User `Strict Exclude` + negation-aware `Defect Exclude` | User `Warn` keywords (`-3`) | User `Bonus` keywords (`+4`), Auto Live Market Median (`0`), JSON preset export/import |

---

## Anti-Scam & Valuation Highlights

- **Clause-Aware Thai/English Negation:** `"ไม่เคยเปลี่ยนจอ ไม่มีเบิร์น แต่มีจุดดำ"` correctly parses `"แต่"` (`but`) as a clause break and rejects the dead pixel, while `"เลนส์กล้องใสไร้รอย ไม่มีรอยขีดข่วน"` passes cleanly.
- **Earliest-Position Catalog Matching:** Prevents sellers who write `"ขาย S24 Ultra เพราะจะย้ายไป S25 Ultra"` from falsely matching S25 Ultra.
- **Multi-SKU & Placeholder Price Resolution:** Flags Shopee/Lazada `฿199 - ฿18,900` accessory-bait price ranges and recovers real cash prices from descriptions when Facebook sellers list `฿1`, `฿999`, or `฿12,345`.
- **Remote Scam-Zone Dampening:** Unverified or brand-new remote accounts offering suspiciously steep discounts (`>= 30%`) without local pickup (`Local Zones`), Official Mall, or Shop+COD are automatically dampened so verified deals surface first.
- **Trusted-Types CSP Safe UI:** Zero `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write` anywhere in the UI (`document.createElement` + `textContent` only).

---

## Development & Extending

### Prerequisites
- Node.js `>= 20` (zero external `npm` dependencies).

### Commands
```bash
npm run build   # Bundles src/ into dist/marketplace-deal-sniper.user.js and dist/extension/
npm test        # Runs node:test suites (core, rules, profiles, adapters, bundle)
npm run check   # Builds, runs node --check on bundles, and executes all tests
```

### Adding a New Category Profile or Site Adapter
- **New Category Profile:** Add a module in `src/profiles/` exporting `{ id, name, shortName, defaultBudget, catalog, rejectionRules, excludeContextRe, analyzeSignals, buildInquiryMessage }` and register it in `src/profiles/index.js`.
- **New Site Adapter:** Add a module in `src/adapters/` implementing `{ id, name, badge, supportsBackgroundFetch, matchesHost, isActivePage, isFeedPage, getItemId, harvestVisibleCards, getLiveTileMap, getScrollTarget, parseCurrentPdp }` and register it in `src/adapters/index.js` (plus `@match` patterns in `scripts/build.mjs`).

---

## Privacy & Responsible Use

- **100% Local Execution:** No backend server, no analytics, no telemetry. All listing filtering, caching, and rules stay inside your browser (`localStorage` / `GM_*` / `chrome.storage.local`).
- **No Personal Data Hardcoded:** `Local Zones` and `Home City` are user-configured in the panel and default to blank.
- **Respects Platform Boundaries:** Never bypasses CAPTCHAs, login walls, or anti-bot protections. Background detail verification is strictly rate-limited (`420–680ms` jitter, stops immediately on HTTP `429`) and disabled (`supportsBackgroundFetch: false`) on e-commerce sites where passive DOM inspection is appropriate.

## License

[MIT](./LICENSE) © 2026 Anton Skapik
