import { generateTopMarkdown } from '../core/scorer.js';
import { formatEnum } from '../core/text.js';

const MODAL_ID = 'mds-sniper-modal';
const STYLE_ID = 'mds-sniper-modal-style';

const SORT_OPTIONS = [
    { value: 'score_desc', label: 'True Best Deal Score' },
    { value: 'savings_desc', label: 'Most Saved ฿' },
    { value: 'discount_desc', label: 'Biggest % Below Market' },
    { value: 'spec_desc', label: 'Spec Tier First' },
    { value: 'price_asc', label: 'Price Low → High' },
    { value: 'weight_desc', label: 'Lightest Weight' },
];

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
            if (v == null) continue;
            if (k === 'textContent') {
                node.textContent = String(v);
            } else if (k === 'className') {
                node.className = String(v);
            } else if (k === 'style' && typeof v === 'object') {
                Object.assign(node.style, v);
            } else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'readOnly') {
                node[k] = Boolean(v);
            } else if (k === 'value') {
                node.value = String(v);
            } else if (k.startsWith('on') && typeof v === 'function') {
                node.addEventListener(k.slice(2).toLowerCase(), v);
            } else {
                node.setAttribute(k, String(v));
            }
        }
    }
    const list = Array.isArray(children) ? children : [children];
    for (const child of list) {
        if (child == null || child === false) continue;
        if (typeof child === 'string' || typeof child === 'number') {
            node.appendChild(document.createTextNode(String(child)));
        } else {
            node.appendChild(child);
        }
    }
    return node;
}

function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
#${MODAL_ID} {
  position: fixed;
  inset: 0;
  z-index: 2147483645;
  background: rgba(2, 6, 23, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12.5px;
  color: #e2e8f0;
  backdrop-filter: blur(5px);
}
#${MODAL_ID} * {
  box-sizing: border-box;
}
#${MODAL_ID} .mds-shell {
  width: min(1240px, 100%);
  height: min(88vh, 880px);
  background: #0f172a;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 14px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
#${MODAL_ID} .mds-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 14px;
  background: #1e293b;
  border-bottom: 1px solid rgba(148, 163, 184, 0.22);
}
#${MODAL_ID} .mds-counts {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-weight: 700;
  color: #f8fafc;
}
#${MODAL_ID} .mds-count-pill {
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: rgba(51, 65, 85, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.24);
}
#${MODAL_ID} .mds-top-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
#${MODAL_ID} .mds-select,
#${MODAL_ID} .mds-btn {
  background: #334155;
  color: #f8fafc;
  border: 1px solid rgba(148, 163, 184, 0.3);
  border-radius: 7px;
  padding: 5px 9px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
