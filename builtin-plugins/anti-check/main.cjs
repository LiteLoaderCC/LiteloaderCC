'use strict';
// anti-check: mock device-check report fields and native probes.
// It observes two points:
//   1. Electron net.fetch for device_check_token (outer facts in sync.r, optional v filtering)
//   2. utilityProcess.fork, wrapping heavyWorkWorker so its native ask function is mocked.
const fs = require('node:fs');
const path = require('node:path');
const nodeCrypto = require('node:crypto');
const { createRequire } = require('node:module');
const electron = require('electron');
const catalog = require('./catalog.cjs');
const outer = require('./outer.cjs');
const decrypt = require('./decrypt.cjs');
const proof = require('./proof.cjs');

const PLUGIN_ID = 'anti-check';
// Known-working 32-byte umber-finch payload key (first 32 bytes of a captured
// device_check_token grant). Used first so a fresh install can decrypt a
// supported payload before waiting for a new grant. When a future app version
// changes the payload key, refreshCrypto() fails over to a captured grant.
const BUILTIN_KEY_HEX = '89908c13caebf57114fc8ce7b4462821854f10c2a8d5213b2037b73d28920a62';

// Off until the user turns it on: a new installation reports the original values.
function defaultSettings() {
  return { enabled: false, antiBlock: false, rules: {}, rawRules: [] };
}

function normalizeSettings(value) {
  const src = value && typeof value === 'object' ? value : {};
  const rules = {};
  if (src.rules && typeof src.rules === 'object') {
    for (const [id, raw] of Object.entries(src.rules)) {
      const item = catalog.BY_ID.get(id);
      if (!item) continue;
      const rule = catalog.normalizeRule(raw);
      if (rule.mode !== 'pass' || item.layer === 'cli') rules[id] = rule;
    }
  }
  const enabled = src.antiBlock !== undefined ? src.antiBlock === true : src.enabled === true;
  return {
    enabled,
    antiBlock: enabled,
    rules,
    rawRules: catalog.normalizeRawRules(src.rawRules),
  };
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function writeAtomic(file, text, mode) {
  const temp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, text, mode ? { encoding: 'utf8', mode } : 'utf8');
  fs.renameSync(temp, file);
}

function dropContentLength(init) {
  if (!init || !init.headers) return { ...(init || {}) };
  try {
    if (typeof Headers !== 'undefined' && init.headers instanceof Headers) {
      const headers = new Headers(init.headers);
      headers.delete('content-length');
      return { ...init, headers };
    }
    if (Array.isArray(init.headers)) {
      return { ...init, headers: init.headers.filter(([name]) => String(name).toLowerCase() !== 'content-length') };
    }
    if (typeof init.headers === 'object') {
      const headers = {};
      for (const [name, value] of Object.entries(init.headers)) {
        if (String(name).toLowerCase() !== 'content-length') headers[name] = value;
      }
      return { ...init, headers };
    }
  } catch {}
  return { ...init };
}

