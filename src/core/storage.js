/**
 * Persistent state and TTL-bounded enrichment cache storage for userscript,
 * MV3 extension `chrome.storage.local`, browser `localStorage`, and Node test environments.
 */

export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_CACHE_ITEMS = 500;

const STATE_KEY = 'mds:state:v1';
const ENRICH_CACHE_KEY = 'mds:enrichCache:v1';
const POOL_SNAPSHOT_PREFIX = 'mds:pool:v1:';

const memoryStore = new Map();

function getExtensionLocalStorage() {
  try {
    if (
      typeof globalThis.chrome !== 'undefined' &&
      globalThis.chrome?.storage?.local &&
      typeof globalThis.chrome.storage.local.get === 'function'
    ) {
      return globalThis.chrome.storage.local;
    }
  } catch {
    // Ignore restricted context access errors.
  }
  return null;
}

function mirrorToExtensionStorage(key, serializedValue) {
  const extStorage = getExtensionLocalStorage();
  if (!extStorage || typeof extStorage.set !== 'function') return;
  try {
    const res = extStorage.set({ [key]: serializedValue });
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // Ignore extension storage quota/context invalidation errors.
  }
}

function readRaw(key, storageImpl) {
  if (storageImpl) {
    if (typeof storageImpl.getValue === 'function') {
      return storageImpl.getValue(key, null);
    }
    if (typeof storageImpl.getItem === 'function') {
      return storageImpl.getItem(key);
    }
  }

  if (typeof globalThis.GM_getValue === 'function') {
    try {
      return globalThis.GM_getValue(key, null);
    } catch {
      // Fall through to localStorage / memoryStore.
    }
  }

  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      return globalThis.localStorage.getItem(key);
    } catch {
      // Fall through to memoryStore.
    }
  }

  return memoryStore.has(key) ? memoryStore.get(key) : null;
}

function writeRaw(key, value, storageImpl) {
  if (storageImpl) {
    if (typeof storageImpl.setValue === 'function') {
      storageImpl.setValue(key, value);
      return true;
    }
    if (typeof storageImpl.setItem === 'function') {
      storageImpl.setItem(key, value);
      return true;
    }
  }

  if (typeof globalThis.GM_setValue === 'function') {
    try {
      globalThis.GM_setValue(key, value);
      return true;
    } catch {
      // Fall through to localStorage / memoryStore.
    }
  }

  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      globalThis.localStorage.setItem(key, value);
      return true;
    } catch {
      // Fall through to memoryStore.
    }
  }

  memoryStore.set(key, value);
  return true;
}

/**
 * Return a fresh default application state object.
 *
 * @returns {object}
 */
export function getDefaultState() {
  return {
    version: 1,
    profileId: 'smartphones',
    activeProfile: null,
    minPrice: 9500,
    maxPrice: 24000,
    scrollSec: 25,
    maxDescReads: 120,
    maxPages: 5,
    autoCloseVerifiedTabs: false,
    autoSelectVariation: true,
    lastSearchQuery: '',
    localZones: '',
    homeCity: '',
    safeOnly: false,
    allowImport: true,
    hideDupes: true,
    hidePageNonMatches: false,
    sortMode: 'score_desc',
    minimized: false,
    customBudget: false,
    minDiscountPct: 0.12,
    extraInclude: '',
    extraExclude: '',
    customRules: {
      templateId: 'gpu_3060_12gb',
      include: '',
      mustAlso: '',
      excludeStrict: '',
      excludeDefects: '',
      bonus: '',
      warn: '',
      targetFairPrice: 0,
      minCleanRatio: 0.5,
    },
    savedPresets: {},
    seenIds: [],
    dismissedIds: [],
    blockedSellers: [],
    stats: {
      scanned: 0,
      matched: 0,
      alerted: 0,
    },
    updatedAt: null,
  };
}

