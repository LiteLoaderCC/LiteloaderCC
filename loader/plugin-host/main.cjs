'use strict';
/**
 * claude-plugin-host: main-process core.
 *
 * Usage (must run before the original launcher):
 *   const host = require('./plugin-host/main.cjs').init({ pluginHome, logFile });
 *
 * init() is synchronous and never throws: a broken plugin or host stage is
 * logged, and the original application still starts.
 */
const fs = require('fs');
const path = require('path');
const util = require('util');
const { EventEmitter } = require('events');
const { StateStore } = require('./state-store.cjs');

const HOST_NAME = 'claude-plugin-host';
const HOST_VERSION = '0.1.0';
const PRELOAD_ID = 'claude-plugin-host-runtime';
const PRELOAD_FILE = path.join(__dirname, 'runtime-preload.cjs');
// Holds the page with the switches: disabling it would leave no way back.
const HOME_PLUGIN_ID = 'liteloader-home';
// Plugins that became part of another one. A copy left in the plugin directory
// would do the same work twice.
const MERGED = new Map([['login-notice', HOME_PLUGIN_ID]]);
const PLUGIN_ID_RE = /^[a-z0-9._-]+$/i;
const MAX_REMOTE_LOG = 4000;
const MAX_PRELOAD_LOG = 800;
const MAX_HREF_LOG = 200;

// Claude's own pages: the website, the bundled app and the bundled windows. Any
// other page, such as a site in the built-in browser, gets no plugins or RPC.
const TRUSTED_ORIGINS = new Set(['https://claude.ai', 'app://localhost', 'claude-ui://bundle']);

const CHANNEL = {
  rpc: 'claude-plugin-host:rpc',
  preloadReady: 'claude-plugin-host:preload-ready',
  preloadLog: 'claude-plugin-host:preload-log',
  rendererScripts: 'claude-plugin-host:get-renderer-scripts',
};

// ---------------------------------------------------------------- helpers

function errText(e) {
  try {
    return e && e.stack ? String(e.stack) : String(e);
  } catch {
    return '<unprintable error>';
  }
}

function errMessage(e) {
  try {
    return e && e.message ? String(e.message) : String(e);
  } catch {
    return '<unprintable error>';
  }
}

function format(value) {
  if (typeof value === 'string') return value;
  try {
    return util.inspect(value, { depth: 4, breakLength: Infinity });
  } catch {
    return '<unprintable>';
  }
}

/** Renderer-supplied text: keep it on one line and bounded in size. */
function remoteText(value) {
  const text = format(value).replace(/\r?\n/g, '\\n');
  return text.length > MAX_REMOTE_LOG ? text.slice(0, MAX_REMOTE_LOG) + '...' : text;
}

/** Like remoteText, but at most max characters including the ellipsis. */
function shortText(value, max) {
  const text = remoteText(value);
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}

function senderId(event) {
  return event && event.sender ? event.sender.id : '?';
}

/** The origin of the page that sent a message, or a description if unknown. */
function senderOrigin(event) {
  try {
    const { protocol, host } = new URL(event.senderFrame.url);
    return `${protocol}//${host}`; // URL.origin is "null" for custom schemes
  } catch {
    return '<unknown>'; // the frame is gone, or has no valid address
  }
}

/** Whether a message comes from the main frame of one of Claude's own pages. */
function isTrusted(event) {
  try {
    return event.senderFrame.parent === null && TRUSTED_ORIGINS.has(senderOrigin(event));
  } catch {
    return false;
  }
}

function createLogger(logFile) {
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
  } catch { /* the append below is guarded as well */ }
  return function log(...args) {
    const line = `[${new Date().toISOString()}] [plugin-host] ${args.map(format).join(' ')}`;
    try { fs.appendFileSync(logFile, line + '\n', 'utf8'); } catch { /* ignore */ }
    try { console.log(line); } catch { /* ignore */ }
  };
}

/** Resolve a manifest path to an absolute path that stays inside the plugin. */
function resolveInside(dir, file) {
  if (typeof file !== 'string' || !file) throw new Error('path must be a non-empty string');
  const full = path.resolve(dir, file);
  const rel = path.relative(dir, full);
  if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    throw new Error(`path is outside the plugin directory: ${file}`);
  }
  return full;
}

// ------------------------------------------------------------------- host

