// Renderer-side bridge for the Claude plugin host.
// Runs as a preload script; must never throw into Electron.
'use strict';

const { ipcRenderer } = require('electron');

const RPC = 'claude-plugin-host:rpc';
const LOG_CHANNEL = 'claude-plugin-host:preload-log';

function errorText(e) {
  try {
    return String((e && e.message) || e);
  } catch {
    return 'unknown error';
  }
}

function reportError(prefix, e) {
  try {
    ipcRenderer.send(LOG_CHANNEL, 'preload error: ' + prefix + errorText(e));
  } catch {
    // Nothing else can be done safely here.
  }
}

function main() {
  const isMainFrame = typeof process !== 'undefined' && typeof process.isMainFrame === 'boolean'
    ? process.isMainFrame
    : window.top === window;

  // Subframes get no API, no scripts and send no messages.
  if (!isMainFrame) return;

  // The host decides by address which pages get plugins. The others stop here;
  // it would refuse their messages anyway.
  const scripts = ipcRenderer.sendSync('claude-plugin-host:get-renderer-scripts');
  if (!Array.isArray(scripts)) return;

  ipcRenderer.send('claude-plugin-host:preload-ready', { href: String(location.href) });

  const api = {
    ping: () => ipcRenderer.invoke(RPC, 'ping', null),
    getPlugins: () => ipcRenderer.invoke(RPC, 'getPlugins', null),
    invoke: (pluginId, method, ...args) =>
      ipcRenderer.invoke(RPC, 'plugin.invoke', { pluginId, method, args }),
    log: (msg) => ipcRenderer.send(LOG_CHANNEL, String(msg)),
  };

  // Isolated world only, for the renderer plugins evaluated below: the page's own
  // scripts cannot reach it.
  const settingsPages = new Map(); // plugin id -> { render }
  globalThis.claudePlugins = {
    ...api,
    getSettings: (pluginId) => ipcRenderer.invoke(RPC, 'settings.get', { pluginId }),
    setSettings: (pluginId, patch) => ipcRenderer.invoke(RPC, 'settings.set', { pluginId, patch }),
    setPluginEnabled: (pluginId, enabled) =>
      ipcRenderer.invoke(RPC, 'plugin.setEnabled', { pluginId, enabled }),
    settingsPages,
    registerSettingsPage: (pluginId, page) => {
      if (typeof page?.render !== 'function') throw new TypeError('page.render must be a function');
      settingsPages.set(String(pluginId), page);
    },
  };

  for (const { pluginId, code } of scripts) {
    try {
      // Indirect eval: runs in the isolated world's global scope.
      (0, eval)(code);
      api.log('renderer plugin executed: ' + pluginId);
    } catch (e) {
      api.log('renderer plugin failed: ' + pluginId + ' ' + errorText(e));
    }
  }
}

try {
  main();
} catch (e) {
  reportError('', e);
}