module.exports = function (ctx) {
  let settings = normalizeSettings(ctx.getSettings());
  const log = (...args) => ctx.log(...args);
  const stats = {
    factPatches: 0, filteredResponses: 0, lastFactAt: null, lastFilterAt: null,
    netHook: false, forkHook: false,
  };

  // ------------------------------------------------------------ runtime config
  function runtimeConfig() {
    return {
      enabled: settings.enabled,
      antiBlock: settings.enabled,
      hostPid: process.pid,
      rules: settings.rules,
      rawRules: settings.rawRules,
    };
  }
  // Anti-block is the single master switch for desktop + CLI. If it is on
  // without an explicit profile yet, create a fixed random profile once so
  // enabling the switch actually masks desktop fields as well as CLI reports.
  if (settings.enabled && Object.keys(settings.rules).length === 0) {
    const generated = catalog.generateRandomProfileRules();
    try {
      const saved = ctx.setSettings({
        enabled: true,
        antiBlock: true,
        rules: generated,
        rawRules: settings.rawRules,
      });
      settings = normalizeSettings(saved && typeof saved === 'object' ? saved : { ...settings, rules: generated });
    } catch (err) {
      settings = normalizeSettings({ ...settings, rules: generated });
      log('auto profile failed:', err && err.message ? err.message : err);
    }
  }
  // Migrate older profiles that predate the CLI rewrite switches. If any CLI
  // switch already exists (including an explicit passthrough), leave the set
  // untouched so user choices are preserved.
  const cliItemIds = catalog.ITEMS.filter((item) => item.layer === 'cli').map((item) => item.id);
  if (settings.enabled && cliItemIds.length && !cliItemIds.some((id) => Object.prototype.hasOwnProperty.call(settings.rules, id))) {
    const rules = { ...settings.rules };
    for (const id of cliItemIds) rules[id] = { mode: 'fixed', value: 'true' };
    try {
      const saved = ctx.setSettings({ ...settings, rules });
      settings = normalizeSettings(saved && typeof saved === 'object' ? saved : { ...settings, rules });
    } catch {
      settings = normalizeSettings({ ...settings, rules });
    }
  }
  // Put runtime files beside the plugin directory (pluginHome), not inside the
  // shipped plugin folder, so an installer build never packages them.
  let configPath = path.join(path.dirname(ctx.dir), 'anti-check-runtime.json');
  try {
    writeAtomic(configPath, JSON.stringify(runtimeConfig(), null, 2));
  } catch (err) {
    try {
      configPath = path.join(electron.app.getPath('userData'), 'anti-check-runtime.json');
      writeAtomic(configPath, JSON.stringify(runtimeConfig(), null, 2));
    } catch (err2) {
      log('cannot write runtime config:', err2 && err2.message ? err2.message : err2);
    }
  }
  try { fs.unlinkSync(configPath + '.status.json'); } catch {}

  function writeRuntimeConfig() {
    const text = JSON.stringify(runtimeConfig(), null, 2);
    try {
      writeAtomic(configPath, text);
    } catch (err) {
      log('cannot write runtime config:', err && err.message ? err.message : err);
    }
  }

  const observedFactsPath = configPath + '.observed-facts.json';
  const observedInnerPath = configPath + '.observed-inner.json';
  const observedGivenPath = configPath + '.observed-given.json';
  const keyPath = path.join(path.dirname(configPath), 'anti-check-key.json');
  const proofKeyPath = path.join(path.dirname(configPath), 'anti-check-proof-key.pem');
  let proofKey = null;
  let nativeAddonPatched = false;
  let hardwareHookStarted = false;

  let keyInfo = null;
  let activeKeyInfo = null;
  let cryptoState = { state: 'waiting-key', checkedAt: Date.now() };
  const builtinKeyInfo = /^[0-9a-f]{64}$/i.test(BUILTIN_KEY_HEX)
    ? {
      keyHex: BUILTIN_KEY_HEX.toLowerCase(),
      keyBase64: Buffer.from(BUILTIN_KEY_HEX, 'hex').toString('base64url'),
      capturedAt: null,
      source: 'builtin',
    }
    : null;
  try {
    const stored = readJson(keyPath);
    if (stored && typeof stored.keyHex === 'string' && /^[0-9a-f]{64}$/i.test(stored.keyHex)) {
      const key = Buffer.from(stored.keyHex, 'hex');
      keyInfo = {
        keyHex: key.toString('hex'),
        keyBase64: key.toString('base64url'),
        capturedAt: Number.isFinite(stored.capturedAt) ? stored.capturedAt : null,
        source: stored.source || 'stored',
      };
    }
  } catch {}

  function keyBuffer(info) {
    return info ? Buffer.from(info.keyHex, 'hex') : null;
  }

  function payloadCandidates() {
    const out = [];
    const add = (p) => { if (p) out.push(p); };
    let appPath = '';
    try {
      appPath = electron.app && typeof electron.app.getAppPath === 'function' ? electron.app.getAppPath() : '';
    } catch {}
    if (appPath) add(path.join(appPath, 'resources', 'umber-finch.bin'));
    try {
      const resources = process.resourcesPath;
      if (resources) {
        add(path.join(resources, 'umber-finch.bin'));
        add(path.join(resources, 'app', 'resources', 'umber-finch.bin'));
        add(path.join(resources, 'app.asar', 'resources', 'umber-finch.bin'));
      }
    } catch {}
    return [...new Set(out)];
  }

  function findPayload() {
    for (const candidate of payloadCandidates()) {
      try {
        const buffer = fs.readFileSync(candidate);
        if (buffer.length > 8) return { path: candidate, buffer };
      } catch {}
    }
    return null;
  }

  function refreshCrypto() {
    let appVersion = '';
    try {
      appVersion = electron.app && typeof electron.app.getVersion === 'function' ? electron.app.getVersion() : '';
    } catch {}
    const found = findPayload();
    if (!found) {
      activeKeyInfo = keyInfo || builtinKeyInfo;
      cryptoState = { state: 'payload-error', error: 'umber-finch.bin not found', appVersion, checkedAt: Date.now() };
      return cryptoState;
    }
    const common = {
      appVersion,
      payloadPath: found.path,
      payloadSize: found.buffer.length,
      payloadSha256: nodeCrypto.createHash('sha256').update(found.buffer).digest('hex'),
      checkedAt: Date.now(),
    };
    const candidates = [];
    if (builtinKeyInfo) candidates.push(builtinKeyInfo);
    if (keyInfo && (!builtinKeyInfo || keyInfo.keyHex !== builtinKeyInfo.keyHex)) candidates.push(keyInfo);
    if (!candidates.length) {
      activeKeyInfo = null;
      cryptoState = { ...common, state: 'waiting-key' };
      return cryptoState;
    }
    let firstFailure = null;
    for (const candidate of candidates) {
      const result = decrypt.decryptPayload(found.buffer, keyBuffer(candidate));
      if (result.ok) {
        activeKeyInfo = candidate;
        cryptoState = {
          ...decrypt.summary(result),
          ...common,
          state: 'ok',
        };
        return cryptoState;
      }
      if (!firstFailure) firstFailure = result;
    }
    activeKeyInfo = keyInfo || builtinKeyInfo;
    cryptoState = {
      ...decrypt.summary(firstFailure),
      ...common,
      state: firstFailure && firstFailure.chunkCount ? 'key-mismatch' : 'payload-error',
    };
    return cryptoState;
  }

  function captureGrant(grant) {
    try {
      if (typeof grant !== 'string' || grant.length < 131) return;
      const raw = Buffer.from(grant, 'base64url');
      if (raw.length < 98) return;
      const key = raw.subarray(0, 32);
      keyInfo = {
        keyHex: key.toString('hex'),
        keyBase64: key.toString('base64url'),
        capturedAt: Date.now(),
        source: 'device_check_token',
      };
      try {
        writeAtomic(keyPath, JSON.stringify(keyInfo, null, 2), 0o600);
      } catch (err) {
        log('cannot persist key:', err && err.message ? err.message : err);
      }
      refreshCrypto();
      log('grant captured; decrypt state=' + cryptoState.state +
        (cryptoState.chunkIndex !== undefined ? ' chunk=' + (cryptoState.chunkIndex + 1) + '/' + cryptoState.chunkCount : ''));
      if (typeof ctx.emit === 'function') ctx.emit('grant-captured', { state: cryptoState.state });
    } catch (err) {
      log('grant capture failed:', err && err.message ? err.message : err);
    }
  }

  function recordObservedFacts(facts) {
    try {
      if (!facts || typeof facts !== 'object' || Array.isArray(facts)) return;
      const updates = {};
      for (const item of catalog.ITEMS) {
        if (item.layer !== 'outer') continue;
        if (!Object.prototype.hasOwnProperty.call(facts, item.field)) continue;
        updates[item.id] = { value: catalog.valueToText(item, facts[item.field]), at: Date.now() };
      }
      if (!Object.keys(updates).length) return;
      const existing = readJson(observedFactsPath) || {};
      writeAtomic(observedFactsPath, JSON.stringify({ ...existing, ...updates }));
    } catch {}
  }

  function observedState() {
    const flatten = (file) => {
      const data = readJson(file) || {};
      const out = {};
      for (const [id, entry] of Object.entries(data)) {
        if (entry && typeof entry === 'object' && 'value' in entry) out[id] = String(entry.value);
        else if (entry !== undefined && entry !== null) out[id] = String(entry);
      }
      return out;
    };
    return { facts: flatten(observedFactsPath), inner: flatten(observedInnerPath), given: flatten(observedGivenPath) };
  }

  function rewriteDesktopDeviceHeader(init) {
    if (!settings.enabled || !init || !init.headers) return null;
    let fake = null;
    try { fake = require('./cli-transform.cjs').desktopDeviceId(); } catch { return null; }
    if (!fake) return null;
    try {
      const headers = init.headers;
      if (typeof Headers !== 'undefined' && headers instanceof Headers) {
        if (!headers.has('anthropic-device-id')) return null;
        const next = new Headers(headers);
        next.set('anthropic-device-id', fake);
        return { ...init, headers: next };
      }
      if (Array.isArray(headers)) {
        let changed = false;
        const next = [];
        for (let i = 0; i + 1 < headers.length; i += 2) {
          if (String(headers[i]).toLowerCase() === 'anthropic-device-id') {
            next.push(headers[i], fake);
            changed = true;
          } else {
            next.push(headers[i], headers[i + 1]);
          }
        }
        return changed ? { ...init, headers: next } : null;
      }
      if (typeof headers === 'object') {
        let changed = false;
        const next = {};
        for (const [name, value] of Object.entries(headers)) {
          if (name.toLowerCase() === 'anthropic-device-id') {
            next[name] = fake;
            changed = true;
          } else {
            next[name] = value;
          }
        }
        return changed ? { ...init, headers: next } : null;
      }
    } catch {}
    return null;
  }

  // ------------------------------------------- d39 software proof (main addon)
  function ensureProofKey() {
    if (!proofKey) proofKey = proof.loadOrCreateKey(proofKeyPath);
    return proofKey;
  }

  function shouldFakeD39(alias) {
    if (!settings.enabled || typeof alias !== 'string' || !alias.startsWith('umber-finch')) return false;
    const item = catalog.BY_ID.get('given.d39');
    const rule = catalog.normalizeRule(settings.rules['given.d39']);
    if (rule.mode === 'pass') return false;
    if (rule.mode === 'random') return true;
    return catalog.parseValue(item, rule.value) === true;
  }

  function patchHardwareAddon(addon) {
    if (!addon) return false;
    if (addon.hardwareKeyGetOrCreate && addon.hardwareKeyGetOrCreate.__antiCheckHardwareWrapped) {
      nativeAddonPatched = true;
      return true;
    }
    if (typeof addon.hardwareKeyGetOrCreate !== 'function' || typeof addon.hardwareKeySign !== 'function') return false;
    const originalGet = addon.hardwareKeyGetOrCreate;
    const originalSign = addon.hardwareKeySign;
    const wrappedGet = async function antiCheckHardwareGet(alias, ...rest) {
      if (shouldFakeD39(alias)) {
        try {
          const key = ensureProofKey();
          return { publicKeySpki: key.spki, isHardwareBacked: false, isMlDsa: false };
        } catch (err) {
          log('d39 proof key failed:', err && err.message ? err.message : err);
        }
      }
      return originalGet.call(this, alias, ...rest);
    };
    const wrappedSign = async function antiCheckHardwareSign(alias, digest, ...rest) {
      if (shouldFakeD39(alias)) {
        try {
          return proof.signDigest(ensureProofKey(), digest);
        } catch (err) {
          log('d39 proof sign failed:', err && err.message ? err.message : err);
        }
      }
      return originalSign.call(this, alias, digest, ...rest);
    };
    wrappedGet.__antiCheckHardwareWrapped = true;
    wrappedSign.__antiCheckHardwareWrapped = true;
    try {
      addon.hardwareKeyGetOrCreate = wrappedGet;
      addon.hardwareKeySign = wrappedSign;
      nativeAddonPatched = true;
      return true;
    } catch (err) {
      log('hardware addon patch failed:', err && err.message ? err.message : err);
      return false;
    }
  }

  function findMainNativeAddon() {
    const candidates = [];
    try {
      const appPath = electron.app.getAppPath();
      candidates.push(createRequire(path.join(appPath, 'package.json')).resolve('@ant/claude-native'));
    } catch {}
    try {
      const resources = process.resourcesPath;
      if (resources) {
        candidates.push(
          path.join(resources, 'app.asar', 'node_modules', '@ant', 'claude-native'),
          path.join(resources, 'app', 'node_modules', '@ant', 'claude-native'),
          path.join(resources, 'app', 'node_modules', '@ant', 'claude-native', 'index.js'));
      }
    } catch {}
    const seen = new Set();
    for (const candidate of candidates) {
      if (!candidate || seen.has(candidate)) continue;
      seen.add(candidate);
      try {
        if (!fs.existsSync(candidate)) continue;
        const addon = require(candidate);
        if (patchHardwareAddon(addon)) return addon;
      } catch (err) {
        log('hardware addon candidate failed:', err && err.message ? err.message : err);
      }
    }
    return null;
  }

  function installHardwareHook() {
    try {
      if (findMainNativeAddon()) log('hardware key hook installed');
      else log('hardware key hook deferred to module load');
    } catch (err) {
      log('hardware key hook setup failed:', err && err.message ? err.message : err);
    }
    try {
      const Module = require('node:module');
      if (!Module._load.__antiCheckHardwareModuleHook) {
        const originalLoad = Module._load;
        const wrappedLoad = function antiCheckHardwareModuleLoad(request, parent, isMain) {
          const result = originalLoad.apply(this, arguments);
          try {
            if ((request === '@ant/claude-native' || (typeof request === 'string' && request.endsWith('claude-native-binding.node'))) && result) {
              if (patchHardwareAddon(result)) log('hardware key hook patched on module load');
            }
          } catch {}
          return result;
        };
        wrappedLoad.__antiCheckHardwareModuleHook = true;
        Module._load = wrappedLoad;
      }
    } catch {}
  }

  function save(next) {
    const normalized = normalizeSettings(next);
    const saved = ctx.setSettings({
      enabled: normalized.enabled,
      antiBlock: normalized.antiBlock,
      rules: normalized.rules,
      rawRules: normalized.rawRules,
    });
    settings = normalizeSettings(saved && typeof saved === 'object' ? saved : normalized);
    writeRuntimeConfig();
    return viewState();
  }

  function viewState() {
    let workerStatus = null;
    try { workerStatus = JSON.parse(fs.readFileSync(configPath + '.status.json', 'utf8')); } catch {}
    const shownKey = activeKeyInfo || keyInfo || builtinKeyInfo;
    const crypto = {
      ...cryptoState,
      keyHex: shownKey ? shownKey.keyHex : null,
      keyBase64: shownKey ? shownKey.keyBase64 : null,
      keyCapturedAt: shownKey ? shownKey.capturedAt : null,
      keySource: shownKey ? shownKey.source : null,
    };
    return {
      enabled: settings.enabled,
      antiBlock: settings.enabled,
      rules: settings.rules,
      rawRules: settings.rawRules,
      crypto,
      observed: observedState(),
      stats: {
        factPatches: stats.factPatches,
        filteredResponses: stats.filteredResponses,
        lastFactAt: stats.lastFactAt,
        lastFilterAt: stats.lastFilterAt,
        netHook: stats.netHook,
        forkHook: stats.forkHook,
        workerPatch: workerStatus ? workerStatus.ok === true : null,
        workerHookAt: workerStatus && Number.isFinite(workerStatus.at) ? workerStatus.at : null,
        workerHookDetail: workerStatus && typeof workerStatus.detail === 'string' ? workerStatus.detail : '',
      },
    };
  }

  // -------------------------------------------------------- outer facts (net.fetch)
  function installNetHook() {
    try {
      const net = electron.net;
      if (!net || typeof net.fetch !== 'function') { log('electron.net.fetch is unavailable'); return; }
      if (net.fetch.__antiCheckWrapped) { stats.netHook = true; return; }
      const originalFetch = net.fetch;
      const wrapped = async function antiCheckFetch(input, init) {
        if (!outer.isDeviceCheckUrl(input)) {
          return originalFetch.apply(this, arguments);
        }
        let nextInit = init;
        if (settings.enabled) {
          const rewritten = rewriteDesktopDeviceHeader(init);
          if (rewritten) nextInit = rewritten;
        }
        let parsed = null;
        const text = outer.requestBodyText(init);
        if (text) {
          try { parsed = JSON.parse(text); } catch { parsed = null; }
          const syncR = parsed && parsed.sync && typeof parsed.sync.r === 'string' ? parsed.sync.r : null;
          if (syncR) {
            try { recordObservedFacts(JSON.parse(syncR)); } catch {}
          }
          const patched = outer.patchRequestBody(text, settings);
          if (patched.changed) {
            parsed = JSON.parse(patched.text);
            nextInit = dropContentLength({ ...(nextInit || {}), body: patched.text });
            stats.factPatches++;
            stats.lastFactAt = Date.now();
          }
        }
        const response = await originalFetch.call(this, input, nextInit);
        let responseData = null;
        try { responseData = await response.clone().json(); } catch {}
        if (responseData && typeof responseData.g === 'string') captureGrant(responseData.g);
        return response;
      };
      wrapped.__antiCheckWrapped = true;
      net.fetch = wrapped;
      stats.netHook = true;
      log('net.fetch hook installed');
    } catch (err) {
      log('net.fetch hook failed:', err && err.message ? err.message : err);
    }
  }

  // ------------------------------------------- worker ask mock (utilityProcess.fork)
  function installForkHook() {
    try {
      const utilityProcess = electron.utilityProcess;
      if (!utilityProcess || typeof utilityProcess.fork !== 'function') {
        log('electron.utilityProcess.fork is unavailable');
        return;
      }
      const originalFork = utilityProcess.fork;
      if (originalFork.__antiCheckWrapped) { stats.forkHook = true; return; }
      const hookPath = path.join(__dirname, 'worker-hook.cjs');
      if (!fs.existsSync(hookPath)) { log('worker-hook.cjs is missing'); return; }
      const wrapped = function antiCheckFork(modulePath, args, options) {
        try {
          const name = String(modulePath || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop();
          if (name === 'heavyWorkWorker.js') {
            let realArgs = args;
            let realOptions = options;
            if (realArgs && !Array.isArray(realArgs)) { realOptions = realArgs; realArgs = []; }
            const nextOptions = { ...(realOptions && typeof realOptions === 'object' ? realOptions : {}) };
            const baseEnv = realOptions && realOptions.env && typeof realOptions.env === 'object'
              ? realOptions.env
              : process.env;
            nextOptions.env = {
              ...baseEnv,
              ANTI_CHECK_ENTRY: modulePath,
              ANTI_CHECK_CONFIG: configPath,
            };
            return originalFork.call(this, hookPath, Array.isArray(realArgs) ? realArgs : [], nextOptions);
          }
        } catch (err) {
          log('fork hook fallback:', err && err.message ? err.message : err);
        }
        return originalFork.apply(this, arguments);
      };
      wrapped.__antiCheckWrapped = true;
      utilityProcess.fork = wrapped;
      stats.forkHook = true;
      log('utilityProcess.fork hook installed');
    } catch (err) {
      log('fork hook failed:', err && err.message ? err.message : err);
    }
  }

  installHardwareHook();
  installNetHook();
  installForkHook();
  refreshCrypto();
  log('crypto state=' + cryptoState.state +
    (cryptoState.chunkIndex !== undefined ? ' chunk=' + (cryptoState.chunkIndex + 1) + '/' + cryptoState.chunkCount : '') +
    ' key=' + (activeKeyInfo || keyInfo || builtinKeyInfo ? 'present' : 'none'));

  // --------------------------------------------------------------- RPC / settings
  ctx.rpc.handle('getCatalog', () => catalog.publicCatalog());
  ctx.rpc.handle('getState', () => viewState());
  ctx.rpc.handle('setFlag', (name, value) => {
    if (!['enabled', 'antiBlock'].includes(name)) throw new Error('unknown flag: ' + name);
    const on = value === true;
    const next = { ...settings, enabled: on, antiBlock: on };
    if (on && Object.keys(settings.rules).length === 0) next.rules = catalog.generateRandomProfileRules();
    if (on && !cliItemIds.some((id) => Object.prototype.hasOwnProperty.call(next.rules || {}, id))) {
      next.rules = { ...(next.rules || {}) };
      for (const id of cliItemIds) next.rules[id] = { mode: 'fixed', value: 'true' };
    }
    return save(next);
  });
  ctx.rpc.handle('setRule', (id, rule) => {
    if (typeof id !== 'string' || !catalog.BY_ID.has(id)) throw new Error('unknown item: ' + id);
    const item = catalog.BY_ID.get(id);
    const normalized = catalog.normalizeRule(rule);
    const rules = { ...settings.rules };
    if (normalized.mode === 'pass' && item.layer !== 'cli') delete rules[id]; else rules[id] = normalized;
    return save({ ...settings, rules });
  });
  ctx.rpc.handle('setRules', (input) => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('rules must be an object');
    const rules = { ...settings.rules };
    for (const [id, rule] of Object.entries(input)) {
      if (!catalog.BY_ID.has(id)) throw new Error('unknown item: ' + id);
      const item = catalog.BY_ID.get(id);
      const normalized = catalog.normalizeRule(rule);
      if (normalized.mode === 'pass' && item.layer !== 'cli') delete rules[id]; else rules[id] = normalized;
    }
    return save({ ...settings, rules });
  });
  ctx.rpc.handle('generateRandomProfile', () => {
    return save({
      ...settings,
      enabled: true,
      antiBlock: true,
      rules: catalog.generateRandomProfileRules(),
    });
  });
  ctx.rpc.handle('applyRecommended', () => {
    return save({
      ...settings,
      enabled: true,
      antiBlock: true,
      rules: catalog.generateRandomProfileRules(),
    });
  });
  ctx.rpc.handle('resetAll', () => save(defaultSettings()));
  ctx.rpc.handle('setRawRules', (list) => {
    return save({ ...settings, rawRules: catalog.normalizeRawRules(list) });
  });
  ctx.rpc.handle('getStatus', () => viewState());
  ctx.rpc.handle('refreshCrypto', () => {
    refreshCrypto();
    return viewState();
  });
  ctx.rpc.handle('copyKey', () => {
    const shownKey = activeKeyInfo || keyInfo || builtinKeyInfo;
    if (!shownKey) throw new Error('no key available');
    electron.clipboard.writeText(shownKey.keyHex);
    return { ok: true };
  });

  ctx.onReady(() => {
    refreshCrypto();
    if (!nativeAddonPatched) {
      try { if (findMainNativeAddon()) log('hardware key hook installed on ready'); } catch {}
    }
    ctx.log('anti-check ready; rules=' + Object.keys(settings.rules).length +
      ' raw=' + settings.rawRules.length + ' netHook=' + stats.netHook +
      ' forkHook=' + stats.forkHook + ' decrypt=' + cryptoState.state);
  });
};
