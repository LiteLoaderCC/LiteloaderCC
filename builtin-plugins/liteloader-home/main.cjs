'use strict';
// Data and actions for the LiteLoaderCC page in Claude's settings.
// The page's own scripts can call these RPCs too, so none of them takes an
// argument, and paths are returned without the user's name in them.

const os = require('os');
const path = require('path');
const { app, shell } = require('electron');

const REPOSITORY = 'https://github.com/LiteLoaderCC/LiteloaderCC';

/** Replace the home directory with "~". */
function displayPath(file) {
  const rel = path.relative(os.homedir(), file);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return file;
  return path.join('~', rel);
}

module.exports = function (ctx) {
  // Set by the loader once all plugins are loaded, so look it up on each call.
  const getHost = () => {
    const host = global.__CLAUDE_PLUGIN_HOST__;
    if (!host) throw new Error('plugin host is not available');
    return host;
  };

  const open = async (file) => {
    const error = await shell.openPath(file); // '' on success
    if (error) throw new Error(error);
  };

  ctx.rpc.handle('getInfo', () => {
    const host = getHost();
    return {
      version: host.version,
      claude: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
      pluginHome: displayPath(host.pluginHome),
      logFile: displayPath(host.logFile),
      plugins: [...host.plugins.values()].map(({ id, manifest, skipped, loaded, error }) => ({
        id,
        name: String(manifest.name || id),
        version: String(manifest.version || '0.0.0'),
        description: String(manifest.description || ''),
        enabled: !host.state.isDisabled(id),
        skipped, // disabled when Claude started
        loaded,
        error: error ? String(error).replaceAll(os.homedir(), '~') : '',
      })),
    };
  });
  ctx.rpc.handle('openPluginHome', () => open(getHost().pluginHome));
  ctx.rpc.handle('openLogFile', () => open(getHost().logFile));
  ctx.rpc.handle('openRepository', () => shell.openExternal(REPOSITORY));
};
