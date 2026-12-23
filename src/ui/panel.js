import { PROFILE_LIST, PROFILES, CUSTOM_TEMPLATES } from '../profiles/index.js';
import { compileUserPattern, parseWeightedTargets } from '../core/rules.js';

const PANEL_ID = 'mds-sniper-panel';
const STYLE_ID = 'mds-sniper-panel-style';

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

function isolateKeyboardEvents(root) {
    const stopIfField = (e) => {
        const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
            e.stopPropagation();
        }
    };
    root.addEventListener('keydown', stopIfField, false);
    root.addEventListener('keyup', stopIfField, false);
    root.addEventListener('keypress', stopIfField, false);
}

function validatePatternIndicator(raw, multilineWeighted = false) {
    const text = String(raw || '').trim();
    if (!text) {
        return { ok: null, text: 'Optional' };
    }

    if (multilineWeighted) {
        const targets = parseWeightedTargets(text);
        const bad = targets.find((t) => t && t.error);
        if (bad) {
            return { ok: false, text: `Invalid: ${bad.error}` };
        }
        return { ok: true, text: `${targets.length} rule${targets.length === 1 ? '' : 's'} valid` };
    }

    const compiled = compileUserPattern(text);
    if (!compiled || compiled.error) {
        return { ok: false, text: compiled?.error || 'Invalid pattern' };
    }
    if (compiled.regex instanceof RegExp) {
        return { ok: true, text: `Valid (${compiled.terms?.length || 1})` };
    }
    return { ok: false, text: 'Invalid pattern' };
}

function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
#${PANEL_ID} {
  position: fixed;
  top: 72px;
  right: 16px;
  width: 344px;
  max-width: calc(100vw - 24px);
  max-height: calc(100vh - 88px);
  display: flex;
  flex-direction: column;
  z-index: 2147483640;
  background: rgba(15, 23, 42, 0.96);
  color: #e2e8f0;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 12px;
  box-shadow: 0 18px 42px rgba(2, 6, 23, 0.65);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12px;
  line-height: 1.4;
  box-sizing: border-box;
  backdrop-filter: blur(8px);
}
#${PANEL_ID} * {
  box-sizing: border-box;
}
#${PANEL_ID}.mds-hidden {
  display: none !important;
}
#${PANEL_ID} .mds-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 9px 11px;
  background: rgba(30, 41, 59, 0.95);
  border-bottom: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 12px 12px 0 0;
  cursor: grab;
  user-select: none;
}
#${PANEL_ID}.mds-minimized .mds-header {
  border-bottom: none;
  border-radius: 12px;
}
#${PANEL_ID} .mds-header:active {
  cursor: grabbing;
}
#${PANEL_ID} .mds-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
#${PANEL_ID} .mds-title {
  font-weight: 700;
  font-size: 12.5px;
  color: #f8fafc;
  white-space: nowrap;
}
#${PANEL_ID} .mds-badge {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.16);
  color: #7dd3fc;
  border: 1px solid rgba(56, 189, 248, 0.35);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
#${PANEL_ID} .mds-hdr-btns {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
#${PANEL_ID} .mds-hdr-btn {
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(51, 65, 85, 0.7);
  color: #e2e8f0;
  border-radius: 6px;
  padding: 3px 7px;
  font-size: 11px;
  cursor: pointer;
}
#${PANEL_ID} .mds-hdr-btn:hover {
  background: rgba(71, 85, 105, 0.9);
}
#${PANEL_ID} .mds-body {
  padding: 10px 11px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
#${PANEL_ID}.mds-minimized .mds-body {
  display: none;
}
#${PANEL_ID} .mds-label {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11px;
  color: #94a3b8;
  font-weight: 600;
}
#${PANEL_ID} .mds-input,
#${PANEL_ID} .mds-select,
#${PANEL_ID} .mds-textarea {
  width: 100%;
  background: rgba(15, 23, 42, 0.9);
  color: #f1f5f9;
  border: 1px solid rgba(148, 163, 184, 0.3);
  border-radius: 6px;
  padding: 5px 7px;
  font-size: 12px;
  font-family: inherit;
  outline: none;
}
#${PANEL_ID} .mds-textarea {
  min-height: 54px;
  resize: vertical;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
}
#${PANEL_ID} .mds-input:focus,
#${PANEL_ID} .mds-select:focus,
#${PANEL_ID} .mds-textarea:focus {
  border-color: #38bdf8;
}
#${PANEL_ID} .mds-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}
#${PANEL_ID} .mds-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
#${PANEL_ID} .mds-drawer-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(30, 41, 59, 0.8);
  color: #e2e8f0;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}
