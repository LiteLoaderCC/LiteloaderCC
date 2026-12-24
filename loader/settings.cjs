'use strict';
// Per-user settings shared with the installer (installer/src-tauri/src/settings.rs).
const fs = require('fs');
const os = require('os');
const path = require('path');

function dataRoot(env = process.env) {
  const base = process.platform === 'darwin'
    ? path.join(os.homedir(), 'Library', 'Application Support')
    : env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(base, 'LiteLoaderCC');
}

/** Returns {} when nothing was saved. Throws when the file cannot be used. */
function readSettings(env = process.env) {
  const file = path.join(dataRoot(env), 'settings.json');
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) || {};
  } catch (e) {
    if (e.code === 'ENOENT') return {};
    throw new Error('cannot read ' + file + ': ' + e.message);
  }
}

module.exports = { dataRoot, readSettings };
