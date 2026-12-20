import { facebookMarketplaceAdapter } from './facebook-marketplace.js';
import { shopeeAdapter } from './shopee.js';
import { lazadaAdapter } from './lazada.js';
import { aliexpressAdapter } from './aliexpress.js';
import { genericClassifiedsAdapter } from './generic-classifieds.js';

export const ADAPTERS = [
    facebookMarketplaceAdapter,
    shopeeAdapter,
    lazadaAdapter,
    aliexpressAdapter,
    genericClassifiedsAdapter,
];

export function detectAdapter(hostname = (typeof location !== 'undefined' ? location.hostname : '')) {
    const host = String(hostname || '').trim();
    if (!host) return null;
    for (const adapter of ADAPTERS) {
        if (adapter.matchesHost(host)) return adapter;
    }
    return null;
}

export {
    facebookMarketplaceAdapter,
    shopeeAdapter,
    lazadaAdapter,
    aliexpressAdapter,
    genericClassifiedsAdapter,
};