class PluginHost {
  constructor(options) {
    this.name = HOST_NAME;
    this.version = HOST_VERSION;
    this.pluginHome = path.resolve(
      options.pluginHome || path.join(path.dirname(process.execPath), 'plugins'));
    this.logFile = path.resolve(
      options.logFile || path.join(this.pluginHome, 'plugin-host.log'));
    this.log = createLogger(this.logFile);

    this.state = new StateStore(path.join(this.pluginHome, 'plugin-host.json'), this.log);
    this.plugins = new Map(); // id -> record
    this.events = new EventEmitter(); // bus shared by all plugins
    this.events.setMaxListeners(0);
    this.ready = false;
    this.readyQueue = [];
    this.sessions = new WeakSet(); // sessions that already have the preload
    this.electron = null;
    this.installForSession = this.installForSession.bind(this);
  }

  /** Run one stage; a failure must not prevent later stages from running. */
  stage(name, fn) {
    try {
      fn();
    } catch (e) {
      this.log(`stage "${name}" failed: ${errText(e)}`);
    }
  }

  /** Call plugin code, logging both sync throws and async rejections. */
  guard(label, fn, ...args) {
    try {
      const result = fn(...args);
      if (result && typeof result.then === 'function') {
        result.then(undefined, (e) => this.log(`${label} rejected: ${errText(e)}`));
      }
    } catch (e) {
      this.log(`${label} threw: ${errText(e)}`);
    }
  }

  start() {
    this.log(`boot host=${HOST_VERSION} electron=${process.versions.electron || 'n/a'} ` +
      `node=${process.versions.node} pid=${process.pid} pluginHome=${this.pluginHome}`);
    this.stage('electron', () => { this.electron = require('electron'); });
    this.stage('ipc', () => this.registerIpc());
    this.stage('lifecycle', () => this.registerLifecycle());
    this.stage('plugins', () => this.loadPlugins());
  }

  // ------------------------------------------------- lifecycle / sessions

  registerLifecycle() {
    const { app } = this.electron;
    app.on('session-created', this.installForSession);
    if (app.isReady()) {
      this.handleReady();
    } else {
      // The event, not whenReady(): this listener is added before the launcher's,
      // so the preload is registered before the app can create its windows.
      app.once('ready', () => this.handleReady());
    }
  }

  handleReady() {
    if (this.ready) return;
    this.ready = true;
    this.log('app ready');
    this.stage('default session', () => {
      this.installForSession(this.electron.session.defaultSession);
    });
    for (const { label, fn } of this.readyQueue.splice(0)) this.guard(label, fn);
  }

  installForSession(ses) {
    try {
      if (!ses || this.sessions.has(ses)) return;
      if (!fs.existsSync(PRELOAD_FILE)) {
        this.log(`preload not registered, file missing: ${PRELOAD_FILE}`);
        return;
      }
      if (typeof ses.registerPreloadScript === 'function') {
        ses.registerPreloadScript({ type: 'frame', id: PRELOAD_ID, filePath: PRELOAD_FILE });
      } else if (typeof ses.setPreloads === 'function') {
        // Legacy API: setPreloads replaces the list, so keep existing entries.
        const current = typeof ses.getPreloads === 'function' ? ses.getPreloads() : [];
        if (!current.includes(PRELOAD_FILE)) ses.setPreloads([...current, PRELOAD_FILE]);
      } else {
        this.log('preload registration is not supported by this session');
        return;
      }
      this.sessions.add(ses);
      this.log(`preload registered: storagePath=${ses.storagePath || '<in-memory>'}`);
    } catch (e) {
      this.log(`preload registration failed: ${errText(e)}`);
    }
  }

  // ------------------------------------------------------------- plugins