#${PANEL_ID} .mds-drawer {
  display: none;
  flex-direction: column;
  gap: 7px;
  padding: 8px;
  border-radius: 8px;
  background: rgba(2, 6, 23, 0.45);
  border: 1px solid rgba(148, 163, 184, 0.2);
}
#${PANEL_ID} .mds-drawer.mds-open {
  display: flex;
}
#${PANEL_ID} .mds-ind-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
#${PANEL_ID} .mds-ind {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
}
#${PANEL_ID} .mds-ind-ok {
  color: #4ade80;
  background: rgba(34, 197, 94, 0.14);
}
#${PANEL_ID} .mds-ind-bad {
  color: #f87171;
  background: rgba(239, 68, 68, 0.16);
}
#${PANEL_ID} .mds-ind-idle {
  color: #94a3b8;
  background: rgba(148, 163, 184, 0.12);
}
#${PANEL_ID} .mds-toggles {
  display: grid;
  grid-template-columns: 1fr;
  gap: 4px;
}
#${PANEL_ID} .mds-check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: #cbd5e1;
  cursor: pointer;
}
#${PANEL_ID} .mds-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
#${PANEL_ID} .mds-btn {
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 7px;
  padding: 7px 8px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  color: #f8fafc;
  background: rgba(51, 65, 85, 0.85);
  text-align: center;
}
#${PANEL_ID} .mds-btn:hover:not(:disabled) {
  background: rgba(71, 85, 105, 0.95);
}
#${PANEL_ID} .mds-btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}
#${PANEL_ID} .mds-btn-primary {
  background: linear-gradient(135deg, #0284c7, #2563eb);
  border-color: rgba(56, 189, 248, 0.5);
}
#${PANEL_ID} .mds-btn-primary:hover:not(:disabled) {
  background: linear-gradient(135deg, #0369a1, #1d4ed8);
}
#${PANEL_ID} .mds-btn-sm {
  padding: 4px 7px;
  font-size: 11px;
}
#${PANEL_ID} .mds-preset-row {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
#${PANEL_ID} .mds-status {
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(30, 41, 59, 0.75);
  border: 1px solid rgba(148, 163, 184, 0.18);
  font-size: 11px;
  color: #cbd5e1;
  word-break: break-word;
}
.mds-card-badge {
  position: relative;
  z-index: 2;
  margin-top: 4px;
  padding: 3px 6px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  line-height: 1.3;
  display: inline-block;
}
`;
    (document.head || document.documentElement).appendChild(style);
}

/**
 * Create and manage the floating Trusted-Types-safe control panel.
 *
 * @param {object} options
 */
export function createPanel(options = {}) {
    const {
        state,
        adapter,
        saveState,
        onResetPool,
        onProfileChange,
        onStateChange,
        onStep1,
        onStep2,
        onStep3,
        onAutoRun,
        getCounts,
    } = options;

    let root = null;
    let currentAdapter = adapter;
    let currentPathname = typeof location !== 'undefined' ? location.pathname : '';
    let drawerOpen = false;
    let importOpen = false;
    let visible = true;
    let busy = false;
    let listenerRegistered = false;

    const refs = {};

    function persist() {
        if (typeof saveState === 'function') {
            saveState(state);
        }
    }

    function applyMinimizedUi() {
        if (!root) return;
        root.classList.toggle('mds-minimized', Boolean(state.minimized));
        if (refs.minBtn) {
            refs.minBtn.textContent = state.minimized ? '▢' : '—';
            refs.minBtn.setAttribute('title', state.minimized ? 'Expand panel' : 'Minimize panel');
        }
    }

    function updateIndicator(indNode, rawValue, multilineWeighted = false) {
        if (!indNode) return;
        const res = validatePatternIndicator(rawValue, multilineWeighted);
        indNode.textContent = res.text;
        indNode.className = 'mds-ind ' + (
            res.ok === true ? 'mds-ind-ok' : (res.ok === false ? 'mds-ind-bad' : 'mds-ind-idle')
        );
    }

    function populateTemplateSelect() {
        const sel = refs.templateSelect;
        if (!sel) return;
        sel.textContent = '';

        const tplGroup = el('optgroup', { label: 'Built-in Templates' });
        for (const tpl of Object.values(CUSTOM_TEMPLATES)) {
            tplGroup.appendChild(el('option', {
                value: `tpl:${tpl.id}`,
                textContent: tpl.name,
            }));
        }
        sel.appendChild(tplGroup);

        const saved = state.savedPresets && typeof state.savedPresets === 'object'
            ? Object.entries(state.savedPresets)
            : [];
        if (saved.length > 0) {
            const presetGroup = el('optgroup', { label: 'Saved Presets' });
            for (const [key, preset] of saved) {
                presetGroup.appendChild(el('option', {
                    value: `preset:${key}`,
                    textContent: preset?.name || key,
                }));
            }
            sel.appendChild(presetGroup);
        }

        const activeTpl = state.customRules?.templateId;
        if (activeTpl && state.savedPresets?.[activeTpl]) {
            sel.value = `preset:${activeTpl}`;
        } else if (activeTpl && CUSTOM_TEMPLATES[activeTpl]) {
            sel.value = `tpl:${activeTpl}`;
        }
    }

    function syncDrawerVisibility() {
        const isCustom = state.profileId === 'custom';
        if (refs.builtinRulesBox) {
            refs.builtinRulesBox.style.display = isCustom ? 'none' : 'flex';
        }
        if (refs.customRulesBox) {
            refs.customRulesBox.style.display = isCustom ? 'flex' : 'none';
        }
        if (refs.drawer) {
            refs.drawer.classList.toggle('mds-open', drawerOpen);
        }
        if (refs.drawerToggleBtn) {
            refs.drawerToggleBtn.textContent = `🎯 Regex & Rules ${drawerOpen ? '▾' : '▸'}`;
        }
    }

    function isPagedSite() {
        return currentAdapter?.paginationMode === 'paged';
    }

    function syncStep1Button() {
        const btn = refs.step1Btn;
        if (!btn) return;
        if (isPagedSite()) {
            const pages = Math.min(25, Math.max(1, Number(state.maxPages) || 5));
            btn.textContent = `1️⃣ Collect ${pages} Pages`;
        } else {
            const sec = Math.max(1, Number(state.scrollSec) || 25);
            btn.textContent = `1️⃣ Collect (${sec}s Scroll)`;
        }
    }

    function syncPaginationUi() {
        const paged = isPagedSite();
        if (refs.scrollOrPagesLabel) {
            refs.scrollOrPagesLabel.textContent = paged ? 'Pages' : 'Sec';
        }
        if (refs.scrollSec) {
            if (paged) {
                refs.scrollSec.min = '1';
                refs.scrollSec.max = '25';
                refs.scrollSec.value = String(Math.min(25, Math.max(1, Number(state.maxPages) || 5)));
            } else {
                refs.scrollSec.min = '1';
                refs.scrollSec.max = '300';
                refs.scrollSec.value = String(Math.max(1, Number(state.scrollSec) || 25));
            }
        }
        if (refs.autoCloseRow) {
            const showAutoClose = paged || Boolean(currentAdapter?.supportsOptionVerification);
            refs.autoCloseRow.style.display = showAutoClose ? 'flex' : 'none';
        }
        if (refs.autoSelectVariationRow) {
            refs.autoSelectVariationRow.style.display = currentAdapter?.supportsOptionVerification ? 'flex' : 'none';
        }
        syncStep1Button();
    }

    function syncStep2Button() {
        const btn = refs.step2Btn;
        if (!btn) return;
        const supportsFetch = Boolean(currentAdapter && currentAdapter.supportsBackgroundFetch);
        const supportsOptionVerify = Boolean(currentAdapter && currentAdapter.supportsOptionVerification);
        const isPdp = Boolean(
            currentAdapter &&
            typeof currentAdapter.isFeedPage === 'function' &&
            !currentAdapter.isFeedPage(currentPathname)
        );

        if (supportsFetch) {
            btn.disabled = busy;
            btn.textContent = '2️⃣ Verify Details';
        } else if (isPdp) {
            btn.disabled = busy;
            btn.textContent = '2️⃣ Read Active PDP';
        } else if (supportsOptionVerify) {
            btn.disabled = busy;
            btn.textContent = '2️⃣ Verify Options (Open 3 Tabs)';
        } else {
            btn.disabled = true;
            btn.textContent = '2️⃣ Verify Details (Passive on this site)';
        }
    }

    function syncFromState() {
        if (!root) return;
        if (refs.profileSelect) refs.profileSelect.value = state.profileId || 'smartphones';
        if (refs.minPrice) refs.minPrice.value = state.minPrice ?? '';
        if (refs.maxPrice) refs.maxPrice.value = state.maxPrice ?? '';
        if (refs.maxRead) refs.maxRead.value = state.maxDescReads ?? 120;
        if (refs.localZones) {
            refs.localZones.value = Array.isArray(state.localZones)
                ? state.localZones.join(', ')
                : (state.localZones || '');
        }
        if (refs.homeCity) refs.homeCity.value = state.homeCity || '';

        if (refs.extraInclude) {
            refs.extraInclude.value = state.extraInclude || '';
            updateIndicator(refs.extraIncludeInd, state.extraInclude, false);
        }
        if (refs.extraExclude) {
            refs.extraExclude.value = state.extraExclude || '';
            updateIndicator(refs.extraExcludeInd, state.extraExclude, false);
        }

        const cr = state.customRules || {};
        populateTemplateSelect();
        if (refs.customInclude) {
            refs.customInclude.value = cr.include || '';
            updateIndicator(refs.customIncludeInd, cr.include, true);
        }
        if (refs.customMustAlso) {
            refs.customMustAlso.value = cr.mustAlso || '';
            updateIndicator(refs.customMustAlsoInd, cr.mustAlso, false);
        }
        if (refs.customExcludeStrict) {
            refs.customExcludeStrict.value = cr.excludeStrict || '';
            updateIndicator(refs.customExcludeStrictInd, cr.excludeStrict, false);
        }
        if (refs.customExcludeDefects) {
            refs.customExcludeDefects.value = cr.excludeDefects || '';
            updateIndicator(refs.customExcludeDefectsInd, cr.excludeDefects, false);
        }
        if (refs.customBonus) {
            refs.customBonus.value = cr.bonus || '';
            updateIndicator(refs.customBonusInd, cr.bonus, false);
        }
        if (refs.customFairPrice) {
            refs.customFairPrice.value = cr.targetFairPrice ?? 0;
        }

        if (refs.safeOnly) refs.safeOnly.checked = Boolean(state.safeOnly);
        if (refs.allowImport) refs.allowImport.checked = Boolean(state.allowImport);
        if (refs.hideDupes) refs.hideDupes.checked = Boolean(state.hideDupes);
        if (refs.hideNonMatching) refs.hideNonMatching.checked = Boolean(state.hidePageNonMatches);
        if (refs.autoCloseTabs) refs.autoCloseTabs.checked = Boolean(state.autoCloseVerifiedTabs);
        if (refs.autoSelectVariation) {
            refs.autoSelectVariation.checked = state.autoSelectVariation !== false;
        }

        applyMinimizedUi();
        syncDrawerVisibility();
        syncPaginationUi();
        syncStep2Button();
    }

    function attachDrag(headerEl) {
        let dragging = false;
        let startX = 0;
        let startY = 0;
        let origLeft = 0;
        let origTop = 0;

        headerEl.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            if (e.target && e.target.closest('button')) return;
            dragging = true;
            const rect = root.getBoundingClientRect();
            startX = e.clientX;
            startY = e.clientY;
            origLeft = rect.left;
            origTop = rect.top;
            root.style.right = 'auto';
            root.style.left = `${origLeft}px`;
            root.style.top = `${origTop}px`;
            e.preventDefault();
        });

        window.addEventListener('mousemove', (e) => {
            if (!dragging || !root) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            const maxLeft = Math.max(0, window.innerWidth - root.offsetWidth);
            const maxTop = Math.max(0, window.innerHeight - 44);
            const nextLeft = Math.min(maxLeft, Math.max(0, origLeft + dx));
            const nextTop = Math.min(maxTop, Math.max(0, origTop + dy));
            root.style.left = `${nextLeft}px`;
            root.style.top = `${nextTop}px`;
        });

        window.addEventListener('mouseup', () => {
            dragging = false;
        });
    }

    function buildDom() {
        ensureStyles();
        const existing = document.getElementById(PANEL_ID);
        if (existing) existing.remove();

        refs.adapterBadge = el('span', {
            className: 'mds-badge',
            textContent: currentAdapter?.badge || currentAdapter?.name || 'Marketplace',
        });

        refs.resetBtn = el('button', {
            type: 'button',
            className: 'mds-hdr-btn',
            textContent: 'Reset Pool',
            onClick: () => {
                if (typeof onResetPool === 'function') onResetPool();
            },
        });

        refs.minBtn = el('button', {
            type: 'button',
            className: 'mds-hdr-btn',
            textContent: state.minimized ? '▢' : '—',
            onClick: () => {
                state.minimized = !state.minimized;
                applyMinimizedUi();
                persist();
            },
        });

        const header = el('div', { className: 'mds-header' }, [
            el('div', { className: 'mds-title-wrap' }, [
                el('span', { className: 'mds-title', textContent: '🎯 Deal Sniper' }),
                refs.adapterBadge,
            ]),
            el('div', { className: 'mds-hdr-btns' }, [refs.resetBtn, refs.minBtn]),
        ]);

        // Profile selector
        refs.profileSelect = el('select', {
            className: 'mds-select',
            onChange: (e) => {
                const nextId = e.target.value;
                state.profileId = nextId;
                state.activeProfile = nextId;
                const prof = PROFILES[nextId];
                if (!state.customBudget && prof && prof.defaultBudget) {
                    state.minPrice = prof.defaultBudget.minPrice;
                    state.maxPrice = prof.defaultBudget.maxPrice;
                }
                persist();
                syncFromState();
                if (typeof onProfileChange === 'function') onProfileChange(nextId);
            },
        }, PROFILE_LIST.map((p) => el('option', {
            value: p.id,
            textContent: p.name,
        })));

        // Config row
        refs.minPrice = el('input', {
            type: 'number',
            className: 'mds-input',
            min: '0',
            onInput: (e) => {
                const n = Number(e.target.value);
                state.minPrice = Number.isFinite(n) && n >= 0 ? n : 0;
                state.customBudget = true;
                persist();
                if (typeof onStateChange === 'function') onStateChange('budget');
            },
        });
        refs.maxPrice = el('input', {
            type: 'number',
            className: 'mds-input',
            min: '0',
            onInput: (e) => {
                const n = Number(e.target.value);
                state.maxPrice = Number.isFinite(n) && n >= 0 ? n : 0;
                state.customBudget = true;
                persist();
                if (typeof onStateChange === 'function') onStateChange('budget');
            },
        });
        refs.scrollOrPagesLabel = el('span', {
            textContent: isPagedSite() ? 'Pages' : 'Sec',
        });
        refs.scrollSec = el('input', {
            type: 'number',
            className: 'mds-input',
            min: '1',
            max: isPagedSite() ? '25' : '300',
            onInput: (e) => {
                const n = Number(e.target.value);
                if (isPagedSite()) {
                    state.maxPages = Number.isFinite(n) && n >= 1 ? Math.min(25, Math.round(n)) : 5;
                } else {
                    state.scrollSec = Number.isFinite(n) && n >= 1 ? Math.round(n) : 25;
                }
                syncStep1Button();
                persist();
            },
        });
        refs.maxRead = el('input', {
            type: 'number',
            className: 'mds-input',
            min: '1',
            max: '500',
            onInput: (e) => {
                const n = Number(e.target.value);
                state.maxDescReads = Number.isFinite(n) && n >= 1 ? Math.round(n) : 120;
                persist();
            },
        });

        const configRow = el('div', { className: 'mds-grid-4' }, [
            el('label', { className: 'mds-label' }, ['Min ฿', refs.minPrice]),
            el('label', { className: 'mds-label' }, ['Max ฿', refs.maxPrice]),
            el('label', { className: 'mds-label' }, [refs.scrollOrPagesLabel, refs.scrollSec]),
            el('label', { className: 'mds-label' }, ['MaxRead', refs.maxRead]),
        ]);

        // Location row
        refs.localZones = el('input', {
            type: 'text',
            className: 'mds-input',
            placeholder: 'e.g. Bangkok, Nonthaburi',
            onInput: (e) => {
                state.localZones = e.target.value;
                persist();
                if (typeof onStateChange === 'function') onStateChange('localZones');
            },
        });
        refs.homeCity = el('input', {
            type: 'text',
            className: 'mds-input',
            placeholder: 'e.g. Chiang Mai',
            onInput: (e) => {
                state.homeCity = e.target.value;
                persist();
            },
        });

        const locationRow = el('div', { className: 'mds-grid-2' }, [
            el('label', { className: 'mds-label' }, ['Local Zones', refs.localZones]),
            el('label', { className: 'mds-label' }, ['Home City', refs.homeCity]),
        ]);

        // Collapsible Regex & Rules drawer
        refs.drawerToggleBtn = el('button', {
            type: 'button',
            className: 'mds-drawer-toggle',
            textContent: '🎯 Regex & Rules ▸',
            onClick: () => {
                drawerOpen = !drawerOpen;
                syncDrawerVisibility();
            },
        });

        // Built-in quick overrides
        refs.extraIncludeInd = el('span', { className: 'mds-ind mds-ind-idle', textContent: 'Optional' });
        refs.extraInclude = el('input', {
            type: 'text',
            className: 'mds-input',
            placeholder: 'e.g. 512gb, sealed, /256\\s*g/i',
            onInput: (e) => {
                state.extraInclude = e.target.value;
                updateIndicator(refs.extraIncludeInd, state.extraInclude, false);
                persist();
                if (typeof onStateChange === 'function') onStateChange('rules');
            },
        });

        refs.extraExcludeInd = el('span', { className: 'mds-ind mds-ind-idle', textContent: 'Optional' });
        refs.extraExclude = el('input', {
            type: 'text',
            className: 'mds-input',
            placeholder: 'e.g. demo, scratched, 128gb',
            onInput: (e) => {
                state.extraExclude = e.target.value;
                updateIndicator(refs.extraExcludeInd, state.extraExclude, false);
                persist();
                if (typeof onStateChange === 'function') onStateChange('rules');
            },
        });

        refs.builtinRulesBox = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } }, [
            el('div', { className: 'mds-label' }, [
                el('div', { className: 'mds-ind-row' }, [
                    el('span', { textContent: 'Extra Include (regex or keywords)' }),
                    refs.extraIncludeInd,
                ]),
                refs.extraInclude,
            ]),
            el('div', { className: 'mds-label' }, [
                el('div', { className: 'mds-ind-row' }, [
                    el('span', { textContent: 'Extra Exclude (regex or keywords)' }),
                    refs.extraExcludeInd,
                ]),
                refs.extraExclude,
            ]),
        ]);

        // Custom rules editor
        refs.templateSelect = el('select', {
            className: 'mds-select',
            onChange: (e) => {
                const val = e.target.value;
                let source = null;
                let id = '';
                if (val.startsWith('tpl:')) {
                    id = val.slice(4);
                    source = CUSTOM_TEMPLATES[id];
                } else if (val.startsWith('preset:')) {
                    id = val.slice(7);
                    source = state.savedPresets?.[id];
                }
                if (!source) return;
                state.customRules = {
                    templateId: id,
                    include: source.include || '',
                    mustAlso: source.mustAlso || '',
                    excludeStrict: source.excludeStrict || '',
                    excludeDefects: source.excludeDefects || '',
                    bonus: source.bonus || '',
                    warn: source.warn || '',
                    targetFairPrice: Number(source.targetFairPrice) || 0,
                    minCleanRatio: Number(source.minCleanRatio) || 0.5,
                };
                if (!state.customBudget && source.defaultBudget) {
                    state.minPrice = source.defaultBudget.minPrice;
                    state.maxPrice = source.defaultBudget.maxPrice;
                }
                persist();
                syncFromState();
                if (typeof onStateChange === 'function') onStateChange('rules');
            },
        });

        const makeCustomField = (labelText, key, multiline = false, weighted = false, placeholder = '') => {
            const ind = el('span', { className: 'mds-ind mds-ind-idle', textContent: 'Optional' });
            const input = el(multiline ? 'textarea' : 'input', {
                ...(multiline ? {} : { type: 'text' }),
                className: multiline ? 'mds-textarea' : 'mds-input',
                placeholder,
                onInput: (e) => {
                    state.customRules = state.customRules || {};
                    state.customRules[key] = e.target.value;
                    updateIndicator(ind, e.target.value, weighted);
                    persist();
                    if (typeof onStateChange === 'function') onStateChange('rules');
                },
            });
            const wrap = el('div', { className: 'mds-label' }, [
                el('div', { className: 'mds-ind-row' }, [
                    el('span', { textContent: labelText }),
                    ind,
                ]),
                input,
            ]);
            return { wrap, input, ind };
        };

        const fInclude = makeCustomField(
            'Include (keywords, regex, or pattern => price)',
            'include',
            true,
            true,
            'rtx\\s*3060.*12\\s*g => 6800'
        );
        refs.customInclude = fInclude.input;
        refs.customIncludeInd = fInclude.ind;

        const fMust = makeCustomField('Must Also Have (AND)', 'mustAlso', false, false, 'e.g. 32gb, 64gb');
        refs.customMustAlso = fMust.input;
        refs.customMustAlsoInd = fMust.ind;

        const fStrict = makeCustomField('Strict Exclude', 'excludeStrict', false, false, 'e.g. 8gb, box only');
        refs.customExcludeStrict = fStrict.input;
        refs.customExcludeStrictInd = fStrict.ind;

        const fDefects = makeCustomField('Defect Exclude (Negation-aware)', 'excludeDefects', false, false, 'e.g. artifact, broken');
        refs.customExcludeDefects = fDefects.input;
        refs.customExcludeDefectsInd = fDefects.ind;

        const fBonus = makeCustomField('Bonus Keywords', 'bonus', false, false, 'e.g. synnex, warranty, ครบกล่อง');
        refs.customBonus = fBonus.input;
        refs.customBonusInd = fBonus.ind;

        refs.customFairPrice = el('input', {
            type: 'number',
            className: 'mds-input',
            min: '0',
            onInput: (e) => {
                state.customRules = state.customRules || {};
                const n = Number(e.target.value);
                state.customRules.targetFairPrice = Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
                persist();
                if (typeof onStateChange === 'function') onStateChange('rules');
            },
        });

        refs.presetNameInput = el('input', {
            type: 'text',
            className: 'mds-input',
            placeholder: 'Preset name...',
        });

        refs.importJsonArea = el('textarea', {
            className: 'mds-textarea',
            placeholder: 'Paste exported customRules JSON here...',
        });
        refs.importBox = el('div', {
            style: { display: 'none', flexDirection: 'column', gap: '4px' },
        }, [
            refs.importJsonArea,
            el('button', {
                type: 'button',
                className: 'mds-btn mds-btn-sm mds-btn-primary',
                textContent: 'Apply Imported JSON',
                onClick: () => {
                    try {
                        const parsed = JSON.parse(refs.importJsonArea.value || '{}');
                        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                            throw new Error('JSON must be an object');
                        }
                        state.customRules = {
                            ...(state.customRules || {}),
                            ...parsed,
                        };
                        importOpen = false;
                        refs.importBox.style.display = 'none';
                        persist();
                        syncFromState();
                        setStatus('Imported custom rules JSON.');
                        if (typeof onStateChange === 'function') onStateChange('rules');
                    } catch (err) {
                        setStatus(`Import error: ${err?.message || 'Invalid JSON'}`);
                    }
                },
            }),
        ]);

        const presetActions = el('div', { className: 'mds-preset-row' }, [
            el('button', {
                type: 'button',
                className: 'mds-btn mds-btn-sm',
                textContent: 'Save Preset',
                onClick: () => {
                    const rawName = (refs.presetNameInput.value || '').trim() ||
                        `Preset ${Object.keys(state.savedPresets || {}).length + 1}`;
                    const key = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') ||
                        `preset_${Date.now()}`;
                    state.savedPresets = state.savedPresets || {};
                    state.savedPresets[key] = {
                        ...(state.customRules || {}),
                        name: rawName,
                        defaultBudget: { minPrice: state.minPrice, maxPrice: state.maxPrice },
                    };
                    state.customRules = { ...(state.customRules || {}), templateId: key };
                    refs.presetNameInput.value = '';
                    persist();
                    populateTemplateSelect();
                    setStatus(`Saved preset "${rawName}".`);
                },
            }),
            el('button', {
                type: 'button',
                className: 'mds-btn mds-btn-sm',
                textContent: 'Export JSON',
                onClick: async () => {
                    const json = JSON.stringify(state.customRules || {}, null, 2);
                    try {
                        if (navigator.clipboard && navigator.clipboard.writeText) {
                            await navigator.clipboard.writeText(json);
                            setStatus('Copied custom rules JSON to clipboard.');
                            return;
                        }
                    } catch {
                        // Fall through to inline view
                    }
                    importOpen = true;
                    refs.importBox.style.display = 'flex';
                    refs.importJsonArea.value = json;
                    setStatus('Exported JSON shown below (clipboard unavailable).');
                },
            }),
            el('button', {
                type: 'button',
                className: 'mds-btn mds-btn-sm',
                textContent: 'Import JSON',
                onClick: () => {
                    importOpen = !importOpen;
                    refs.importBox.style.display = importOpen ? 'flex' : 'none';
                },
            }),
        ]);

        refs.customRulesBox = el('div', { style: { display: 'none', flexDirection: 'column', gap: '6px' } }, [
            el('label', { className: 'mds-label' }, ['Template / Saved Preset', refs.templateSelect]),
            fInclude.wrap,
            fMust.wrap,
            fStrict.wrap,
            fDefects.wrap,
            fBonus.wrap,
            el('label', { className: 'mds-label' }, ['Fair ฿ (0 = Auto Median)', refs.customFairPrice]),
            refs.presetNameInput,
            presetActions,
            refs.importBox,
        ]);

        refs.drawer = el('div', { className: 'mds-drawer' }, [
            refs.builtinRulesBox,
            refs.customRulesBox,
        ]);

        // Toggles
        const makeToggle = (labelText, stateKey, onToggle) => {
            const cb = el('input', {
                type: 'checkbox',
                checked: Boolean(state[stateKey]),
                onChange: (e) => {
                    state[stateKey] = Boolean(e.target.checked);
                    persist();
                    if (typeof onToggle === 'function') onToggle(state[stateKey]);
                    if (typeof onStateChange === 'function') onStateChange(stateKey);
                },
            });
            return {
                cb,
                row: el('label', { className: 'mds-check' }, [cb, labelText]),
            };
        };

        const tSafe = makeToggle('Safe only (Local / Mall / Shop+COD)', 'safeOnly');
        const tImport = makeToggle('Allow Import / CN ROM', 'allowImport');
        const tDupes = makeToggle('Auto-hide duplicates', 'hideDupes');
        const tHide = makeToggle('Hide non-matching cards on page', 'hidePageNonMatches', () => {
            state.hidePageNonMatchesExplicit = true;
            persist();
        });
        const tAutoClose = makeToggle('Auto-close verified tabs', 'autoCloseVerifiedTabs');
        const tAutoSelect = makeToggle('Auto-select best option on product page', 'autoSelectVariation');
        tAutoSelect.cb.checked = state.autoSelectVariation !== false;
        refs.safeOnly = tSafe.cb;
        refs.allowImport = tImport.cb;
        refs.hideDupes = tDupes.cb;
        refs.hideNonMatching = tHide.cb;
        refs.autoCloseTabs = tAutoClose.cb;
        refs.autoCloseRow = tAutoClose.row;
        refs.autoSelectVariation = tAutoSelect.cb;
        refs.autoSelectVariationRow = tAutoSelect.row;

        const togglesWrap = el('div', { className: 'mds-toggles' }, [
            tSafe.row,
            tImport.row,
            tDupes.row,
            tHide.row,
            tAutoClose.row,
            tAutoSelect.row,
        ]);

        // Pipeline buttons
        refs.step1Btn = el('button', {
            type: 'button',
            className: 'mds-btn',
            textContent: '1️⃣ Collect Items',
            onClick: () => { if (typeof onStep1 === 'function') onStep1(); },
        });
        refs.step2Btn = el('button', {
            type: 'button',
            className: 'mds-btn',
            textContent: '2️⃣ Verify Details',
            onClick: () => { if (typeof onStep2 === 'function') onStep2(); },
        });
        refs.step3Btn = el('button', {
            type: 'button',
            className: 'mds-btn',
            textContent: '3️⃣ Rank Best Deals',
            onClick: () => { if (typeof onStep3 === 'function') onStep3(); },
        });
        refs.autoRunBtn = el('button', {
            type: 'button',
            className: 'mds-btn mds-btn-primary',
            textContent: '🚀 Auto-Run All',
            onClick: () => { if (typeof onAutoRun === 'function') onAutoRun(); },
        });

        const actions = el('div', { className: 'mds-actions' }, [
            refs.step1Btn,
            refs.step2Btn,
            refs.step3Btn,
            refs.autoRunBtn,
        ]);

        refs.statusLine = el('div', {
            className: 'mds-status',
            textContent: 'Ready. Pool: 0 | Verified: 0 | Matches: 0',
        });

        const body = el('div', { className: 'mds-body' }, [
            el('label', { className: 'mds-label' }, ['Profile', refs.profileSelect]),
            configRow,
            locationRow,
            refs.drawerToggleBtn,
            refs.drawer,
            togglesWrap,
            actions,
            refs.statusLine,
        ]);

        root = el('div', { id: PANEL_ID }, [header, body]);
        isolateKeyboardEvents(root);
        attachDrag(header);
        document.body.appendChild(root);
        syncFromState();
        setVisible(visible);
    }

    function setStatus(text) {
        if (refs.statusLine) {
            refs.statusLine.textContent = String(text || '');
        }
    }

    function updateStats({ pool = 0, verified = 0, matches = 0, note = '' } = {}) {
        const suffix = note ? ` — ${note}` : '';
        setStatus(`Pool: ${pool} | Verified: ${verified} | Matches: ${matches}${suffix}`);
    }

    function setBusy(isBusy) {
        busy = Boolean(isBusy);
        if (refs.step1Btn) refs.step1Btn.disabled = busy;
        if (refs.step3Btn) refs.step3Btn.disabled = busy;
        if (refs.autoRunBtn) refs.autoRunBtn.disabled = busy;
        syncStep2Button();
    }

    function setVisible(nextVisible) {
        visible = Boolean(nextVisible);
        if (root) {
            root.classList.toggle('mds-hidden', !visible);
        }
    }

    function updateAdapterContext(nextAdapter, pathname = '') {
        if (nextAdapter) currentAdapter = nextAdapter;
        currentPathname = pathname;
        if (refs.adapterBadge) {
            refs.adapterBadge.textContent = currentAdapter?.badge || currentAdapter?.name || 'Marketplace';
        }
        syncPaginationUi();
        syncStep2Button();
    }

    function registerExtensionMessaging() {
        if (listenerRegistered) return;
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
            listenerRegistered = true;
            chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
                if (!msg || typeof msg !== 'object') return false;
                if (msg.type === 'TOGGLE_PANEL') {
                    if (!visible) {
                        setVisible(true);
                        state.minimized = false;
                    } else {
                        state.minimized = !state.minimized;
                    }
                    applyMinimizedUi();
                    persist();
                    sendResponse({
                        ok: true,
                        visible,
                        minimized: Boolean(state.minimized),
                    });
                    return true;
                }
                if (msg.type === 'GET_STATUS') {
                    const counts = typeof getCounts === 'function' ? getCounts() : {};
                    sendResponse({
                        ok: true,
                        active: Boolean(currentAdapter && currentAdapter.isActivePage(currentPathname)),
                        adapter: currentAdapter?.badge || currentAdapter?.name || null,
                        profileId: state.profileId,
                        visible,
                        minimized: Boolean(state.minimized),
                        ...counts,
                    });
                    return true;
                }
                return false;
            });
        }
    }

    function mount() {
        if (!document.body) return;
        if (!document.getElementById(PANEL_ID)) {
            buildDom();
        }
        registerExtensionMessaging();
    }

    function unmount() {
        const node = document.getElementById(PANEL_ID);
        if (node) node.remove();
        root = null;
    }

    return {
        mount,
        unmount,
        syncFromState,
        updateStats,
        updateAdapterContext,
        setBusy,
        setStatus,
        setVisible,
        isVisible: () => visible,
        getElement: () => root,
    };
}

export default createPanel;
