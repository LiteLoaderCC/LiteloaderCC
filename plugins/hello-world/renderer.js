// Evaluated in the preload isolated world; no require available.
// Runs once per main-frame load (claude-ui main window and claude.ai pages).
(function () {
  'use strict';

  const api = globalThis.claudePlugins;
  if (!api) return;

  function addBadge() {
    try {
      if (!document.body) return;
      if (document.getElementById('claude-plugin-hello-badge')) return;

      const badge = document.createElement('div');
      badge.id = 'claude-plugin-hello-badge';
      badge.textContent = 'Hello World plugin loaded';
      // CSSOM assignment is not blocked by a style-src CSP.
      badge.style.cssText =
        'position:fixed;left:12px;bottom:12px;z-index:2147483646;' +
        'padding:4px 8px;border-radius:6px;background:#2563eb;color:#fff;' +
        'font:11px/1.3 sans-serif';
      document.body.appendChild(badge);
      api.log('hello-world badge added');
    } catch (e) {
      api.log('hello-world badge failed ' + e.message);
    }
  }

  try {
    api.log('hello-world renderer starting at ' + location.href);

    api.invoke('hello-world', 'greet', 'plugin host')
      .then((r) => api.log('hello-world greet result ' + JSON.stringify(r)))
      .catch((e) => api.log('hello-world greet failed ' + e.message));

    api.getPlugins()
      .then((list) => api.log('hello-world sees plugins: ' + list.map((p) => p.id).join(',')))
      .catch((e) => api.log('hello-world getPlugins failed ' + e.message));

    if (document.body) addBadge();
    else document.addEventListener('DOMContentLoaded', addBadge, { once: true });
  } catch (e) {
    api.log('hello-world renderer failed ' + e.message);
  }
})();
