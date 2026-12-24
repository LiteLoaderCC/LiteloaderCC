// Shows "LiteLoaderCC is active" above the sign-in button of Claude's login page.
// Runs in the preload's isolated world on every main-frame load, before the
// page has a body. The DOM belongs to the page's React tree, so this only ever
// adds one element of its own and never moves or edits existing ones.
(() => {
  'use strict';

  const PLUGIN_ID = 'login-notice';
  const NOTICE_ID = 'liteloadercc-login-notice';
  // Without a recognizable button, wait this long before using the page bottom.
  const FALLBACK_DELAY = 2000;
  const MAX_LENGTH = 80;
  const MIN_BUTTON_WIDTH = 180;
  const MIN_BUTTON_HEIGHT = 30;

  // The bundled page (third-party mode) or the claude.ai one, not any website.
  if (location.origin !== 'https://claude.ai'
    && !(location.protocol === 'app:' && location.hostname === 'localhost')) return;

  const onLoginPage = () => /^\/login\/?$/.test(location.pathname);

  function defaultMessage() {
    const lang = (document.documentElement.lang || '').toLowerCase();
    // Claude's own UI has no Chinese, so a Chinese system still gets Chinese.
    const locale = lang.startsWith('zh') ? lang : navigator.language.toLowerCase();
    if (/^zh-(tw|hk|mo|hant)/.test(locale)) return 'LiteLoaderCC 注入成功，外掛已啟用';
    if (locale.startsWith('zh')) return 'LiteLoaderCC 注入成功，插件已启用';
    return 'LiteLoaderCC is active, plugins enabled';
  }

  const messageOf = (settings) => settings.text?.trim() || defaultMessage();

  function createNotice(message) {
    const notice = document.createElement('div');
    const dot = document.createElement('span');
    dot.style.cssText = 'flex:none;width:8px;height:8px;border-radius:50%;background:#2e9e5b';
    const text = document.createElement('span');
    text.textContent = message;
    notice.append(dot, text);
    return notice;
  }

  // ------------------------------------------------------- settings page

  const TEXT = {
    en: ['Notice text', 'Leave empty for the default text', 'Preview'],
    'zh-CN': ['提示文字', '留空则使用默认文字', '预览'],
    'zh-TW': ['提示文字', '留空則使用預設文字', '預覽'],
  };

  claudePlugins.registerSettingsPage(PLUGIN_ID, {
    async render(container, ui) {
      const [title, description, preview] = TEXT[ui.lang];
      const settings = await claudePlugins.getSettings(PLUGIN_ID);
      const sample = document.createElement('div');
      const draw = (current) => {
        const notice = createNotice(messageOf(current));
        notice.style.cssText = BASE_STYLE + 'padding:20px 0;';
        sample.replaceChildren(notice);
      };
      draw(settings);
      const field = ui.text({
        value: settings.text, placeholder: defaultMessage(), maxLength: MAX_LENGTH,
      }, async (text) => {
        draw(await claudePlugins.setSettings(PLUGIN_ID, { text: text.trim() || undefined }));
      });
      container.append(ui.group('', ui.row({ title, description }, field)), ui.group(preview, sample));
    },
  });

  // --------------------------------------------------------- login page

  const BASE_STYLE = 'display:flex;align-items:center;justify-content:center;gap:8px;'
    + 'font-size:13px;line-height:20px;color:inherit;pointer-events:none;';
  const FIXED_STYLE = 'position:fixed;left:0;right:0;bottom:16px;z-index:10;';

  function isSignInButton(button) {
    const { width, height } = button.getBoundingClientRect();
    return width >= MIN_BUTTON_WIDTH && height >= MIN_BUTTON_HEIGHT;
  }

  /** The element to insert the notice before, or null. */
  function findAnchor() {
    let anchor = document.querySelector('[data-testid="login-with-google"]')
      || [...document.querySelectorAll('main button')].find(isSignInButton)
      || [...document.querySelectorAll('button')].find(isSignInButton);
    if (!anchor) return null;
    // Buttons side by side: go above the whole row instead of joining it.
    for (;;) {
      const parent = anchor.parentElement;
      if (!parent || parent === document.body) return anchor;
      const { display, flexDirection } = getComputedStyle(parent);
      const isRow = display.endsWith('grid')
        || (display.endsWith('flex') && flexDirection.startsWith('row'));
      if (!isRow) return anchor;
      anchor = parent;
    }
  }

  let notice = null;
  let settings = null; // until they were read
  let logged = false;
  let fallbackDue = false;
  let fallbackTimer = 0;
  let frame = 0;

  function place() {
    frame = 0;
    // Leave the markup alone until the page has loaded and React has taken over.
    if (!settings || !onLoginPage() || document.readyState !== 'complete') return;

    const anchor = findAnchor();
    if (!anchor && !fallbackDue) {
      fallbackTimer ||= setTimeout(() => {
        fallbackDue = true;
        schedule();
      }, FALLBACK_DELAY);
      return;
    }

    if (!notice) {
      notice = createNotice(messageOf(settings));
      notice.id = NOTICE_ID;
    }
    if (anchor) {
      // Already in place: return, or our own insertion would retrigger this.
      if (notice.isConnected && notice.nextElementSibling === anchor) return;
      notice.style.cssText = BASE_STYLE + 'margin-bottom:12px;';
      anchor.before(notice);
    } else {
      if (notice.isConnected) return;
      notice.style.cssText = BASE_STYLE + FIXED_STYLE;
      document.body.append(notice);
    }
    if (!logged) {
      logged = true;
      claudePlugins.log(`login-notice shown (${anchor ? 'above button' : 'page bottom'})`);
    }
  }

  function schedule() {
    frame ||= requestAnimationFrame(place);
  }

  // React re-renders and swaps the form, so keep watching while on the page.
  const observer = new MutationObserver(schedule);

  function update() {
    if (onLoginPage()) {
      observer.observe(document, { childList: true, subtree: true });
      schedule();
      return;
    }
    observer.disconnect();
    clearTimeout(fallbackTimer);
    fallbackTimer = 0;
    fallbackDue = false;
    notice?.remove();
  }

  claudePlugins.getSettings(PLUGIN_ID).catch((e) => {
    claudePlugins.log(`login-notice uses the default text: ${e.message}`);
    return {};
  }).then((stored) => {
    settings = stored;
    schedule();
  });
  window.addEventListener('load', schedule);
  // Route changes inside the single-page app do not reload this script.
  navigation.addEventListener('currententrychange', update);
  update();
})();