function normalizeLoadedState(raw) {
  const defaults = getDefaultState();
  if (raw == null) return defaults;

  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return defaults;
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return defaults;
  }

  const localZones = Array.isArray(parsed.localZones)
    ? [...parsed.localZones]
    : (typeof parsed.localZones === 'string' ? parsed.localZones : defaults.localZones);

  const lastSearchQuery =
    typeof parsed.lastSearchQuery === 'string'
      ? parsed.lastSearchQuery
      : defaults.lastSearchQuery;

  const autoSelectVariation =
    typeof parsed.autoSelectVariation === 'boolean'
      ? parsed.autoSelectVariation
      : defaults.autoSelectVariation;

  const profileId =
    (typeof parsed.profileId === 'string' && parsed.profileId.trim())
      ? parsed.profileId
      : (typeof parsed.activeProfile === 'string' && parsed.activeProfile.trim()
          ? parsed.activeProfile
          : defaults.profileId);

  return {
    ...defaults,
    ...parsed,
    profileId,
    localZones,
    lastSearchQuery,
    autoSelectVariation,
    customRules: {
      ...defaults.customRules,
      ...(parsed.customRules && typeof parsed.customRules === 'object' && !Array.isArray(parsed.customRules)
        ? parsed.customRules
        : {}),
    },
    savedPresets:
      parsed.savedPresets && typeof parsed.savedPresets === 'object' && !Array.isArray(parsed.savedPresets)
        ? { ...parsed.savedPresets }
        : { ...defaults.savedPresets },
    seenIds: Array.isArray(parsed.seenIds) ? [...parsed.seenIds] : defaults.seenIds,
    dismissedIds: Array.isArray(parsed.dismissedIds)
      ? [...parsed.dismissedIds]
      : defaults.dismissedIds,
    blockedSellers: Array.isArray(parsed.blockedSellers)
      ? [...parsed.blockedSellers]
      : defaults.blockedSellers,
    stats: {
      ...defaults.stats,
      ...(parsed.stats && typeof parsed.stats === 'object' && !Array.isArray(parsed.stats)
        ? parsed.stats
        : {}),
    },
  };
}

/**
 * Load persisted state merged onto `getDefaultState()`.
 *
 * @param {object} [storageImpl]
 * @returns {object}
 */
export function loadState(storageImpl) {
  const raw = readRaw(STATE_KEY, storageImpl);
  return normalizeLoadedState(raw);
}

/**
 * Persist state safely and return the saved snapshot.
 *
 * @param {object} state
 * @param {object} [storageImpl]
 * @returns {object}
 */
export function saveState(state, storageImpl) {
  const defaults = getDefaultState();
  const input = state && typeof state === 'object' ? state : {};
  const snapshot = {
    ...defaults,
    ...input,
    customRules: {
      ...defaults.customRules,
      ...(input.customRules && typeof input.customRules === 'object' && !Array.isArray(input.customRules)
        ? input.customRules
        : {}),
    },
    savedPresets:
      input.savedPresets && typeof input.savedPresets === 'object' && !Array.isArray(input.savedPresets)
        ? { ...input.savedPresets }
        : { ...defaults.savedPresets },
    stats: {
      ...defaults.stats,
      ...(input.stats && typeof input.stats === 'object' && !Array.isArray(input.stats)
        ? input.stats
        : {}),
    },
    updatedAt: Date.now(),
  };

  try {
    const serialized = JSON.stringify(snapshot);
    writeRaw(STATE_KEY, serialized, storageImpl);
    if (!storageImpl) {
      mirrorToExtensionStorage(STATE_KEY, serialized);
    }
  } catch {
    // Ignore serialization/quota errors to keep scraper loop resilient.
  }
  return snapshot;
}

function pruneEnrichCache(cache, now = Date.now(), ttlMs = CACHE_TTL_MS, maxItems = MAX_CACHE_ITEMS) {
  if (!cache || typeof cache !== 'object' || Array.isArray(cache)) {
    return {};
  }

  const validEntries = [];
  for (const [key, entry] of Object.entries(cache)) {
    if (!entry || typeof entry !== 'object') continue;
    const ts = typeof entry.cachedAt === 'number'
      ? entry.cachedAt
      : (typeof entry.ts === 'number' ? entry.ts : null);
    if (ts == null || !Number.isFinite(ts)) continue;
    if (now - ts > ttlMs) continue;
    validEntries.push([key, entry, ts]);
  }

  // Keep newest entries up to `maxItems`.
  if (validEntries.length > maxItems) {
    validEntries.sort((a, b) => b[2] - a[2]);
    validEntries.length = maxItems;
  }

  const pruned = {};
  for (const [key, entry] of validEntries) {
    pruned[key] = entry;
  }
  return pruned;
}

