import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MANIFEST_PATH = path.join(ROOT_DIR, 'dist', 'extension', 'manifest.json');
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const USERSCRIPT_BUNDLES = [
  {
    filename: 'marketplace-deal-sniper.user.js',
    testHost: 'www.facebook.com',
    testPath: '/marketplace/search/',
    expectedHosts: ['facebook.com', 'shopee.co.th', 'lazada.co.th', 'aliexpress.com', 'kaidee.com', 'carousell.com', 'ebay.com'],
  },
  {
    filename: 'shopee-deal-sniper.user.js',
    testHost: 'shopee.co.th',
    testPath: '/search',
    expectedHosts: ['shopee.co.th', 'shopee.sg', 'shopee.com.my'],
  },
  {
    filename: 'fb-marketplace-deal-sniper.user.js',
    testHost: 'www.facebook.com',
    testPath: '/marketplace/search/',
    expectedHosts: ['facebook.com', 'web.facebook.com', 'm.facebook.com'],
  },
  {
    filename: 'lazada-deal-sniper.user.js',
    testHost: 'www.lazada.co.th',
    testPath: '/catalog/',
    expectedHosts: ['lazada.co.th', 'lazada.sg', 'lazada.com.my'],
  },
  {
    filename: 'aliexpress-deal-sniper.user.js',
    testHost: 'www.aliexpress.com',
    testPath: '/wholesale',
    expectedHosts: ['aliexpress.com', 'aliexpress.us'],
  },
];

function createVmDomSandbox(hostname = 'www.facebook.com', pathname = '/marketplace/search/') {
  const elementsById = new Map();

  function makeNode(tagName) {
    const children = [];
    const node = {
      tagName: String(tagName || 'DIV').toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      value: '',
      type: '',
      checked: false,
      disabled: false,
      dataset: {},
      style: {},
      children,
      parentElement: null,
      attributes: new Map(),
      classList: {
        add() {},
        remove() {},
        toggle() {},
        contains() { return false; },
      },
      setAttribute(k, v) {
        this.attributes.set(k, String(v));
        if (k === 'id') {
          this.id = String(v);
          elementsById.set(this.id, this);
        }
      },
      getAttribute(k) {
        return this.attributes.get(k) ?? null;
      },
      appendChild(child) {
        if (child && typeof child === 'object') {
          child.parentElement = this;
          children.push(child);
          if (child.id) elementsById.set(child.id, child);
        }
        return child;
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        return child;
      },
      remove() {
        if (this.id) elementsById.delete(this.id);
      },
      replaceChildren(...nodes) {
        children.length = 0;
        for (const n of nodes) this.appendChild(n);
      },
      addEventListener() {},
      removeEventListener() {},
      querySelector() { return null; },
      querySelectorAll() { return []; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 320, height: 480 }; },
      offsetWidth: 320,
      offsetHeight: 480,
    };

    Object.defineProperty(node, 'id', {
      get() { return node._id || ''; },
      set(val) {
        node._id = String(val || '');
        if (node._id) elementsById.set(node._id, node);
      },
      enumerable: true,
    });
    return node;
  }

  const head = makeNode('HEAD');
  const body = makeNode('BODY');
  const documentElement = makeNode('HTML');
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  const storage = new Map();
  const locationObj = {
    hostname,
    pathname,
    href: `https://${hostname}${pathname}`,
    origin: `https://${hostname}`,
  };

  const document = {
    location: locationObj,
    head,
    body,
    documentElement,
    scrollingElement: documentElement,
    createElement: (tag) => makeNode(tag),
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
    getElementById: (id) => elementsById.get(String(id)) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
  };

  const windowObj = {
    location: locationObj,
    document,
    innerWidth: 1280,
    innerHeight: 800,
    history: {
      pushState() {},
      replaceState() {},
    },
    addEventListener() {},
    removeEventListener() {},
    scrollBy() {},
    open() {},
    getComputedStyle: () => ({ overflowY: 'visible' }),
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
    },
  };

  const sandbox = {
    window: windowObj,
    self: windowObj,
    globalThis: null,
    document,
    location: locationObj,
    localStorage: windowObj.localStorage,
    navigator: { clipboard: { writeText: async () => {} } },
    GM_getValue: (k, def = null) => (storage.has(k) ? storage.get(k) : def),
    GM_setValue: (k, v) => storage.set(k, v),
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    console,
    URL,
    URLSearchParams,
    Map,
    Set,
    Array,
    Object,
    RegExp,
    Date,
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
  };
  sandbox.globalThis = sandbox;
  windowObj.window = windowObj;
  return sandbox;
}

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

