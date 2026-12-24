'use strict';
// Applies the launch options the macOS installer stores in the modified bundle.
// Must run before the original launcher, which reads the userData path early.
const fs = require('fs');
const path = require('path');
const { dataRoot } = require('./plugin-home.cjs');

const MARKER = 'liteloadercc.json';

function applyLaunchOptions({ app, autoUpdater }, log) {
  const file = path.join(process.resourcesPath, MARKER);
  if (!fs.existsSync(file)) return;
  const options = JSON.parse(fs.readFileSync(file, 'utf8'));
  log('launch options=' + JSON.stringify(options));

  if (options.data === 'separate') {
    const userData = path.join(dataRoot(), 'Claude');
    fs.mkdirSync(userData, { recursive: true });
    app.setPath('userData', userData);
    log('userData=' + userData);
  }
  // A modified bundle cannot pass the updater's signature check, so report
  // "no update" instead of downloading one that is bound to fail.
  autoUpdater.checkForUpdates = () => {
    setImmediate(() => autoUpdater.emit('update-not-available'));
  };
}

module.exports = { applyLaunchOptions };
