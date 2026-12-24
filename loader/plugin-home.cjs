'use strict';
// Resolves the user plugin directory: environment, then settings, then default.
// The installer (installer/src-tauri/src/plugin_home.rs) uses the same rules.
const fs = require('fs');
const os = require('os');
const path = require('path');

/** Per-user data root shared with the installer. */
function dataRoot(env = process.env) {
  const base = process.platform === 'darwin'
    ? path.join(os.homedir(), 'Library', 'Application Support')
    : env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(base, 'LiteLoaderCC');
}

/** Never throws: unusable settings are logged and the default is used. */
function resolvePluginHome(env = process.env, log = () => {}) {
  if (env.CLAUDE_PLUGIN_HOME) return env.CLAUDE_PLUGIN_HOME;
  const root = dataRoot(env);
  const file = path.join(root, 'settings.json');
  try {
    const { pluginHome } = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) || {};
    if (typeof pluginHome === 'string' && path.isAbsolute(pluginHome)) return pluginHome;
    if (pluginHome != null) log('ignored pluginHome in ' + file + ': expected an absolute path');
  } catch (e) {
    if (e.code !== 'ENOENT') log('cannot read ' + file + ': ' + e.message);
  }
  return path.join(root, 'plugins');
}

module.exports = { dataRoot, resolvePluginHome };
