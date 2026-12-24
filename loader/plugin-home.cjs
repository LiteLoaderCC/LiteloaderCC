'use strict';
// Resolves the user plugin directory: environment, then settings, then default.
// The installer (installer/src-tauri/src/plugin_home.rs) uses the same rules.
const path = require('path');
const { dataRoot, readSettings } = require('./settings.cjs');

/** Never throws: unusable settings are logged and the default is used. */
function resolvePluginHome(env = process.env, log = () => {}) {
  if (env.CLAUDE_PLUGIN_HOME) return env.CLAUDE_PLUGIN_HOME;
  try {
    const { pluginHome } = readSettings(env);
    if (typeof pluginHome === 'string' && path.isAbsolute(pluginHome)) return pluginHome;
    if (pluginHome != null) log('ignored pluginHome: expected an absolute path');
  } catch (e) {
    log(e.message);
  }
  return path.join(dataRoot(env), 'plugins');
}

module.exports = { resolvePluginHome };