function parseCachePayload(raw, now = Date.now()) {
  if (raw == null) return {};
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return pruneEnrichCache(parsed, now);
}

/**
 * Load the enrichment cache, automatically pruning entries older than `CACHE_TTL_MS`
 * and capping size to `MAX_CACHE_ITEMS`.
 *
 * @param {object} [storageImpl]
 * @param {number} [now=Date.now()]
 * @returns {Record<string, object>}
 */
export function loadEnrichCache(storageImpl, now = Date.now()) {
  const raw = readRaw(ENRICH_CACHE_KEY, storageImpl);
  return parseCachePayload(raw, now);
}

/**
 * Prune expired/excess entries and persist the enrichment cache.
 *
 * @param {Record<string, object>} cache
 * @param {object} [storageImpl]
 * @param {number} [now=Date.now()]
 * @returns {Record<string, object>}
 */
export function saveEnrichCache(cache, storageImpl, now = Date.now()) {
  const pruned = pruneEnrichCache(cache, now);
  try {
    const serialized = JSON.stringify(pruned);
    writeRaw(ENRICH_CACHE_KEY, serialized, storageImpl);
    if (!storageImpl) {
      mirrorToExtensionStorage(ENRICH_CACHE_KEY, serialized);
    }
  } catch {
    // Ignore quota errors.
  }
  return pruned;
}

/**
 * Hydrate local state and enrichment cache from MV3 `chrome.storage.local` when available.
 * Invokes `callback({ state, enrichCache })` and resolves a Promise with the same payload.
 *
 * @param {(result: { state: object, enrichCache: Record<string, object> }) => void} [callback]
 * @returns {Promise<{ state: object, enrichCache: Record<string, object> }>}
 */
export function hydrateFromExtensionStorage(callback) {
  const extStorage = getExtensionLocalStorage();
  if (!extStorage) {
    const fallback = {
      state: loadState(),
      enrichCache: loadEnrichCache(),
    };
    if (typeof callback === 'function') {
      callback(fallback);
    }
    return Promise.resolve(fallback);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (items) => {
      if (settled) return;
      settled = true;

      const hasState = items && Object.prototype.hasOwnProperty.call(items, STATE_KEY) && items[STATE_KEY] != null;
      const hasCache = items && Object.prototype.hasOwnProperty.call(items, ENRICH_CACHE_KEY) && items[ENRICH_CACHE_KEY] != null;

      let state;
      if (hasState) {
        state = normalizeLoadedState(items[STATE_KEY]);
        try {
          writeRaw(STATE_KEY, JSON.stringify(state));
        } catch {
          // Ignore local mirror write failure.
        }
      } else {
        state = loadState();
      }

      let enrichCache;
      if (hasCache) {
        enrichCache = parseCachePayload(items[ENRICH_CACHE_KEY]);
        try {
          writeRaw(ENRICH_CACHE_KEY, JSON.stringify(enrichCache));
        } catch {
          // Ignore local mirror write failure.
        }
      } else {
        enrichCache = loadEnrichCache();
      }

      const result = { state, enrichCache };
      if (typeof callback === 'function') {
        callback(result);
      }
      resolve(result);
    };

    try {
      const maybePromise = extStorage.get([STATE_KEY, ENRICH_CACHE_KEY], (items) => {
        finish(items || {});
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then((items) => finish(items || {}), () => finish({}));
      }
    } catch {
      finish({});
    }
  });
}

/**
 * Subscribe to cross-tab enrichment cache updates via userscript `GM_addValueChangeListener`,
 * MV3 `chrome.storage.onChanged`, and `window.addEventListener('storage')`.
 *
 * @param {(cache: Record<string, object>) => void} onChange
 * @returns {() => void} Unsubscribe cleanup function.
 */