#${MODAL_ID} .mds-btn:hover:not(:disabled) {
  background: #475569;
}
#${MODAL_ID} .mds-btn-accent {
  background: #0284c7;
  border-color: rgba(56, 189, 248, 0.45);
}
#${MODAL_ID} .mds-btn-accent:hover:not(:disabled) {
  background: #0369a1;
}
#${MODAL_ID} .mds-btn-danger {
  background: rgba(185, 28, 28, 0.75);
  border-color: rgba(248, 113, 113, 0.4);
}
#${MODAL_ID} .mds-split {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(300px, 0.9fr);
}
@media (max-width: 860px) {
  #${MODAL_ID} .mds-split {
    grid-template-columns: 1fr;
    grid-template-rows: 1fr 0.7fr;
  }
}
#${MODAL_ID} .mds-left {
  padding: 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-right: 1px solid rgba(148, 163, 184, 0.18);
}
#${MODAL_ID} .mds-right {
  padding: 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: rgba(2, 6, 23, 0.35);
}
#${MODAL_ID} .mds-card {
  background: rgba(30, 41, 59, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
#${MODAL_ID} .mds-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
#${MODAL_ID} .mds-rank {
  font-weight: 800;
  font-size: 13px;
  color: #fbbf24;
}
#${MODAL_ID} .mds-tier {
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.18);
  color: #7dd3fc;
}
#${MODAL_ID} .mds-tier-steal {
  background: rgba(34, 197, 94, 0.22);
  color: #4ade80;
}
#${MODAL_ID} .mds-tier-hot {
  background: rgba(249, 115, 22, 0.22);
  color: #fb923c;
}
#${MODAL_ID} .mds-tier-caution {
  background: rgba(234, 179, 8, 0.22);
  color: #facc15;
}
#${MODAL_ID} .mds-link {
  color: #f8fafc;
  font-weight: 700;
  font-size: 13.5px;
  text-decoration: none;
}
#${MODAL_ID} .mds-link:hover {
  color: #38bdf8;
  text-decoration: underline;
}
#${MODAL_ID} .mds-price-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}
#${MODAL_ID} .mds-price {
  font-size: 15px;
  font-weight: 800;
  color: #4ade80;
}
#${MODAL_ID} .mds-savings {
  font-size: 12px;
  font-weight: 600;
  color: #86efac;
}
#${MODAL_ID} .mds-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 11.5px;
  color: #94a3b8;
}
#${MODAL_ID} .mds-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
#${MODAL_ID} .mds-tag {
  font-size: 10.5px;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(15, 23, 42, 0.75);
  border: 1px solid rgba(148, 163, 184, 0.2);
  color: #cbd5e1;
}
#${MODAL_ID} .mds-tag-real {
  background: rgba(22, 101, 52, 0.45);
  border-color: rgba(74, 222, 128, 0.45);
  color: #dcfce7;
  font-weight: 700;
}
#${MODAL_ID} .mds-tag-bait {
  background: rgba(154, 52, 18, 0.45);
  border-color: rgba(251, 146, 60, 0.5);
  color: #ffedd5;
  font-weight: 700;
}
#${MODAL_ID} .mds-tag-check {
  background: rgba(7, 89, 133, 0.5);
  border-color: rgba(56, 189, 248, 0.45);
  color: #e0f2fe;
  font-weight: 700;
}
#${MODAL_ID} .mds-snippet {
  font-size: 11.5px;
  color: #cbd5e1;
  background: rgba(15, 23, 42, 0.45);
  padding: 6px 8px;
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-word;
}
#${MODAL_ID} .mds-card-btns {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 2px;
}
#${MODAL_ID} .mds-inquiry-preview {
  width: 100%;
  min-height: 72px;
  background: #020617;
  color: #e2e8f0;
  border: 1px solid rgba(56, 189, 248, 0.35);
  border-radius: 6px;
  padding: 6px;
  font-size: 11.5px;
  font-family: inherit;
  resize: vertical;
}
#${MODAL_ID} .mds-md-preview {
  width: 100%;
  min-height: 240px;
  flex: 1;
  background: #020617;
  color: #cbd5e1;
  border: 1px solid rgba(148, 163, 184, 0.24);
  border-radius: 8px;
  padding: 8px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  resize: none;
}
#${MODAL_ID} .mds-section-title {
  font-weight: 700;
  font-size: 12px;
  color: #f8fafc;
}
#${MODAL_ID} .mds-killed-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-height: 240px;
  overflow-y: auto;
}
#${MODAL_ID} .mds-killed-item {
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(30, 41, 59, 0.55);
  border: 1px solid rgba(248, 113, 113, 0.22);
  font-size: 11px;
  color: #cbd5e1;
}
#${MODAL_ID} .mds-killed-reason {
  color: #fca5a5;
  font-weight: 700;
}
`;
    (document.head || document.documentElement).appendChild(style);
}

function getSortValue(entry) {
    const model = entry?.model || entry?.match || {};
    return {
        score: Number(entry?.score) || 0,
        savings: Number(entry?.savings) || -Infinity,
        discount: Number(entry?.discountPct) || -Infinity,
        tier: Number(model.tier) || 0,
        hwScore: Number(entry?.signals?.hwScore ?? model.specScore) || 0,
        price: Number(entry?.price ?? entry?.priceValue) || Infinity,
        weight: Number(model.weight) || 0,
    };
}

export function sortDealsByMode(items, sortMode = 'score_desc') {
    const list = Array.isArray(items) ? [...items] : [];
    return list.sort((a, b) => {
        const av = getSortValue(a);
        const bv = getSortValue(b);

        switch (sortMode) {
            case 'savings_desc':
                return (bv.savings - av.savings) || (bv.score - av.score);
            case 'discount_desc':
                return (bv.discount - av.discount) || (bv.score - av.score);
            case 'spec_desc':
                return (bv.tier - av.tier) || (bv.hwScore - av.hwScore) || (bv.score - av.score);
            case 'price_asc':
                return (av.price - bv.price) || (bv.score - av.score);
            case 'weight_desc':
                return (bv.weight - av.weight) || (bv.score - av.score);
            case 'score_desc':
            default:
                return (bv.score - av.score) || (bv.discount - av.discount) || (av.price - bv.price);
        }
    });
}

function formatBaht(n) {
    if (n == null || !Number.isFinite(Number(n))) return 'N/A';
    return `฿${Math.round(Number(n)).toLocaleString('en-US')}`;
}

function truncateText(text, maxLen = 220) {
    const str = String(text || '').replace(/\s+/g, ' ').trim();
    if (!str) return '';
    return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
}

/**
 * Create and manage the split results dashboard modal.
 */
export function createModal(options = {}) {
    const {
        state,
        saveState,
        onClearCache,
        onDismiss,
        onVerifyOne,
    } = options;

    let overlay = null;
    let currentPayload = {
        matches: [],
        killed: [],
        poolSize: 0,
        verifiedCount: 0,
        profile: null,
        adapter: null,
    };

    function close() {
        if (overlay) {
            overlay.remove();
            overlay = null;
        }
    }

    function renderContents() {
        if (!overlay) return;
        const sortMode = state?.sortMode || 'score_desc';
        const sorted = sortDealsByMode(currentPayload.matches, sortMode);
        const { killed = [], poolSize = 0, verifiedCount = 0, profile, adapter } = currentPayload;

        overlay.textContent = '';

        const copyMdBtn = el('button', {
            type: 'button',
            className: 'mds-btn',
            textContent: '📋 Copy Top 15 MD',
            onClick: async () => {
                const md = generateTopMarkdown(sorted, { limit: 15 });
                try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(md);
                        copyMdBtn.textContent = '✓ Copied MD';
                        setTimeout(() => { copyMdBtn.textContent = '📋 Copy Top 15 MD'; }, 1600);
                    }
                } catch {
                    copyMdBtn.textContent = 'See Right Pane';
                }
            },
        });

        const topbar = el('div', { className: 'mds-topbar' }, [
            el('div', { className: 'mds-counts' }, [
                el('span', { textContent: '📊 Deal Sniper Results' }),
                el('span', { className: 'mds-count-pill', textContent: `Matches: ${sorted.length}` }),
                el('span', { className: 'mds-count-pill', textContent: `Pool: ${poolSize}` }),
                el('span', { className: 'mds-count-pill', textContent: `Verified: ${verifiedCount}` }),
                el('span', { className: 'mds-count-pill', textContent: `Killed: ${killed.length}` }),
            ]),
            el('div', { className: 'mds-top-actions' }, [
                el('select', {
                    className: 'mds-select',
                    value: sortMode,
                    onChange: (e) => {
                        if (state) {
                            state.sortMode = e.target.value;
                            if (typeof saveState === 'function') saveState(state);
                        }
                        renderContents();
                    },
                }, SORT_OPTIONS.map((opt) => el('option', {
                    value: opt.value,
                    textContent: opt.label,
                    selected: opt.value === sortMode,
                }))),
                el('button', {
                    type: 'button',
                    className: 'mds-btn mds-btn-accent',
                    textContent: '↗ Open Top 3',
                    onClick: () => {
                        sorted.slice(0, 3).forEach((entry) => {
                            if (entry?.url) {
                                window.open(entry.url, '_blank', 'noopener,noreferrer');
                            }
                        });
                    },
                }),
                copyMdBtn,
                el('button', {
                    type: 'button',
                    className: 'mds-btn',
                    textContent: 'Clear Cache',
                    onClick: () => {
                        if (typeof onClearCache === 'function') onClearCache();
                    },
                }),
                el('button', {
                    type: 'button',
                    className: 'mds-btn mds-btn-danger',
                    textContent: '✕',
                    onClick: close,
                }),
            ]),
        ]);

        const leftPane = el('div', { className: 'mds-left' });
        if (sorted.length === 0) {
            leftPane.appendChild(el('div', {
                className: 'mds-card',
                textContent: 'No qualifying deals matched your current profile, budget, and filters.',
            }));
        } else {
            sorted.forEach((entry, idx) => {
                const cand = entry.candidate || {};
                const model = entry.model || entry.match || {};
                const tierLower = String(entry.tier || '').toLowerCase();
                const tierClass = tierLower === 'steal'
                    ? 'mds-tier mds-tier-steal'
                    : (tierLower === 'hot'
                        ? 'mds-tier mds-tier-hot'
                        : (tierLower === 'caution' ? 'mds-tier mds-tier-caution' : 'mds-tier'));

                const savingsText = entry.marketPrice && entry.savings != null
                    ? `Save ${formatBaht(entry.savings)} (${entry.discountPct >= 0 ? '-' : '+'}${Math.abs(Math.round(entry.discountPct * 100))}% vs ${formatBaht(entry.marketPrice)})`
                    : 'Fair market unknown';

                const specScore = entry.signals?.hwScore ?? model.specScore;
                const seller = cand.sellerName || cand.seller || '';
                const locationText = cand.location || '';
                const snippet = truncateText(cand.description || cand.bodyText || '');

                const tagNodes = [];
                if (entry.matchedVariantName) {
                    tagNodes.push(el('span', {
                        className: 'mds-tag mds-tag-real',
                        textContent: `✅ Real SKU: ${entry.matchedVariantName}`,
                    }));
                }
                if (entry.isBaitCard) {
                    const cardNote = entry.cheapestOverallPrice != null
                        ? ` (card ${formatBaht(entry.cheapestOverallPrice)})`
                        : '';
                    tagNodes.push(el('span', {
                        className: 'mds-tag mds-tag-bait',
                        textContent: `⚠️ Bait card${cardNote}`,
                    }));
                }
                if (entry.needsOptionCheck) {
                    tagNodes.push(el('span', {
                        className: 'mds-tag mds-tag-check',
                        textContent: '🔍 Check Options',
                    }));
                }
                if (entry.isLocal) tagNodes.push(el('span', { className: 'mds-tag', textContent: '📍 Local' }));
                if (entry.isMall) tagNodes.push(el('span', { className: 'mds-tag', textContent: '🏬 Mall' }));
                else if (entry.isPreferred) tagNodes.push(el('span', { className: 'mds-tag', textContent: '⭐ Preferred' }));

                const seenTags = new Set();
                for (const t of [...(entry.tags || []), ...(entry.signals?.tags || [])]) {
                    if (!t || seenTags.has(t)) continue;
                    if (entry.matchedVariantName && String(t).startsWith('✅ Real SKU:')) continue;
                    if (entry.isBaitCard && /^⚠️\s*Bait\s*Card$/i.test(String(t))) continue;
                    seenTags.add(t);
                    tagNodes.push(el('span', { className: 'mds-tag', textContent: t }));
                }
                for (const w of (entry.warnings || [])) {
                    tagNodes.push(el('span', { className: 'mds-tag', textContent: `⚠️ ${formatEnum(w)}` }));
                }

                const inquiryBox = el('textarea', {
                    className: 'mds-inquiry-preview',
                    readOnly: true,
                    style: { display: 'none' },
                });

                const inquiryBtn = el('button', {
                    type: 'button',
                    className: 'mds-btn',
                    textContent: '💬 Inquiry',
                    onClick: async () => {
                        const msg = profile && typeof profile.buildInquiryMessage === 'function'
                            ? profile.buildInquiryMessage(entry, state)
                            : `Hi, is ${entry.title || 'this item'} (${formatBaht(entry.price)}) still available?`;
                        inquiryBox.value = msg;
                        inquiryBox.style.display = inquiryBox.style.display === 'none' ? 'block' : 'none';
                        try {
                            if (navigator.clipboard && navigator.clipboard.writeText) {
                                await navigator.clipboard.writeText(msg);
                                inquiryBtn.textContent = '✓ Copied Inquiry';
                                setTimeout(() => { inquiryBtn.textContent = '💬 Inquiry'; }, 1600);
                            }
                        } catch {
                            // Preview textarea remains visible for manual copy
                        }
                    },
                });

                const cardButtons = [inquiryBtn];
                if (adapter && adapter.supportsBackgroundFetch) {
                    const verifyBtn = el('button', {
                        type: 'button',
                        className: 'mds-btn',
                        textContent: '↻ Verify',
                        onClick: async () => {
                            if (typeof onVerifyOne !== 'function') return;
                            verifyBtn.disabled = true;
                            verifyBtn.textContent = '↻ ...';
                            await onVerifyOne(entry);
                        },
                    });
                    cardButtons.push(verifyBtn);
                } else if (adapter && adapter.supportsOptionVerification) {
                    const verifyOptBtn = el('button', {
                        type: 'button',
                        className: 'mds-btn mds-btn-accent',
                        textContent: '🔍 Verify',
                        onClick: async () => {
                            if (typeof onVerifyOne === 'function') {
                                await onVerifyOne(entry);
                            } else if (entry?.url) {
                                if (typeof GM_openInTab === 'function') {
                                    GM_openInTab(entry.url, { active: false, insert: true });
                                } else {
                                    window.open(entry.url, '_blank', 'noopener,noreferrer');
                                }
                            }
                            verifyOptBtn.textContent = '↗ Opened Tab';
                            setTimeout(() => { verifyOptBtn.textContent = '🔍 Verify'; }, 1800);
                        },
                    });
                    cardButtons.push(verifyOptBtn);
                }

                cardButtons.push(el('button', {
                    type: 'button',
                    className: 'mds-btn',
                    textContent: '✕ Dismiss',
                    onClick: () => {
                        if (typeof onDismiss === 'function') onDismiss(entry);
                    },
                }));

                const card = el('div', { className: 'mds-card' }, [
                    el('div', { className: 'mds-card-head' }, [
                        el('span', { className: 'mds-rank', textContent: `#${idx + 1} ★${Math.round(entry.score || 0)}` }),
                        el('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, [
                            model.name ? el('span', { className: 'mds-tag', textContent: model.name }) : null,
                            el('span', { className: tierClass, textContent: formatEnum(entry.tier) }),
                        ]),
                    ]),
                    el('a', {
                        className: 'mds-link',
                        href: entry.url || '#',
                        target: '_blank',
                        rel: 'noopener noreferrer',
                        textContent: entry.title || model.name || `Listing ${entry.id}`,
                    }),
                    el('div', { className: 'mds-price-line' }, [
                        el('span', { className: 'mds-price', textContent: formatBaht(entry.price) }),
                        el('span', { className: 'mds-savings', textContent: savingsText }),
                    ]),
                    el('div', { className: 'mds-meta' }, [
                        specScore != null ? el('span', { textContent: `Spec: ${specScore}` }) : null,
                        locationText ? el('span', { textContent: `📍 ${locationText}` }) : null,
                        seller ? el('span', { textContent: `👤 ${seller}` }) : null,
                        cand.enriched ? el('span', { textContent: '✓ Verified' }) : null,
                    ]),
                    tagNodes.length > 0 ? el('div', { className: 'mds-tags' }, tagNodes) : null,
                    snippet ? el('div', { className: 'mds-snippet', textContent: snippet }) : null,
                    el('div', { className: 'mds-card-btns' }, cardButtons),
                    inquiryBox,
                ]);

                leftPane.appendChild(card);
            });
        }

        const mdPreview = el('textarea', {
            className: 'mds-md-preview',
            readOnly: true,
            value: generateTopMarkdown(sorted, { limit: 15 }),
        });

        const killedList = el('div', { className: 'mds-killed-list' });
        const killedSample = killed.slice(0, 40);
        if (killedSample.length === 0) {
            killedList.appendChild(el('div', {
                className: 'mds-killed-item',
                textContent: 'No filtered / rejected items in this run.',
            }));
        } else {
            for (const k of killedSample) {
                const reason = formatEnum(k.rejectReason || 'rejected');
                const priceText = k.price != null ? ` (${formatBaht(k.price)})` : '';
                killedList.appendChild(el('div', { className: 'mds-killed-item' }, [
                    el('span', { className: 'mds-killed-reason', textContent: `[${reason}] ` }),
                    el('span', { textContent: `${truncateText(k.title || k.id, 90)}${priceText}` }),
                ]));
            }
        }

        const rightPane = el('div', { className: 'mds-right' }, [
            el('div', { className: 'mds-section-title', textContent: 'Markdown Export Preview (Top 15)' }),
            mdPreview,
            el('div', { className: 'mds-section-title', textContent: `Killed Traps Audit (${killed.length} total, showing ${killedSample.length})` }),
            killedList,
        ]);

        const shell = el('div', { className: 'mds-shell' }, [
            topbar,
            el('div', { className: 'mds-split' }, [leftPane, rightPane]),
        ]);

        overlay.appendChild(shell);
    }

    function open(payload = {}) {
        ensureStyles();
        currentPayload = {
            ...currentPayload,
            ...payload,
        };

        const existing = document.getElementById(MODAL_ID);
        if (existing) existing.remove();

        overlay = el('div', {
            id: MODAL_ID,
            onClick: (e) => {
                if (e.target === overlay) close();
            },
        });
        overlay.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Escape') close();
        });

        renderContents();
        document.body.appendChild(overlay);
    }

    function update(payload = {}) {
        currentPayload = {
            ...currentPayload,
            ...payload,
        };
        if (overlay) {
            renderContents();
        }
    }

    return {
        open,
        update,
        close,
        isOpen: () => Boolean(overlay && document.getElementById(MODAL_ID)),
    };
}

export default createModal;
