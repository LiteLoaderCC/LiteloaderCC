// Evaluated in the preload isolated world; no require available.
(function () {
  'use strict';

  const api = globalThis.claudePlugins;
  if (!api) return;

  api.log('demo renderer starting at ' + location.href);

  api.ping()
    .then((r) => api.log('demo renderer host ping ok ' + JSON.stringify(r)))
    .catch((e) => api.log('demo renderer ping failed ' + e.message));

  api.invoke('demo-plugin', 'hello', 'renderer')
    .then((r) => api.log('demo renderer hello result ' + JSON.stringify(r)))
    .catch((e) => api.log('demo renderer hello failed ' + e.message));

  function addBadge() {
    try {
      if (window.top !== window || !document.body) return;
      if (document.getElementById('claude-plugin-demo-badge')) return;

      const badge = document.createElement('div');
      badge.id = 'claude-plugin-demo-badge';
      badge.textContent = '★ Plugin Host Active';
      // CSSOM assignment is not blocked by a style-src CSP.
      badge.style.cssText =
        'position:fixed;right:12px;bottom:12px;z-index:2147483647;' +
        'padding:6px 10px;border-radius:999px;background:#d97757;color:#fff;' +
        'font:12px/1.2 sans-serif;opacity:.9';
      document.body.appendChild(badge);
      api.log('demo renderer badge added');
    } catch (e) {
      api.log('demo renderer badge failed ' + e.message);
    }
  }

  try {
    if (document.body) addBadge();
    else document.addEventListener('DOMContentLoaded', addBadge, { once: true });
  } catch (e) {
    api.log('demo renderer badge failed ' + e.message);
  }
})();