export function watchEnrichCache(onChange) {
  if (typeof onChange !== 'function') {
    return () => {};
  }

  const cleanups = [];

  if (typeof globalThis.GM_addValueChangeListener === 'function') {
    try {
      const listenerId = globalThis.GM_addValueChangeListener(
        ENRICH_CACHE_KEY,
        (_name, _oldValue, newValue, remote) => {
          if (remote === false) return;
          onChange(parseCachePayload(newValue));
        }
      );
      cleanups.push(() => {
        if (typeof globalThis.GM_removeValueChangeListener === 'function' && listenerId != null) {
          globalThis.GM_removeValueChangeListener(listenerId);
        }
      });
    } catch {
      // Ignore userscript listener registration errors.
    }
  }

  try {
    if (
      typeof globalThis.chrome !== 'undefined' &&
      globalThis.chrome?.storage?.onChanged &&
      typeof globalThis.chrome.storage.onChanged.addListener === 'function'
    ) {
      const extListener = (changes, areaName) => {
        if (areaName && areaName !== 'local') return;
        if (!changes || !Object.prototype.hasOwnProperty.call(changes, ENRICH_CACHE_KEY)) return;
        const parsed = parseCachePayload(changes[ENRICH_CACHE_KEY]?.newValue);
        try {
          writeRaw(ENRICH_CACHE_KEY, JSON.stringify(parsed));
        } catch {
          // Ignore local mirror write failure.
        }
        onChange(parsed);
      };
      globalThis.chrome.storage.onChanged.addListener(extListener);
      cleanups.push(() => {
        try {
          globalThis.chrome?.storage?.onChanged?.removeListener?.(extListener);
        } catch {
          // Ignore listener removal errors.
        }
      });
    }
  } catch {
    // Ignore extension storage listener errors.
  }

  try {
    if (
      typeof globalThis.window !== 'undefined' &&
      typeof globalThis.window.addEventListener === 'function'
    ) {
      const storageListener = (event) => {
        if (!event || event.key !== ENRICH_CACHE_KEY) return;
        onChange(parseCachePayload(event.newValue));
      };
      globalThis.window.addEventListener('storage', storageListener);
      cleanups.push(() => {
        try {
          globalThis.window?.removeEventListener?.('storage', storageListener);
        } catch {
          // Ignore listener removal errors.
        }
      });
    }
  } catch {
    // Ignore window storage listener errors.
  }

  return () => {
    for (const cleanup of cleanups) {
      try {
        cleanup();
      } catch {
        // Ignore cleanup errors.
      }
    }
  };
}

function getSessionStorage() {
  try {
    if (
      typeof globalThis.sessionStorage !== 'undefined' &&
      typeof globalThis.sessionStorage.getItem === 'function' &&
      typeof globalThis.sessionStorage.setItem === 'function'
    ) {
      return globalThis.sessionStorage;
    }
  } catch {
    // Ignore restricted sessionStorage access (e.g., sandboxed iframe or Node).
  }
  return null;
}

function getPoolSnapshotKey(key) {
  const raw = key == null ? '' : String(key).trim();
  if (!raw) return `${POOL_SNAPSHOT_PREFIX}default`;
  return raw.startsWith('mds:') ? raw : `${POOL_SNAPSHOT_PREFIX}${raw}`;
}

/**
 * Save a multi-page listing pool snapshot into `sessionStorage` so collection
 * survives page reloads. Gracefully no-ops when `sessionStorage` is unavailable.
 *
 * @param {string} key
 * @param {Array<any>|Map<any, any>|object} entries
 * @returns {boolean}
 */
export function savePoolSnapshot(key, entries) {
  const ss = getSessionStorage();
  if (!ss) return false;
  try {
    const payload = entries instanceof Map ? [...entries.entries()] : (entries ?? []);
    ss.setItem(getPoolSnapshotKey(key), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Load a previously saved multi-page listing pool snapshot from `sessionStorage`.
 * Returns `[]` when unavailable, missing, or malformed.
 *
 * @param {string} key
 * @returns {Array<any>|object}
 */
export function loadPoolSnapshot(key) {
  const ss = getSessionStorage();
  if (!ss) return [];
  try {
    const raw = ss.getItem(getPoolSnapshotKey(key));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return parsed ?? [];
  } catch {
    return [];
  }
}
