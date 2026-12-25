'use strict';
// anti-check: mock device-check report fields and native probes.
// It observes two points:
//   1. Electron net.fetch for device_check_token (outer facts in sync.r, optional v filtering)
//   2. utilityProcess.fork, wrapping heavyWorkWorker so its native ask function is mocked.
const fs = require('node:fs');
const path = require('node:path');
const electron = require('electron');
const catalog = require('./catalog.cjs');
const outer = require('./outer.cjs');

const PLUGIN_ID = 'anti-check';

function defaultSettings() {
  return { enabled: true, hideContext: false, hideAttestation: false, rules: {}, rawRules: [] };
}

function normalizeSettings(value) {
  const src = value && typeof value === 'object' ? value : {};
  const rules = {};
  if (src.rules && typeof src.rules === 'object') {
    for (const [id, raw] of Object.entries(src.rules)) {
      if (!catalog.BY_ID.has(id)) continue;
      const rule = catalog.normalizeRule(raw);
      if (rule.mode !== 'pass') rules[id] = rule;
    }
  }
  return {
    enabled: src.enabled !== false,
    hideContext: src.hideContext === true,
    hideAttestation: src.hideAttestation === true,
    rules,
    rawRules: catalog.normalizeRawRules(src.rawRules),
  };
}

function writeAtomic(file, text) {
  const temp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, text, 'utf8');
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
    return { enabled: settings.enabled, rules: settings.rules, rawRules: settings.rawRules };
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

  function save(next) {
    const normalized = normalizeSettings(next);
    const saved = ctx.setSettings({
      enabled: normalized.enabled,
      hideContext: normalized.hideContext,
      hideAttestation: normalized.hideAttestation,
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
    return {
      enabled: settings.enabled,
      hideContext: settings.hideContext,
      hideAttestation: settings.hideAttestation,
      rules: settings.rules,
      rawRules: settings.rawRules,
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
        if (!settings.enabled || !outer.isDeviceCheckUrl(input)) {
          return originalFetch.apply(this, arguments);
        }
        let nextInit = init;
        let parsed = null;
        const text = outer.requestBodyText(init);
        if (text) {
          try { parsed = JSON.parse(text); } catch { parsed = null; }
          const patched = outer.patchRequestBody(text, settings);
          if (patched.changed) {
            parsed = JSON.parse(patched.text);
            nextInit = dropContentLength({ ...(init || {}), body: patched.text });
            stats.factPatches++;
            stats.lastFactAt = Date.now();
          }
        }
        const response = await originalFetch.call(this, input, nextInit);
        const sync = parsed && parsed.sync && typeof parsed.sync === 'object' ? parsed.sync : null;
        if (sync && sync.a === 1 && (settings.hideContext || settings.hideAttestation)) {
          try {
            const data = await response.clone().json();
            if (outer.filterResponseData(data, settings)) {
              const headers = new Headers(response.headers);
              headers.delete('content-length');
              headers.delete('content-encoding');
              headers.delete('transfer-encoding');
              stats.filteredResponses++;
              stats.lastFilterAt = Date.now();
              return new Response(JSON.stringify(data), {
                status: response.status,
                statusText: response.statusText,
                headers,
              });
            }
          } catch (err) {
            log('response filter failed:', err && err.message ? err.message : err);
          }
        }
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

  installNetHook();
  installForkHook();

  // --------------------------------------------------------------- RPC / settings
  ctx.rpc.handle('getCatalog', () => catalog.publicCatalog());
  ctx.rpc.handle('getState', () => viewState());
  ctx.rpc.handle('setFlag', (name, value) => {
    if (!['enabled', 'hideContext', 'hideAttestation'].includes(name)) throw new Error('unknown flag: ' + name);
    return save({ ...settings, [name]: value === true });
  });
  ctx.rpc.handle('setRule', (id, rule) => {
    if (typeof id !== 'string' || !catalog.BY_ID.has(id)) throw new Error('unknown item: ' + id);
    const normalized = catalog.normalizeRule(rule);
    const rules = { ...settings.rules };
    if (normalized.mode === 'pass') delete rules[id]; else rules[id] = normalized;
    return save({ ...settings, rules });
  });
  ctx.rpc.handle('setRules', (input) => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('rules must be an object');
    const rules = { ...settings.rules };
    for (const [id, rule] of Object.entries(input)) {
      if (!catalog.BY_ID.has(id)) throw new Error('unknown item: ' + id);
      const normalized = catalog.normalizeRule(rule);
      if (normalized.mode === 'pass') delete rules[id]; else rules[id] = normalized;
    }
    return save({ ...settings, rules });
  });
  ctx.rpc.handle('randomizeAll', () => {
    const rules = {};
    for (const item of catalog.ITEMS) rules[item.id] = { mode: 'random', value: '' };
    return save({ ...settings, enabled: true, rules });
  });
  ctx.rpc.handle('resetAll', () => save(defaultSettings()));
  ctx.rpc.handle('setRawRules', (list) => {
    return save({ ...settings, rawRules: catalog.normalizeRawRules(list) });
  });
  ctx.rpc.handle('getStatus', () => viewState());

  ctx.onReady(() => ctx.log('anti-check ready; rules=' + Object.keys(settings.rules).length +
    ' raw=' + settings.rawRules.length + ' netHook=' + stats.netHook + ' forkHook=' + stats.forkHook));
};