test('userscript bundles: all 5 bundles exist, pass syntax check, have valid headers, @run-at document-start, grants, URLs, and clean vm execution', () => {
  for (const spec of USERSCRIPT_BUNDLES) {
    const filePath = path.join(ROOT_DIR, 'dist', spec.filename);
    assert.equal(fs.existsSync(filePath), true, `Missing bundle ${spec.filename}`);

    const code = fs.readFileSync(filePath, 'utf8');
    assert.doesNotThrow(() => new vm.Script(code, { filename: spec.filename }), `Syntax error in ${spec.filename}`);

    const escapedName = spec.filename.replace(/\./g, '\\.');
    assert.match(code, /^\/\/ ==UserScript==/, `Missing ==UserScript== in ${spec.filename}`);
    assert.match(code, /\/\/ ==\/UserScript==/, `Missing ==/UserScript== in ${spec.filename}`);
    assert.match(code, /@run-at\s+document-start/, `Missing @run-at document-start in ${spec.filename}`);
    assert.match(code, /@grant\s+GM_openInTab/, `Missing @grant GM_openInTab in ${spec.filename}`);
    assert.match(code, /@grant\s+GM_addValueChangeListener/, `Missing @grant GM_addValueChangeListener in ${spec.filename}`);
    assert.match(
      code,
      new RegExp(`@downloadURL\\s+https://raw\\.githubusercontent\\.com/Toncek/marketplace-deal-sniper/main/dist/${escapedName}`),
      `Invalid @downloadURL in ${spec.filename}`
    );
    assert.match(
      code,
      new RegExp(`@updateURL\\s+https://raw\\.githubusercontent\\.com/Toncek/marketplace-deal-sniper/main/dist/${escapedName}`),
      `Invalid @updateURL in ${spec.filename}`
    );

    for (const host of spec.expectedHosts) {
      assert.ok(code.includes('@match') && code.includes(host), `Missing @match for ${host} in ${spec.filename}`);
    }

    const sandbox = createVmDomSandbox(spec.testHost, spec.testPath);
    vm.createContext(sandbox);
    assert.doesNotThrow(() => {
      vm.runInContext(code, sandbox, { filename: spec.filename });
    }, `VM execution failed for ${spec.filename}`);
    assert.ok(sandbox.window.__mdsSniperBootstrapped, `${spec.filename} should bootstrap on ${spec.testHost}`);
  }
});

test('extension bundle: valid MV3 manifest.json with run_at document_start, content.js, popup.html, and valid PNG icons', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.action?.default_popup, 'popup.html');
  assert.ok(Array.isArray(manifest.content_scripts) && manifest.content_scripts.length >= 1);
  assert.ok(manifest.content_scripts[0].js.includes('content.js'));
  assert.equal(manifest.content_scripts[0].run_at, 'document_start');

  const extDir = path.dirname(MANIFEST_PATH);
  assert.equal(fs.existsSync(path.join(extDir, 'content.js')), true);
  assert.equal(fs.existsSync(path.join(extDir, 'popup.html')), true);

  for (const size of ['16', '48', '128']) {
    const iconRel = manifest.icons?.[size];
    assert.equal(iconRel, `icons/icon${size}.png`);
    const buf = fs.readFileSync(path.join(extDir, iconRel));
    assert.equal(buf.subarray(0, 8).equals(PNG_MAGIC), true, `${iconRel} must start with PNG magic bytes`);
  }
});

test('security & privacy hygiene: no .innerHTML and no personal location in src/ or dist/', () => {
  const textExts = new Set(['.js', '.mjs', '.html', '.json', '.css']);
  const personalProvince = '\u0E41\u0E21\u0E48\u0E2E\u0E48\u0E2D\u0E07\u0E2A\u0E2D\u0E19';
  const files = [
    ...walkFiles(path.join(ROOT_DIR, 'src')),
    ...walkFiles(path.join(ROOT_DIR, 'dist')),
  ].filter((f) => textExts.has(path.extname(f)));

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(content.includes('.innerHTML'), false, `Found .innerHTML in ${path.relative(ROOT_DIR, file)}`);
    assert.equal(content.includes(personalProvince), false, `Found personal location in ${path.relative(ROOT_DIR, file)}`);
  }
});
