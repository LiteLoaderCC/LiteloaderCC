'use strict';

const { app, webContents } = require('electron');

const MAX_URL = 120;
const OPEN_CHECK_MS = 300;

function shortUrl(u) {
  return u ? String(u).slice(0, MAX_URL) : '(empty)';
}

function errMessage(e) {
  return e && e.message ? e.message : String(e);
}

/** True for DevTools front-ends, which must not get DevTools of their own. */
function isDevTools(wc) {
  return wc.getType() === 'remote' || String(wc.getURL() || '').startsWith('devtools://');
}

/** Return the setting and name of the shortcut, or null when the input is not ours. */
function matchShortcut(input) {
  if (input.type !== 'keyDown' || input.isAutoRepeat) return null;
  if (input.key === 'F12' || input.code === 'F12') return { key: 'f12', name: 'F12' };
  if ((input.control || input.meta) && input.shift && String(input.key).toLowerCase() === 'i') {
    return { key: 'ctrlShiftI', name: input.meta ? 'Cmd+Shift+I' : 'Ctrl+Shift+I' };
  }
  return null;
}

module.exports = function (ctx) {
  const attached = new WeakSet();

  function toggle(wc, reason) {
    try {
      if (!wc || wc.isDestroyed()) {
        ctx.log('toggle ignored via ' + reason + ': webContents is missing or destroyed');
        return;
      }
      if (wc.isDevToolsOpened()) {
        wc.closeDevTools();
        ctx.log('closed devtools for wc=' + wc.id + ' via ' + reason);
        return;
      }
      try {
        wc.openDevTools({ mode: 'detach', activate: true });
      } catch (e) {
        ctx.log('openDevTools failed: ' + errMessage(e));
        return;
      }
      // Opening is asynchronous, so report the actual state a little later.
      setTimeout(() => {
        try {
          if (wc.isDestroyed()) {
            ctx.log('webContents destroyed before devtools state could be checked');
            return;
          }
          ctx.log('opened detached devtools for wc=' + wc.id + ' via ' + reason +
            ' isOpened=' + wc.isDevToolsOpened() + ' url=' + shortUrl(wc.getURL()));
        } catch (e) {
          ctx.log('devtools state check failed: ' + errMessage(e));
        }
      }, OPEN_CHECK_MS);
    } catch (e) {
      ctx.log('toggle failed: ' + errMessage(e));
    }
  }

  function attach(wc) {
    try {
      if (!wc || wc.isDestroyed() || attached.has(wc) || isDevTools(wc)) return;
      wc.on('before-input-event', (event, input) => {
        const shortcut = matchShortcut(input);
        // Shortcuts are on unless turned off on the settings page (renderer.js).
        if (!shortcut || ctx.getSettings()[shortcut.key] === false) return;
        event.preventDefault();
        toggle(wc, shortcut.name);
      });
      attached.add(wc);
      ctx.log('watching wc=' + wc.id + ' type=' + wc.getType() + ' url=' + shortUrl(wc.getURL()));
    } catch (e) {
      ctx.log('attach failed: ' + errMessage(e));
    }
  }

  app.on('web-contents-created', (_event, contents) => attach(contents));

  ctx.onReady(() => {
    try {
      webContents.getAllWebContents().forEach((wc) => attach(wc));
    } catch (e) {
      ctx.log('enumerate existing webContents failed: ' + errMessage(e));
    }
    ctx.log('devtools-plugin ready: watching for its shortcuts');
  });

  ctx.rpc.handle('toggle-focused', () => {
    const usable = (w) => w && !w.isDestroyed() && !isDevTools(w);
    const focused = webContents.getFocusedWebContents();
    const wc = usable(focused) ? focused : webContents.getAllWebContents().find(usable);
    if (!wc) return { ok: false, reason: 'no focused webContents' };
    toggle(wc, 'rpc');
    // May still be false right after opening; the delayed log has the final state.
    return { ok: true, id: wc.id, opened: wc.isDevToolsOpened() };
  });
};
