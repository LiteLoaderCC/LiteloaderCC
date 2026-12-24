// LiteLoaderCC main-process bootstrap.
// Deployed at resources/app/loader/plugin-loader.cjs and used as the Electron
// main entry. It boots the plugin host, then hands control to the original
// Claude Desktop launcher located in resources/app/.vite/build/launcher.js.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

// Resolve the host entry from Electron's resources directory rather than from
// __dirname alone: during development loader/ can be a junction to this repo,
// in which case __dirname points at the repository instead of resources/app.
const ENTRY_CANDIDATES = [
  path.join(process.resourcesPath, 'app', '.vite', 'build', 'launcher.js'),
  path.join(process.resourcesPath, 'app.asar', '.vite', 'build', 'launcher.js'),
  path.resolve(__dirname, '..', '.vite', 'build', 'launcher.js'),
];
const ORIGINAL_ENTRY = ENTRY_CANDIDATES.find((p) => fs.existsSync(p)) || ENTRY_CANDIDATES[0];
const LOG = process.env.LITELOADERCC_LOG || path.join(os.tmpdir(), 'liteloadercc-loader.log');
const t0 = Date.now();

function log(msg) {
  try { fs.appendFileSync(LOG, `[${new Date().toISOString()}] [pid ${process.pid}] ${msg}\n`); } catch {}
}

log('=== plugin-loader entered ===');
log('execPath=' + process.execPath);
log('argv=' + JSON.stringify(process.argv));
log('versions=' + JSON.stringify({ electron: process.versions.electron, node: process.versions.node, chrome: process.versions.chrome }));
log('resourcesPath=' + process.resourcesPath);

try {
  const electron = require('electron');
  const { app } = electron;
  log('electron module loaded: app=' + app.getName() + ' version=' + app.getVersion() + ' userData=' + app.getPath('userData'));
  try {
    require('./launch-options.cjs').applyLaunchOptions(electron, log);
  } catch (e) {
    // Opening the original data in "separate" mode would be worse than not starting.
    log('launch options failed: ' + (e && e.stack || e));
    app.exit(1);
  }
  try {
    require('./proxy.cjs').applyProxy(electron, log);
  } catch (e) {
    // Never fall back to a direct connection when a proxy may have been requested.
    log('proxy failed: ' + (e && e.stack || e));
    electron.dialog.showErrorBox(...require('./proxy.cjs').errorText(app));
    app.exit(1);
  }
  app.on('ready', () => {
    log('main-ready fired; uptimeMs=' + (Date.now() - t0));
  });
} catch (e) {
  log('electron require failed: ' + e.message);
}

// Boot the plugin host (built-in + user plugin discovery, main-process plugin
// API, IPC registration, and renderer preload registration for sessions).
let pluginHost = null;
try {
  pluginHost = require('./plugin-host/main.cjs').init({
    // The installed app directory under WindowsApps is read-only for normal use,
    // so user plugins (and the host log) live outside it.
    pluginHome: require('./plugin-home.cjs').resolvePluginHome(process.env, log),
  });
  global.__CLAUDE_PLUGIN_HOST__ = pluginHost;
  log('plugin host initialized: version=' + (pluginHost && pluginHost.version) + ' pluginHome=' + (pluginHost && pluginHost.pluginHome));
} catch (e) {
  log('plugin host init threw: ' + (e && e.stack || e));
}

log('handing off to original entry ' + ORIGINAL_ENTRY);
require(ORIGINAL_ENTRY);
