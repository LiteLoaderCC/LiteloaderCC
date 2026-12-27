'use strict';
// Data and actions for the LiteLoaderCC page in Claude's settings.
// Every renderer plugin can call these RPCs. They only take a plugin's id or one of
// Claude Code's privacy switches, and return paths without the user's name in them.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, BrowserWindow, nativeTheme, session, shell } = require('electron');
const claudeCode = require('./claude-code.cjs');
const { createUpdater, installedVersion } = require('./updates.cjs');

const REPOSITORY = 'https://github.com/LiteLoaderCC/LiteloaderCC';
// The panel's own page. At this address the plugin host and the plugins treat it
// like one of Claude's pages. Only the panel's session answers it like this.
const PANEL_URL = 'app://localhost/liteloadercc';
const PANEL_FILE = path.join(__dirname, 'panel.html');
const PANEL_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:";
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

const withoutHome = (error) => String(error).replaceAll(os.homedir(), '~');

module.exports = function (ctx) {
  // Once, and before Claude starts Claude Code. After that the file decides, so
  // what the user removes there stays removed.
  if (!ctx.getSettings().claudeCodeDefaults) {
    try {
      const added = claudeCode.applyDefaults();
      ctx.setSettings({ claudeCodeDefaults: true });
      ctx.log(`added to Claude Code's settings.json: ${added.join(', ') || 'nothing'}`);
    } catch (e) {
      ctx.log(`Claude Code's settings.json is unchanged: ${withoutHome(e.message)}`);
    }
  }

  const getClaudeCode = () => {
    const file = displayPath(claudeCode.settingsFile());
    try {
      return { file, switches: claudeCode.getSwitches() };
    } catch (e) {
      return { file, error: withoutHome(e.message) };
    }
  };

  // Set by the loader once all plugins are loaded, so look it up on each call.
  const getHost = () => {
    const host = global.__CLAUDE_PLUGIN_HOST__;
    if (!host) throw new Error('plugin host is not available');
    return host;
  };

  // In memory, apart from Claude's session, so its cookies stay out of this.
  const updater = createUpdater({
    log: ctx.log,
    fetch: (url, options) => session.fromPartition(`${ctx.id}-updates`).fetch(url, options),
  });

  // The login page's settings were those of a plugin of its own before 1.7.0.
  ctx.onReady(() => {
    const { state } = getHost();
    const old = state.getSettings('login-notice');
    const disabled = state.isDisabled('login-notice');
    if (ctx.getSettings().loginMigrated || (!disabled && !old.text)) return;
    ctx.setSettings({
      loginMigrated: true,
      ...(old.text ? { loginText: String(old.text) } : {}),
      ...(disabled ? { loginNotice: false, loginBackground: false } : {}),
    });
    ctx.log('took over the settings of login-notice');
  });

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

  let panel = null;

  /** Show the panel in a window of its own, for use before signing in. */
  async function openPanel() {
    if (panel) {
      if (panel.isMinimized()) panel.restore();
      panel.show();
      panel.focus();
      return;
    }
    // In memory, apart from Claude's session: no cookies and no network.
    const ses = session.fromPartition(ctx.id);
    if (!ses.protocol.isProtocolHandled('app')) {
      ses.protocol.handle('app', async ({ url }) => (url === PANEL_URL
        ? new Response(await fs.promises.readFile(PANEL_FILE), {
          headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': PANEL_POLICY },
        })
        : new Response(null, { status: 404 })));
    }
    const win = new BrowserWindow({
      width: 980, height: 720, minWidth: 680, minHeight: 420, title: 'LiteLoaderCC', show: false,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#1f1f1f' : '#ffffff',
      webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    panel = win;
    win.on('closed', () => { panel = null; });
    win.setMenuBarVisibility(false);
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.once('ready-to-show', () => win.show());
    try {
      await win.loadURL(PANEL_URL);
    } catch (e) {
      if (win.isDestroyed()) return; // closed while it was loading
      win.destroy();
      throw e;
    }
  }

  ctx.rpc.handle('openPanel', openPanel);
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
      claudeCode: getClaudeCode(),
      plugins: [...host.plugins.values()].map((record) => {
        const { id, manifest, skipped, loaded, error } = record;
        return {
          id,
          name: String(manifest.name || id),
          version: String(manifest.version || '0.0.0'),
          installed: installedVersion(record), // another one after an update, until the next start
          description: String(manifest.description || ''),
          icon: iconOf(record),
          enabled: !host.state.isDisabled(id),
          skipped, // disabled when Claude started
          loaded,
          error: error ? withoutHome(error) : '',
        };
      }),
    };
  });
  ctx.rpc.handle('checkUpdates', async (force) => {
    const host = getHost();
    const [plugins, { loader, failed }] = await Promise.all([
      updater.check([...host.plugins.values()], force === true),
      updater.checkLoader(host.version, force === true),
    ]);
    return { updates: plugins.updates, loader, failed: plugins.failed + failed };
  });
  ctx.rpc.handle('updatePlugin', (id) => {
    const record = getHost().plugins.get(id);
    if (!record) throw new Error('plugin not found');
    return updater.update(record);
  });
  ctx.rpc.handle('setClaudeCode', (name, on) => claudeCode.setSwitch(name, on === true));
  ctx.rpc.handle('openPluginHome', () => open(getHost().pluginHome));
  ctx.rpc.handle('openLogFile', () => open(getHost().logFile));
  ctx.rpc.handle('openRepository', () => shell.openExternal(REPOSITORY));
  ctx.rpc.handle('openDownload', () => shell.openExternal(`${REPOSITORY}/releases/latest`));
};
