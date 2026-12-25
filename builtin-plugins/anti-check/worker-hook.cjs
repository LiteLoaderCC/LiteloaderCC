'use strict';
// Entry wrapper injected into the heavy-work utility process by main.cjs.
// It tries to patch the native addon before the original worker loads, but any
// failure here must leave the original worker fully working.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { createRequire } = Module;

const entry = process.env.ANTI_CHECK_ENTRY;
const configPath = process.env.ANTI_CHECK_CONFIG;
delete process.env.ANTI_CHECK_ENTRY;
delete process.env.ANTI_CHECK_CONFIG;
let logCount = 0;
let mockCore = null;
let mockCoreTried = false;

function log(message) {
  if (logCount++ < 10) console.error('[anti-check] ' + message);
}

function getMockCore() {
  if (mockCoreTried) return mockCore;
  mockCoreTried = true;
  try {
    mockCore = require('./mock-core.cjs');
  } catch (err) {
    mockCore = null;
    log('mock modules unavailable: ' + (err && err.message ? err.message : String(err)));
  }
  return mockCore;
}

function writeStatus(ok, detail) {
  if (!configPath) return;
  try {
    const file = configPath + '.status.json';
    const temp = file + '.' + process.pid + '.tmp';
    const status = {
      ok: ok === true,
      at: Date.now(),
      pid: process.pid,
      detail: detail || '',
    };
    fs.writeFileSync(temp, JSON.stringify(status), 'utf8');
    fs.renameSync(temp, file);
  } catch {}
}

function wrapAddon(addon) {
  const core = getMockCore();
  if (!core || !addon || typeof addon.umberFinchAsk !== 'function') return false;
  if (addon.umberFinchAsk.__antiCheckWrapped) return true;
  const wrapped = core.wrapAsk(addon.umberFinchAsk, configPath, log);
  wrapped.__antiCheckWrapped = true;
  addon.umberFinchAsk = wrapped;
  return true;
}

function patchAddon() {
  if (!entry || !configPath) return false;
  if (!getMockCore()) return false;
  const candidates = [];
  try {
    // Resolve the same @ant/claude-native module from the original worker's location.
    const req = createRequire(entry);
    candidates.push(req.resolve('@ant/claude-native'));
  } catch {}
  const dir = path.dirname(entry);
  candidates.push(
    path.resolve(dir, '..', '..', '..', 'node_modules', '@ant', 'claude-native'),
    path.resolve(dir, '..', '..', '..', 'node_modules', '@ant', 'claude-native', 'index.js'),
    path.resolve(dir, '..', '..', '..', 'node_modules', '@ant', 'claude-native', 'claude-native-binding.node'));
  const seen = new Set();
  for (const candidate of candidates) {
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    try {
      // fs.existsSync understands app.asar paths inside Electron.
      if (!fs.existsSync(candidate)) continue;
      const addon = require(candidate);
      if (!wrapAddon(addon)) continue;
      log('patched native addon at ' + candidate);
      return true;
    } catch (err) {
      log('candidate failed ' + candidate + ': ' + (err && err.message ? err.message : String(err)));
    }
  }
  return false;
}

let patched = false;
try {
  patched = patchAddon();
  if (!patched) log('native addon was not patched; running worker unmodified');
} catch (err) {
  log('hook setup failed: ' + (err && err.stack ? err.stack : String(err)));
}
writeStatus(patched, patched ? 'patched before worker entry' : 'not patched');

// Catch a second module instance if the worker resolves the addon differently.
try {
  const originalLoad = Module._load;
  Module._load = function antiCheckModuleLoad(request, parent, isMain) {
    const result = originalLoad.apply(this, arguments);
    try {
      if ((request === '@ant/claude-native' || (typeof request === 'string' && request.endsWith('claude-native-binding.node'))) && result) {
        if (wrapAddon(result)) { patched = true; writeStatus(true, 'patched on module load'); }
      }
    } catch {}
    return result;
  };
} catch {}

// Each task arrives on a transferred MessagePort. Wrap its message listener so
// `umberFinch` given values can be replaced before the original worker reads them.
function patchMessagePort(port) {
  if (!port || typeof port.on !== 'function') return;
  const wrap = (original) => function antiCheckPortOn(event, listener) {
    if (event !== 'message' || typeof listener !== 'function') return original.call(this, event, listener);
    return original.call(this, event, function antiCheckPortMessage(eventObj) {
      try {
        const core = getMockCore();
        if (core && eventObj && eventObj.data) core.applyGivenToTask(eventObj.data, configPath, log);
      } catch (err) {
        log('given hook error: ' + (err && err.message ? err.message : String(err)));
      }
      return listener.call(this, eventObj);
    });
  };
  try {
    const original = port.on;
    const wrapped = wrap(original);
    port.on = wrapped;
    if (port.on === wrapped) {
      try { port.__antiCheckPortPatched = true; } catch {}
      return;
    }
  } catch {}
  try {
    const proto = Object.getPrototypeOf(port);
    if (proto && typeof proto.on === 'function' && !proto.on.__antiCheckPortProto) {
      const wrapped = wrap(proto.on);
      wrapped.__antiCheckPortProto = true;
      proto.on = wrapped;
    }
  } catch {}
}

function patchParentPort() {
  const parentPort = process.parentPort;
  if (!parentPort) return;
  const wrap = (original) => function antiCheckParentOnce(event, listener) {
    if (event !== 'message' || typeof listener !== 'function') return original.call(this, event, listener);
    return original.call(this, event, function antiCheckParentMessage(eventObj) {
      try {
        const ports = eventObj && eventObj.ports;
        if (ports && ports[0]) patchMessagePort(ports[0]);
      } catch (err) {
        log('port hook error: ' + (err && err.message ? err.message : String(err)));
      }
      return listener.call(this, eventObj);
    });
  };
  try {
    const original = parentPort.once;
    if (typeof original === 'function') {
      const wrapped = wrap(original);
      parentPort.once = wrapped;
      if (parentPort.once === wrapped) {
        try { parentPort.__antiCheckParentPatched = true; } catch {}
        return;
      }
    }
  } catch {}
  try {
    const proto = Object.getPrototypeOf(parentPort);
    if (proto && typeof proto.once === 'function' && !proto.once.__antiCheckParentProto) {
      const wrapped = wrap(proto.once);
      wrapped.__antiCheckParentProto = true;
      proto.once = wrapped;
    }
  } catch {}
}

try {
  patchParentPort();
  log('given hook ready');
} catch (err) {
  log('given hook setup failed: ' + (err && err.message ? err.message : String(err)));
}

if (entry) {
  try {
    require(entry);
  } catch (err) {
    console.error('[anti-check] failed to load worker entry: ' + (err && err.stack ? err.stack : String(err)));
    throw err;
  }
} else {
  console.error('[anti-check] ANTI_CHECK_ENTRY is missing');
  process.exitCode = 1;
}
