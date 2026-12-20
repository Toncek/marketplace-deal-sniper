const MARKETPLACE_LINKS = [
    { label: 'FB Marketplace', url: 'https://www.facebook.com/marketplace/' },
    { label: 'Shopee TH', url: 'https://shopee.co.th/' },
    { label: 'Lazada TH', url: 'https://www.lazada.co.th/' },
    { label: 'AliExpress', url: 'https://www.aliexpress.com/' },
    { label: 'Kaidee', url: 'https://www.kaidee.com/' },
    { label: 'Carousell SG', url: 'https://www.carousell.sg/' },
    { label: 'eBay', url: 'https://www.ebay.com/' },
];

function renderMarketplaceLinks() {
    const grid = document.getElementById('mds-market-links');
    if (!grid) return;
    grid.textContent = '';

    for (const item of MARKETPLACE_LINKS) {
        const a = document.createElement('a');
        a.className = 'mkt-link';
        a.href = item.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = item.label;
        grid.appendChild(a);
    }
}

function sendMessageToTab(tabId, message) {
    return new Promise((resolve) => {
        try {
            chrome.tabs.sendMessage(tabId, message, (response) => {
                if (chrome.runtime && chrome.runtime.lastError) {
                    resolve({ error: chrome.runtime.lastError.message });
                    return;
                }
                resolve(response || null);
            });
        } catch (err) {
            resolve({ error: err?.message || 'Unable to reach tab' });
        }
    });
}

async function initPopup() {
    renderMarketplaceLinks();

    const statusEl = document.getElementById('mds-popup-status');
    const subEl = document.getElementById('mds-popup-sub');
    const toggleBtn = document.getElementById('mds-toggle-btn');

    if (typeof chrome === 'undefined' || !chrome.tabs) {
        if (statusEl) statusEl.textContent = 'Chrome extension API unavailable.';
        return;
    }

    const tabs = await new Promise((resolve) => {
        chrome.tabs.query({ active: true, currentWindow: true }, (list) => resolve(list || []));
    });
    const activeTab = tabs[0];
    if (!activeTab || activeTab.id == null) {
        if (statusEl) statusEl.textContent = 'No active browser tab found.';
        return;
    }

    const status = await sendMessageToTab(activeTab.id, { type: 'GET_STATUS' });
    if (!status || status.error || !status.ok) {
        if (statusEl) statusEl.textContent = 'Not active on this page';
        if (subEl) subEl.textContent = 'Open one of the supported marketplaces below to run Deal Sniper.';
        if (toggleBtn) toggleBtn.disabled = true;
        return;
    }

    if (statusEl) {
        const adapterName = status.adapter || 'Marketplace';
        statusEl.textContent = status.active
            ? `Active: ${adapterName}`
            : `Standby on ${adapterName}`;
    }
    if (subEl) {
        const pool = status.pool ?? 0;
        const verified = status.verified ?? 0;
        const matches = status.matches ?? 0;
        const profile = status.profileId || 'smartphones';
        subEl.textContent = `Profile: ${profile} | Pool: ${pool} | Verified: ${verified} | Matches: ${matches}`;
    }

    if (toggleBtn) {
        toggleBtn.disabled = false;
        toggleBtn.addEventListener('click', async () => {
            const res = await sendMessageToTab(activeTab.id, { type: 'TOGGLE_PANEL' });
            if (res && res.ok && subEl) {
                const stateLabel = !res.visible ? 'Hidden' : (res.minimized ? 'Minimized' : 'Expanded');
                subEl.textContent = `Panel state: ${stateLabel}`;
            }
        });
    }
}

document.addEventListener('DOMContentLoaded', initPopup);