  /**
   * Scan the direct subdirectories of the plugin directory. Return records with
   * valid, unique ids, sorted by id. The first occurrence of an id wins.
   */
  discover() {
    fs.mkdirSync(this.pluginHome, { recursive: true });
    const found = new Map();
    for (const name of fs.readdirSync(this.pluginHome).sort()) {
      const dir = path.join(this.pluginHome, name);
      const manifestFile = path.join(dir, 'plugin.json');
      const skip = (reason) => this.log(`skip ${name}: ${reason}`);
      try {
        if (!fs.statSync(dir).isDirectory()) continue; // follows junctions
        if (!fs.existsSync(manifestFile)) {
          skip('no plugin.json');
          continue;
        }
        const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8').replace(/^\uFEFF/, ''));
        const id = manifest && manifest.id;
        if (typeof id !== 'string' || !PLUGIN_ID_RE.test(id)) {
          skip('missing or invalid id');
        } else if (found.has(id)) {
          skip(`duplicate id "${id}" already taken by ${found.get(id).dir}`);
        } else {
          found.set(id, { id, manifest, dir });
        }
      } catch (e) {
        skip(errMessage(e));
      }
    }
    return [...found.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  }

  loadPlugins() {
    const all = this.discover();
    const ids = new Set(all.map((item) => item.id));
    const found = all.filter(({ id }) => {
      const target = MERGED.get(id);
      if (!ids.has(target)) return true;
      this.log(`skip ${id}: now part of ${target}, its directory can be deleted`);
      return false;
    });
    this.log(`discovered ${found.length} plugin(s)`);
    this.state.load();
    for (const item of found) {
      // Fixed until the next start; the state has what the user chose since.
      const skipped = this.state.isDisabled(item.id);
      const record = { ...item, skipped, loaded: false, error: null, rpc: new Map() };
      this.plugins.set(record.id, record);
      if (skipped) {
        this.log(`plugin ${record.id}: disabled`);
        continue;
      }
      this.loadPlugin(record);
      const m = record.manifest;
      this.log(`plugin ${record.id}: name=${m.name || record.id} version=${m.version || '0.0.0'} ` +
        `main=${m.main || '-'} renderer=${m.renderer || '-'} loaded=${record.loaded} ` +
        `rpc=[${[...record.rpc.keys()].join(', ')}]`);
    }
    const loaded = [...this.plugins.values()].filter((p) => p.loaded).length;
    this.log(`loaded ${loaded}/${found.length} plugin(s)`);
  }

  loadPlugin(record) {
    const fail = (e) => {
      record.loaded = false;
      record.error = errMessage(e);
      record.rpc.clear();
      this.log(`plugin ${record.id} failed to load: ${errText(e)}`);
    };
    try {
      if (record.manifest.main) {
        const file = resolveInside(record.dir, record.manifest.main);
        if (!fs.existsSync(file)) throw new Error(`main not found: ${file}`);
        const mod = require(file);
        const entry = mod && mod.default ? mod.default : mod;
        const ctx = this.createContext(record);
        let result;
        if (typeof entry === 'function') result = entry(ctx);
        else if (entry && typeof entry.apply === 'function') result = entry.apply(ctx);
        else throw new Error('main must export a function or an object with apply(ctx)');
        // init is synchronous, so an async entry is only watched for failure.
        if (result && typeof result.then === 'function') result.then(undefined, fail);
      }
      record.loaded = true; // renderer-only plugins count as loaded
    } catch (e) {
      fail(e);
    }
  }

  createContext(record) {
    const { id } = record;
    const requireFn = (fn, what) => {
      if (typeof fn !== 'function') throw new TypeError(`${what} must be a function`);
    };
    return {
      id,
      manifest: record.manifest,
      dir: record.dir,
      log: (...args) => this.log(`[${id}]`, ...args),
      getSettings: () => this.state.getSettings(id),
      setSettings: (patch) => this.state.setSettings(id, patch),
      onReady: (fn) => {
        requireFn(fn, 'onReady callback');
        const label = `plugin ${id} onReady`;
        if (this.ready) this.guard(label, fn);
        else this.readyQueue.push({ label, fn });
      },
      /** Subscribe to the shared bus; returns an unsubscribe function. */
      on: (event, cb) => {
        requireFn(cb, 'event callback');
        const listener = (...args) => this.guard(`plugin ${id} on(${String(event)})`, cb, ...args);
        this.events.on(event, listener);
        return () => this.events.removeListener(event, listener);
      },
      emit: (event, ...args) => {
        // EventEmitter throws on 'error' without listeners; avoid that.
        if (this.events.listenerCount(event) === 0) return false;
        return this.events.emit(event, ...args);
      },
      rpc: {
        handle: (method, fn) => {
          if (typeof method !== 'string' || !method) {
            throw new TypeError('rpc method must be a non-empty string');
          }
          requireFn(fn, 'rpc handler');
          if (record.rpc.has(method)) this.log(`warning: rpc handler ${id}.${method} overwritten`);
          record.rpc.set(method, fn);
        },
      },
    };
  }

  getPlugins() {
    return [...this.plugins.values()].map((p) => ({
      id: p.id,
      name: p.manifest.name || p.id,
      version: p.manifest.version || '0.0.0',
      description: p.manifest.description || '',
      enabled: !this.state.isDisabled(p.id),
      loaded: p.loaded,
      rpcMethods: [...p.rpc.keys()],
    }));
  }

  /** Takes effect on the next start. */
  setPluginEnabled(id, enabled) {
    this.requirePlugin(id);
    if (typeof enabled !== 'boolean') throw new TypeError('enabled must be a boolean');
    if (id === HOME_PLUGIN_ID && !enabled) throw new Error(`${id} cannot be disabled`);
    this.state.setDisabled(id, !enabled);
    this.log(`plugin ${id}: ${enabled ? 'enabled' : 'disabled'} for the next start`);
  }

  requirePlugin(id) {
    const record = this.plugins.get(id);
    if (!record) throw new Error(`plugin not found: ${remoteText(id)}`);
    return record;
  }

  getRendererScripts() {
    const scripts = [];
    for (const p of this.plugins.values()) {
      if (p.skipped || !p.manifest.renderer) continue;
      try {
        const file = resolveInside(p.dir, p.manifest.renderer);
        scripts.push({ pluginId: p.id, code: fs.readFileSync(file, 'utf8') });
      } catch (e) {
        this.log(`renderer script of ${p.id} skipped: ${errMessage(e)}`);
      }
    }
    return scripts;
  }

  // ----------------------------------------------------------------- IPC

  registerIpc() {
    const { ipcMain } = this.electron;

    // The sender is checked first and synchronously: a frame can navigate later.
    ipcMain.handle(CHANNEL.rpc, async (event, method, payload) => {
      if (!isTrusted(event)) {
        this.log(`rpc refused: sender=${senderId(event)} origin=${shortText(senderOrigin(event), MAX_HREF_LOG)}`);
        throw new Error('Plugin RPC is not available to this page');
      }
      const started = Date.now();
      const target = method === 'plugin.invoke' && payload
        ? ` ${remoteText(payload.pluginId)}.${remoteText(payload.method)}` : '';
      const label = `rpc ${remoteText(method)}${target} sender=${senderId(event)}`;
      try {
        const result = await this.dispatch(method, payload);
        this.log(`${label} ok ${Date.now() - started}ms`);
        return result;
      } catch (e) {
        this.log(`${label} failed ${Date.now() - started}ms: ${errText(e)}`);
        throw e;
      }
    });

    ipcMain.on(CHANNEL.preloadReady, (event, info) => {
      if (!isTrusted(event) || !info) return;
      this.log(`preload ready: sender=${senderId(event)} ` +
        `href=${shortText(info.href, MAX_HREF_LOG)}`);
    });

    ipcMain.on(CHANNEL.preloadLog, (event, msg) => {
      if (!isTrusted(event)) return;
      this.log(`preload log: sender=${senderId(event)} ${shortText(msg, MAX_PRELOAD_LOG)}`);
    });

    ipcMain.on(CHANNEL.rendererScripts, (event) => {
      // sendSync blocks the renderer, so returnValue must always be assigned.
      // null tells the preload that this page gets no plugins.
      let scripts = null;
      try {
        if (isTrusted(event)) scripts = this.getRendererScripts();
      } catch (e) {
        this.log(`get-renderer-scripts failed: ${errText(e)}`);
      }
      event.returnValue = scripts;
    });
  }

  async dispatch(method, payload) {
    switch (method) {
      case 'ping':
        return {
          ok: true,
          host: HOST_NAME,
          version: HOST_VERSION,
          pid: process.pid,
          ts: Date.now(),
          plugins: this.plugins.size,
        };
      case 'getPlugins':
        return this.getPlugins();
      case 'plugin.invoke':
        return this.invokePlugin(payload);
      case 'plugin.setEnabled':
        return this.setPluginEnabled(payload?.pluginId, payload?.enabled);
      case 'settings.get':
        return this.state.getSettings(this.requirePlugin(payload?.pluginId).id);
      case 'settings.set':
        return this.state.setSettings(this.requirePlugin(payload?.pluginId).id, payload.patch);
      default:
        throw new Error(`Unknown plugin-host method: ${remoteText(method)}`);
    }
  }

  async invokePlugin(payload) {
    const { pluginId, method, args } = payload || {};
    const name = `${remoteText(pluginId)}.${remoteText(method)}`;
    if (args != null && !Array.isArray(args)) {
      throw new Error(`Plugin RPC ${name}: args must be an array`);
    }
    const record = this.plugins.get(pluginId);
    if (!record) throw new Error(`Plugin RPC ${name}: plugin not found`);
    const handler = record.rpc.get(method);
    if (!handler) throw new Error(`Plugin RPC ${name}: handler not registered`);
    try {
      return await handler(...(args || []));
    } catch (e) {
      throw new Error(`Plugin RPC ${name} failed: ${errMessage(e)}`, { cause: e });
    }
  }
}

// ------------------------------------------------------------------ entry

let instance = null;

/** Create and start the host. Repeated calls return the same instance. */
function init(options) {
  if (instance) return instance;
  try {
    instance = new PluginHost(options || {});
    instance.start();
  } catch (e) {
    try { console.error('[plugin-host] init failed:', e); } catch { /* ignore */ }
    if (!instance) {
      // Only reachable with invalid options, e.g. a non-string pluginHome.
      try {
        instance = new PluginHost({});
        instance.log(`invalid init options, using defaults: ${errText(e)}`);
        instance.start();
      } catch { /* init must never throw */ }
    }
  }
  return instance;
}

module.exports = { init };
