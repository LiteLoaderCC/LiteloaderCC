'use strict';
// Data and actions for the LiteLoaderCC page in Claude's settings.
// The page's own scripts can call these RPCs too, so none of them takes an
// argument, and paths are returned without the user's name in them.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, shell } = require('electron');

const REPOSITORY = 'https://github.com/LiteLoaderCC/LiteloaderCC';
const ICON_TYPES = {
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
};
const MAX_ICON_SIZE = 256 * 1024;

/** Read the image that `icon` in a plugin.json points to; null without one. */
function readIcon(dir, icon) {
  if (icon === undefined) return null;
  if (typeof icon !== 'string' || !icon) throw new Error('path must be a non-empty string');
  const type = ICON_TYPES[path.extname(icon).toLowerCase()];
  if (!type) throw new Error(`not one of ${Object.keys(ICON_TYPES).join(', ')}: ${icon}`);
  const file = path.resolve(dir, icon);
  const rel = path.relative(dir, file);
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    throw new Error(`path is outside the plugin directory: ${icon}`);
  }
  const { size } = fs.statSync(file);
  if (size > MAX_ICON_SIZE) throw new Error(`larger than ${MAX_ICON_SIZE / 1024} KB: ${icon}`);
  const data = fs.readFileSync(file);
  return {
    url: `data:${type};base64,${data.toString('base64')}`,
    monochrome: type === 'image/svg+xml' && data.includes('currentColor'), // drawn in the text color
  };
}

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

  const badIcons = new Set(); // ids, to log each problem once
  const iconOf = ({ id, dir, manifest }) => {
    try {
      return readIcon(dir, manifest.icon);
    } catch (e) {
      if (!badIcons.has(id)) ctx.log(`icon of ${id} ignored: ${e.message}`);
      badIcons.add(id);
      return null;
    }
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
      plugins: [...host.plugins.values()].map((record) => {
        const { id, manifest, skipped, loaded, error } = record;
        return {
          id,
          name: String(manifest.name || id),
          version: String(manifest.version || '0.0.0'),
          description: String(manifest.description || ''),
          icon: iconOf(record),
          enabled: !host.state.isDisabled(id),
          skipped, // disabled when Claude started
          loaded,
          error: error ? String(error).replaceAll(os.homedir(), '~') : '',
        };
      }),
    };
  });
  ctx.rpc.handle('openPluginHome', () => open(getHost().pluginHome));
  ctx.rpc.handle('openLogFile', () => open(getHost().logFile));
  ctx.rpc.handle('openRepository', () => shell.openExternal(REPOSITORY));
};
