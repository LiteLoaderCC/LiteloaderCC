// Shows "LiteLoaderCC is active" above the sign-in button of Claude's login page,
// and lets glass Claude marks snow behind the page.
// Runs in the preload's isolated world on every main-frame load, before the
// page has a body. The DOM belongs to the page, so this only ever adds two
// elements of its own and never moves or edits existing ones.
(() => {
  'use strict';

  const PLUGIN_ID = 'login-notice';
  const NOTICE_ID = 'liteloadercc-login-notice';
  const SNOW_ID = 'liteloadercc-login-snow';
  // Without a recognizable button, wait this long before using the page bottom.
  const FALLBACK_DELAY = 2000;
  const MAX_LENGTH = 80;
  const MIN_BUTTON_WIDTH = 180;
  const MIN_BUTTON_HEIGHT = 30;
  const MAX_ROW_EXTRA = 80; // height of a row of buttons beyond that of one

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

  // The page keeps the screens of its other steps around, hidden.
  const isShown = (node) => node.checkVisibility({ visibilityProperty: true });

  function isSignInButton(button) {
    const { width, height } = button.getBoundingClientRect();
    return width >= MIN_BUTTON_WIDTH && height >= MIN_BUTTON_HEIGHT && isShown(button);
  }

  /** The element to insert the notice before, or null. */
  function findAnchor() {
    const button = [...document.querySelectorAll('[data-testid="login-with-google"]')].find(isShown)
      || [...document.querySelectorAll('main button')].find(isSignInButton)
      || [...document.querySelectorAll('button')].find(isSignInButton);
    if (!button) return null;
    // Go above the button's own wrappers, and above the whole row or grid when
    // there are buttons side by side, instead of joining them.
    const limit = button.getBoundingClientRect().height + MAX_ROW_EXTRA;
    let anchor = button;
    for (let node = button.parentElement; node && node !== document.body; node = node.parentElement) {
      if (node.getBoundingClientRect().height > limit) break;
      const { display, flexDirection } = getComputedStyle(node);
      if (display === 'contents' || display.endsWith('grid')
        || (display.endsWith('flex') && flexDirection.startsWith('row'))) anchor = node;
    }
    return anchor;
  }

  // ---------------------------------------------------------- background

  // The fine grain of frosted glass.
  const GRAIN = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">'
    + '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/>'
    + '<feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  .3 .3 0 0 -.23"/></filter>'
    + '<rect width="160" height="160" filter="url(#n)"/></svg>')}")`;

  // The page paints plain colours on the body and on each of its screens.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    #${SNOW_ID} { position: fixed; z-index: -1; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    body:has(> #${SNOW_ID}), body:has(> #${SNOW_ID}) main { background: none !important; }
    /* Text right on the background stays readable when a mark passes behind it. */
    body:has(> #${SNOW_ID}) main { text-shadow: 0 0 3px var(--si-page), 0 0 8px var(--si-page), 0 0 14px var(--si-page); }
    body:has(> #${SNOW_ID}) :is(.si-card, .si-app-card, .si-desk-api-card, .si-desk-start) { text-shadow: none; }
    /* Its cards become frosted glass, unless the system asks for solid ones. */
    @media (prefers-reduced-transparency: no-preference) and (forced-colors: none) {
      body:has(> #${SNOW_ID}) :is(.si-card, .si-desk-api-card) {
        background: ${GRAIN} 0 0 / 80px, color-mix(in srgb, var(--si-surface, Canvas) 38%, transparent) !important;
        backdrop-filter: blur(4px) saturate(1.6);
        border-color: rgb(255 255 255 / .12);
        box-shadow: inset 0 1px 0 rgb(255 255 255 / .14), 0 16px 48px rgb(0 0 0 / .22);
      }
    }
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

  let snow = null;
  let snowFailed = false;

  function placeSnow() {
    if (snow?.canvas.isConnected || snowFailed) return;
    removeSnow();
    try {
      // From the liteloader-home plugin; without it the page keeps its colour.
      snow = globalThis.liteloaderSnow?.({ flakes: 44, size: 0.34, calm: 'centre' });
    } catch (e) {
      claudePlugins.log(`login background failed: ${e.message}`);
    }
    snowFailed = !snow;
    if (!snow) return;
    snow.canvas.id = SNOW_ID;
    document.body.append(snow.canvas);
  }

  function removeSnow() {
    snow?.destroy();
    snow = null;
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
    placeSnow();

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

  // The page swaps its form and shows other screens, so keep watching while on it.
  const observer = new MutationObserver(schedule);

  function update() {
    if (onLoginPage()) {
      observer.observe(document, {
        childList: true, subtree: true, attributeFilter: ['class', 'hidden', 'inert'],
      });
      schedule();
      return;
    }
    observer.disconnect();
    clearTimeout(fallbackTimer);
    fallbackTimer = 0;
    fallbackDue = false;
    notice?.remove();
    removeSnow();
    snowFailed = false;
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
