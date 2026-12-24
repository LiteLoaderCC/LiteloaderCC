// Adds a LiteLoaderCC page to Claude's settings dialog, with the settings pages
// of other plugins below it, and an entry for it to the account menu.
// Runs in the preload's isolated world on every main-frame load. The DOM belongs
// to the page's React tree, so this only adds elements of its own and one
// attribute on the dialog; Claude's own page is hidden by a stylesheet, not
// changed. The entries use Claude's class names and the page uses its CSS
// variables, so both follow its theme and fonts.
(() => {
  'use strict';

  const PLUGIN_ID = 'liteloader-home';
  const OPEN_ATTR = 'data-liteloadercc-open';
  const TITLE = 'LiteLoaderCC';
  // The dialog must appear this soon after a click on the account menu entry.
  const DIALOG_TIMEOUT = 5000;
  // While the dialog is opening, Claude is still choosing its own section.
  const SETTLE_TIME = 1000;
  const SAVE_DELAY = 400; // after the last keystroke in a text field
  const SWITCH_TIME = 160; // of the switch's transition

  // The bundled page (third-party mode) or the claude.ai one, not any website.
  if (location.origin !== 'https://claude.ai'
    && !(location.protocol === 'app:' && location.hostname === 'localhost')) return;

  const SELECTOR = {
    dialog: '[role="dialog"][data-perf-overlay="settings_modal"]',
    nav: 'nav[data-perf-region="settings_nav"]',
    navRow: '[data-testid="settings-nav-row"]',
    tabs: '[role="tablist"]',
    panel: '[data-perf-region="settings_panel"]',
    search: '[data-settings-search]',
    menu: '[role="menu"][data-account-menu]',
    menuSettings: '[data-testid="user-menu-settings"]',
  };

  // ------------------------------------------------------------- language

  const TEXT = {
    en: {
      about: 'Plugin loader for Claude Desktop',
      runtime: 'Runtime',
      plugins: 'Plugins',
      pluginsHint: 'Changes take effect after restarting Claude',
      disabledCount: (n) => `${n} off`,
      disabled: 'Off',
      restart: 'Restart to apply',
      settings: 'Settings',
      back: 'Back to LiteLoaderCC',
      enable: (name) => `Enable ${name}`,
      settingsOf: (name) => `${name} settings`,
      expand: 'Plugin settings',
      loadedCount: (n) => `${n} loaded`,
      failedCount: (n) => `${n} failed`,
      failed: 'Failed to load',
      files: 'Files',
      pluginHome: 'Plugin folder',
      logFile: 'Log file',
      loading: 'Loading…',
      error: 'Something went wrong',
    },
    'zh-CN': {
      about: 'Claude 桌面端插件加载器',
      runtime: '运行环境',
      plugins: '插件',
      pluginsHint: '开关、添加或更新插件后，重启 Claude 生效',
      disabledCount: (n) => `${n} 个已停用`,
      disabled: '已停用',
      restart: '重启后生效',
      settings: '设置',
      back: '返回 LiteLoaderCC',
      enable: (name) => `启用 ${name}`,
      settingsOf: (name) => `${name} 设置`,
      expand: '插件设置',
      loadedCount: (n) => `${n} 个已加载`,
      failedCount: (n) => `${n} 个失败`,
      failed: '加载失败',
      files: '文件',
      pluginHome: '插件目录',
      logFile: '日志文件',
      loading: '加载中…',
      error: '出错了',
    },
    'zh-TW': {
      about: 'Claude 桌面版外掛載入器',
      runtime: '執行環境',
      plugins: '外掛',
      pluginsHint: '開關、新增或更新外掛後，重新啟動 Claude 生效',
      disabledCount: (n) => `${n} 個已停用`,
      disabled: '已停用',
      restart: '重新啟動後生效',
      settings: '設定',
      back: '返回 LiteLoaderCC',
      enable: (name) => `啟用 ${name}`,
      settingsOf: (name) => `${name} 設定`,
      expand: '外掛設定',
      loadedCount: (n) => `${n} 個已載入`,
      failedCount: (n) => `${n} 個失敗`,
      failed: '載入失敗',
      files: '檔案',
      pluginHome: '外掛目錄',
      logFile: '記錄檔',
      loading: '載入中…',
      error: '發生錯誤',
    },
  };

  function language() {
    const lang = (document.documentElement.lang || '').toLowerCase();
    // Claude's own UI has no Chinese, so a Chinese system still gets Chinese.
    const locale = lang.startsWith('zh') ? lang : navigator.language.toLowerCase();
    if (/^zh-(tw|hk|mo|hant)/.test(locale)) return 'zh-TW';
    return locale.startsWith('zh') ? 'zh-CN' : 'en';
  }

  const texts = () => TEXT[language()];

  // ------------------------------------------------------------- elements

  /** Create an element; null and '' children are skipped. */
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    node.append(...children.filter(Boolean));
    return node;
  }

  // Outline icons on a 20px grid, like Claude's own.
  const ICONS = {
    plug: 'M7 2v4.5m6-4.5v4.5m-9 0h12v3a6 6 0 0 1-12 0zm6 9V18',
    claude: 'M10 2.5v15M3.5 6.25l13 7.5M3.5 13.75l13-7.5',
    electron: 'M2.5 10a7.5 3 0 1 0 15 0a7.5 3 0 1 0-15 0M6.25 3.5a7.5 3 60 1 0 7.5 13a7.5 3 60 1 0-7.5-13'
      + 'M13.75 3.5a7.5 3 120 1 0-7.5 13a7.5 3 120 1 0 7.5-13M10 10h.01',
    chromium: 'M2.5 10a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0-15 0h15M10 2.5c2.2 2 3.3 4.6 3.3 7.5s-1.1 5.5-3.3 7.5'
      + 'c-2.2-2-3.3-4.6-3.3-7.5s1.1-5.5 3.3-7.5',
    node: 'M10 2.5l6.5 3.75v7.5L10 17.5l-6.5-3.75v-7.5z',
    terminal: 'M4.5 3.5h11a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM6 7.8l2.5 2.2L6 12.2m4.5.8H14',
    home: 'M3 9l7-6 7 6v7a1 1 0 0 1-1 1h-3.5v-5h-5v5H4a1 1 0 0 1-1-1z',
    login: 'M11.5 3H15a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-3.5M8 6.5l3.5 3.5L8 13.5m3.5-3.5H3',
    puzzle: 'M8 4.5a2 2 0 1 1 4 0V6h3a1 1 0 0 1 1 1v2.5h-1a2 2 0 1 0 0 4h1V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4z',
    folder: 'M2.5 5.5A1.5 1.5 0 0 1 4 4h3.6l2 2H16a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5z',
    file: 'M5.5 2.5h6l4 4V16a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 16V4a1.5 1.5 0 0 1 1.5-1.5zm6 0v4h4M7 10.5h5.5M7 13.5h4',
    open: 'M6.5 13.5l7-7M7.5 6.5h6v6',
    restart: 'M16.5 10a6.5 6.5 0 1 1-2-4.7l2 1.9m0-3.7v3.7h-3.7',
    gear: 'M2.5 6h7m4 0h4M2.5 14h4m4 0h7M9.5 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6.5 14a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
    chevron: 'M7.5 5l5 5-5 5',
    back: 'M12.5 5l-5 5 5 5',
    alert: 'M2.5 10a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0-15 0M10 6.3v4.2m0 2.8h.01',
  };
  // The GitHub mark, a filled shape on a 16px grid.
  const GITHUB = 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49'
    + '-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 '
    + '1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 '
    + '0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56'
    + '.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38'
    + 'A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z';
  // Icons of the plugins shipped with LiteLoaderCC; others get the puzzle piece.
  const PLUGIN_ICONS = new Map([
    ['devtools-plugin', 'terminal'],
    ['liteloader-home', 'home'],
    ['login-notice', 'login'],
  ]);

  function svg(d, grid, attrs) {
    const ns = 'http://www.w3.org/2000/svg';
    const node = document.createElementNS(ns, 'svg');
    const shape = document.createElementNS(ns, 'path');
    shape.setAttribute('d', d);
    for (const [name, value] of Object.entries({
      viewBox: `0 0 ${grid} ${grid}`, 'aria-hidden': 'true', class: 'shrink-0', ...attrs,
    })) node.setAttribute(name, value);
    node.append(shape);
    return node;
  }

  const icon = (name, size = 20) => svg(ICONS[name], 20, {
    width: size, height: size, fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.25', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  });
  const githubIcon = () => svg(GITHUB, 16, { width: 16, height: 16, fill: 'currentColor' });

  const box = (name, ...children) => el('div', { class: `llcc-${name}` }, ...children);
  const span = (name, ...children) => el('span', { class: `llcc-${name}` }, ...children);

  function button(name, onClick, ...children) {
    const node = el('button', { type: 'button', class: `llcc-${name}` }, ...children);
    node.addEventListener('click', onClick);
    return node;
  }

  // ----------------------------------------------------------------- page

  // The id of the plugin whose page is shown (ours is the home page), or null.
  let view = null;
  let info = null;
  let cleanup = null; // of the plugin page that is shown

  const errorText = (e) => String((e && e.message) || e);
  const invoke = (method) => claudePlugins.invoke(PLUGIN_ID, method);

  const alertSlot = box('slot');
  const content = box('content');
  const page = box('page', alertSlot, content);
  const panel = el('div', { 'data-liteloadercc': 'panel', role: 'region', 'aria-label': TITLE }, page);

  function showError(e) {
    alertSlot.replaceChildren(box('card llcc-alert', icon('alert'),
      box('body', box('name', texts().error), box('error', errorText(e)))));
    alertSlot.scrollIntoView({ block: 'nearest' });
  }

  /** Run an action of the page and show its error, if any, at the top. */
  async function attempt(action) {
    try {
      await action();
      alertSlot.replaceChildren();
      return true;
    } catch (e) {
      showError(e);
      return false;
    }
  }

  async function refresh() {
    try {
      const next = await invoke('getInfo');
      if (JSON.stringify(next) === JSON.stringify(info)) return;
      info = next;
    } catch (e) {
      showError(e);
      return;
    }
    if (view === PLUGIN_ID) renderHome();
    schedule(); // the navigation shows plugin names
  }

  const pluginName = (id) => info?.plugins.find((p) => p.id === id)?.name || id;
  const pluginIcon = (id, size) => icon(PLUGIN_ICONS.get(id) || 'puzzle', size);
  const hasSettings = (id) => claudePlugins.settingsPages.has(id);

  // ------------------------------------------------------------- controls

  /** An on/off switch. It flips back when onChange fails. */
  function toggle(value, onChange) {
    const node = button('switch', async () => {
      if (node.hasAttribute('aria-busy')) return;
      const next = node.getAttribute('aria-checked') !== 'true';
      node.setAttribute('aria-checked', String(next));
      node.setAttribute('aria-busy', 'true');
      const ok = await attempt(() => onChange(next));
      if (!ok) node.setAttribute('aria-checked', String(!next));
      node.removeAttribute('aria-busy');
    });
    node.setAttribute('role', 'switch');
    node.setAttribute('aria-checked', String(Boolean(value)));
    return node;
  }

  /** A drop-down; options are [value, label] pairs of strings. */
  function select(options, value, onChange) {
    const node = el('select', { class: 'llcc-field' },
      ...options.map(([key, label]) => el('option', { value: key }, label)));
    node.value = value;
    node.addEventListener('change', () => attempt(() => onChange(node.value)));
    return node;
  }

  /** A text field that reports its value shortly after the last keystroke. */
  function text({ value = '', placeholder = '', maxLength = 200 }, onChange) {
    const node = el('input', { type: 'text', class: 'llcc-field', placeholder, maxlength: maxLength });
    node.value = value;
    let timer = 0;
    let saved = value;
    const save = () => {
      clearTimeout(timer);
      if (node.value === saved) return;
      saved = node.value;
      attempt(() => onChange(node.value));
    };
    node.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(save, SAVE_DELAY);
    });
    node.addEventListener('change', save);
    return node;
  }

  /** One setting: a title, an optional description and its control. */
  function row({ title, description }, control) {
    if (control && !control.hasAttribute('aria-label') && !control.matches('.llcc-button')) {
      control.setAttribute('aria-label', title);
    }
    return box('row',
      box('body', box('name', title), description && box('muted', description)), control);
  }

  const group = (title, ...rows) => el('section', {},
    title && box('section-head', el('h3', {}, title)), box('card llcc-group', ...rows));

  /** Passed to the settings pages of plugins, see the plugin host's README. */
  const pageTools = () => ({
    lang: language(),
    group,
    row,
    toggle,
    select,
    text,
    button: (label, onClick) => button('button', () => attempt(onClick), label),
  });

  // ------------------------------------------------------------ home page

  const status = (kind, label) => span(`status llcc-${kind}`, label);

  const section = (title, body) => el('section', {},
    box('section-head', el('h3', {}, title)), body);

  const stat = (name, label, value) => box('card llcc-stat',
    box('stat-label', icon(name, 16), label), box('stat-value', value));

  async function setEnabled(id, enabled) {
    // Let the switch finish moving before the list is drawn again.
    await Promise.all([
      claudePlugins.setPluginEnabled(id, enabled),
      new Promise((resolve) => { setTimeout(resolve, SWITCH_TIME); }),
    ]);
    await refresh();
  }

  function pluginStatus(t, p) {
    if (p.enabled === p.skipped) return status('wait', t.restart);
    if (p.skipped) return status('off', t.disabled);
    return p.loaded ? null : status('bad', t.failed);
  }

  function pluginRow(t, p) {
    let gear = null;
    if (hasSettings(p.id)) {
      gear = button('icon-button', () => show(p.id), icon('gear', 18));
      gear.dataset.key = `settings ${p.id}`;
      gear.title = t.settings;
      gear.setAttribute('aria-label', t.settingsOf(p.name));
    }
    let power = null;
    if (p.id !== PLUGIN_ID) { // disabling this page would leave no way back
      power = toggle(p.enabled, (enabled) => setEnabled(p.id, enabled));
      power.dataset.key = `enable ${p.id}`;
      power.setAttribute('aria-label', t.enable(p.name));
    }
    return box(p.enabled ? 'card llcc-plugin' : 'card llcc-plugin llcc-disabled',
      box('tile', pluginIcon(p.id)),
      box('body',
        box('plugin-head', box('name', p.name), span('version', `v${p.version}`), pluginStatus(t, p)),
        p.description && box('muted', p.description),
        p.error && box('error', p.error)),
      box('actions', gear, power));
  }

  function pluginList(t) {
    const count = (test) => info.plugins.filter(test).length;
    const loaded = count((p) => p.loaded);
    const off = count((p) => p.skipped);
    const failed = info.plugins.length - loaded - off;
    return el('section', { class: 'llcc-plugins' },
      box('plugins-head',
        box('tile llcc-brand', icon('puzzle')),
        box('body', el('h3', {}, t.plugins), box('hint', t.pluginsHint)),
        box('counts',
          loaded && status('ok', t.loadedCount(loaded)),
          off && status('off', t.disabledCount(off)),
          failed && status('bad', t.failedCount(failed)))),
      ...info.plugins.map((p) => pluginRow(t, p)));
  }

  const fileCard = (name, label, file, method) => button('card llcc-file',
    () => attempt(() => invoke(method)),
    span('tile', icon(name)),
    span('body', span('name', label), span('path', file)),
    icon('open'));

  function renderHome() {
    const t = texts();
    if (!info) {
      content.replaceChildren(box('muted', t.loading));
      return;
    }
    const focused = content.contains(document.activeElement) && document.activeElement.dataset.key;
    content.replaceChildren(
      box('card llcc-hero',
        box('logo', icon('plug', 28)),
        box('body',
          box('title', el('h2', {}, TITLE), span('version', `v${info.version}`)),
          box('muted', t.about)),
        button('button', () => attempt(() => invoke('openRepository')), githubIcon(), 'GitHub')),
      section(t.runtime, box('stats',
        stat('claude', 'Claude', info.claude),
        stat('electron', 'Electron', info.electron),
        stat('chromium', 'Chromium', info.chrome),
        stat('node', 'Node.js', info.node))),
      pluginList(t),
      section(t.files, box('grid',
        fileCard('folder', t.pluginHome, info.pluginHome, 'openPluginHome'),
        fileCard('file', t.logFile, info.logFile, 'openLogFile'))));
    if (focused) focusKey(focused);
  }

  function focusKey(key) {
    [...content.querySelectorAll('[data-key]')].find((node) => node.dataset.key === key)
      ?.focus({ preventScroll: true });
  }

  // --------------------------------------------------------- plugin pages

  async function renderPlugin(id) {
    const back = button('back', () => show(PLUGIN_ID), icon('back', 18), TITLE);
    back.dataset.key = 'back';
    back.title = texts().back;
    const body = box('content');
    content.replaceChildren(
      box('page-head', back,
        box('title', box('tile', pluginIcon(id)), el('h2', {}, pluginName(id)))),
      body);
    try {
      const result = await claudePlugins.settingsPages.get(id).render(body, pageTools());
      if (typeof result !== 'function') return;
      if (content.contains(body)) cleanup = result;
      else result(); // left while the page was still rendering
    } catch (e) {
      if (content.contains(body)) showError(e);
    }
  }

  /** Forget the page that is shown. */
  function leave() {
    if (!view) return;
    view = null;
    const done = cleanup;
    cleanup = null;
    try {
      done?.();
    } catch (e) {
      claudePlugins.log(`settings page cleanup failed: ${errorText(e)}`);
    }
    alertSlot.replaceChildren();
    content.replaceChildren();
  }

  function enter(id) {
    leave();
    view = id;
    openedAt = Date.now();
    if (id === PLUGIN_ID) {
      renderHome();
      refresh();
    } else {
      renderPlugin(id);
    }
  }

  // -------------------------------------------------------- dialog entries

  const NAV_ROW_CLASS = 'hit-row hit-row-main flex w-full items-center gap-sm rounded px-sm '
    + 'text-start text-body focus-visible:shadow-focus focus-visible:outline-hidden h-auto! py-1 '
    + 'min-h-list-row pe-xs text-primary ';
  const NAV_ROW_ACTIVE = 'bg-fill-ghost-selected hover:layers-1-fill-ghost-hover font-medium';
  const NAV_ROW_IDLE = 'font-normal font-control hover:bg-fill-ghost-hover';

  // Wide dialog: a row below Claude's own in the left navigation. It unfolds to
  // one row for each plugin with a settings page.
  const navLabel = (label) => el('span', { class: 'min-w-0 flex-1 overflow-hidden text-ellipsis' }, label);
  const navButton = el('button', { type: 'button' }, icon('plug'), navLabel(TITLE));
  const chevron = button('chevron', () => {
    unfolded = !unfolded;
    placeRows();
  }, icon('chevron', 16));
  const subList = el('ul', { class: 'flex flex-col hit-gap-y-px', id: 'liteloadercc-plugin-pages' });
  chevron.setAttribute('aria-controls', subList.id);
  const navEntry = el('div', { class: 'flex flex-col gap-sm', 'data-liteloadercc': 'nav' },
    el('div', { 'aria-hidden': 'true', class: 'border-t border-alpha-2 mx-sm' }),
    el('ul', { class: 'flex flex-col hit-gap-y-px' },
      el('li', { class: 'llcc-nav-item' }, navButton, chevron), el('li', {}, subList)));

  // Narrow dialog: a tab after Claude's own.
  const tab = el('button', {
    type: 'button',
    role: 'tab',
    class: 'cds-reset cds-tab text-body font-medium',
    'data-cds-tab-variant': 'pill',
    'data-orientation': 'horizontal',
    'data-liteloadercc': 'tab',
  }, TITLE);

  let unfolded = false;
  let openedAt = 0;
  let claudeScreen; // Claude's section behind our page
  let dialog = null;
  let subRows = new Map(); // plugin id -> button
  let subRowsKey = '';

  /** Show a page of ours, or Claude's own again for null. */
  function show(id) {
    if (id === view) return;
    const previous = view;
    const hadFocus = content.contains(document.activeElement);
    if (id) enter(id);
    else leave();
    if (id && id !== PLUGIN_ID) unfolded = true;
    place();
    if (!id) return;
    panel.scrollTop = 0;
    [subRows.get(id) || navButton, tab].forEach(reveal);
    // The button that was clicked is gone.
    if (hadFocus) focusKey(id === PLUGIN_ID ? `settings ${previous}` : 'back');
  }

  function reveal(entry) {
    if (entry.isConnected) entry.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  navButton.addEventListener('click', () => show(PLUGIN_ID));
  tab.addEventListener('click', () => show(PLUGIN_ID));

  function setCurrent(entry, current) {
    entry.className = NAV_ROW_CLASS + (current ? NAV_ROW_ACTIVE : NAV_ROW_IDLE);
    if (current) entry.setAttribute('aria-current', 'page');
    else entry.removeAttribute('aria-current');
  }

  /** Update our rows. Only touches the list when it changed, see the observer. */
  function placeRows() {
    const pages = [...claudePlugins.settingsPages.keys()].map((id) => [id, pluginName(id)]);
    const key = JSON.stringify(pages);
    if (key !== subRowsKey) {
      subRowsKey = key;
      subRows = new Map(pages.map(([id, name]) => {
        const entry = el('button', { type: 'button' }, pluginIcon(id, 16), navLabel(name));
        entry.addEventListener('click', () => show(id));
        return [id, entry];
      }));
      subList.replaceChildren(...[...subRows.values()].map((entry) => el('li', {}, entry)));
    }
    chevron.hidden = pages.length === 0;
    subList.hidden = !unfolded || pages.length === 0;
    chevron.setAttribute('aria-expanded', String(!subList.hidden));
    chevron.setAttribute('aria-label', texts().expand);
    setCurrent(navButton, view === PLUGIN_ID || (view !== null && subList.hidden));
    for (const [id, entry] of subRows) setCurrent(entry, view === id);
  }

  function placeInDialog() {
    // Claude moved to another section by itself, e.g. through a link.
    const screen = dialog.dataset.perfScreen;
    if (!view || Date.now() - openedAt < SETTLE_TIME) claudeScreen = screen;
    else if (screen !== claudeScreen) leave();
    const open = view !== null;

    const nav = dialog.querySelector(SELECTOR.nav);
    const lastRow = nav && [...nav.querySelectorAll(SELECTOR.navRow)].pop();
    const list = lastRow && lastRow.closest('ul');
    if (list && navEntry.parentElement !== list.parentElement) list.parentElement.append(navEntry);

    const tabs = nav ? null : dialog.querySelector(SELECTOR.tabs);
    if (tabs && tab.parentElement !== tabs) {
      tabs.append(tab);
      if (open) reveal(tab);
    }

    placeRows();
    tab.toggleAttribute('data-active', open);
    tab.setAttribute('aria-selected', String(open));

    const claudePanel = dialog.querySelector(SELECTOR.panel);
    if (open && claudePanel) {
      panel.className = nav
        ? 'min-h-0 min-w-0 flex-1 overflow-y-auto rounded-b-[inherit] bg-surface-2 p-lg [scrollbar-gutter:stable]'
        : 'min-w-0 shrink-0 grow';
      if (panel.parentElement !== claudePanel.parentElement) claudePanel.parentElement.append(panel);
    } else {
      panel.remove();
    }
    // Only hide Claude's page while ours is there to replace it.
    dialog.toggleAttribute(OPEN_ATTR, panel.isConnected);
  }

  // Unlayered rules, so they win over Claude's layered utility classes.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    [${OPEN_ATTR}] ${SELECTOR.panel} { display: none; }
    [${OPEN_ATTR}] ${SELECTOR.navRow}[aria-current]:not(:hover) { background: none; }
    [${OPEN_ATTR}] ${SELECTOR.navRow}[aria-current] {
      font-weight: var(--cds-font-weight-control, var(--cds-font-weight-regular));
      --cds-font-axis-wght: var(--cds-font-axis-wght-control, var(--cds-font-axis-wght-regular));
    }
    [${OPEN_ATTR}] ${SELECTOR.navRow}[aria-current]::after { content: none; }
    [${OPEN_ATTR}] [role="tab"][data-active]:not([data-liteloadercc])::before { background: none; }

    .llcc-page {
      container: llcc / inline-size;
      display: flex; flex-direction: column; gap: 28px;
      font-size: 14px; line-height: 20px; color: var(--cds-text-primary);
    }
    .llcc-page :is(h2, h3) { margin: 0; font-weight: 600; }
    .llcc-page button { font: inherit; color: inherit; text-align: start; cursor: pointer; }
    .llcc-page button:focus-visible { outline: 2px solid var(--cds-fill-accent); outline-offset: 2px; }

    .llcc-card {
      display: flex; min-width: 0; padding: 14px;
      border: 1px solid var(--cds-border-line); border-radius: 12px;
      background: var(--cds-alpha-1);
    }
    .llcc-body { display: flex; flex: 1; flex-direction: column; gap: 4px; min-width: 0; }
    .llcc-muted, .llcc-path, .llcc-hint, .llcc-stat-label, .llcc-version { color: var(--cds-text-secondary); }
    .llcc-muted { font-size: 13px; }
    .llcc-name { min-width: 0; font-weight: 500; overflow-wrap: anywhere; }
    .llcc-error { font-size: 12px; line-height: 18px; color: var(--cds-text-danger); overflow-wrap: anywhere; }
    .llcc-tile {
      display: grid; flex: none; place-items: center; width: 36px; height: 36px;
      border-radius: 10px; background: var(--cds-alpha-1);
    }

    .llcc-hero {
      align-items: center; gap: 16px; padding: 20px;
      background: linear-gradient(120deg,
        color-mix(in srgb, var(--cds-fill-brand-hover) 22%, transparent),
        color-mix(in srgb, var(--cds-fill-brand-hover) 4%, transparent) 70%);
    }
    .llcc-logo {
      display: grid; flex: none; place-items: center; width: 52px; height: 52px;
      border-radius: 14px; color: #fff; box-shadow: var(--cds-shadow-sm);
      background: linear-gradient(145deg, var(--cds-fill-brand-hover), var(--cds-fill-brand));
    }
    .llcc-title { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
    .llcc-title h2 { font-size: 20px; line-height: 26px; }
    .llcc-title .llcc-version {
      padding: 1px 8px; border-radius: 99px; background: var(--cds-alpha-2); color: inherit;
    }
    .llcc-version { font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
    .llcc-button {
      display: flex; flex: none; align-items: center; gap: 8px; padding: 6px 12px;
      border: 0; border-radius: 8px; background: var(--cds-fill-secondary);
    }
    .llcc-button:hover { background: var(--cds-fill-secondary-hover); }

    .llcc-slot:empty { display: none; }
    .llcc-content { display: flex; flex-direction: column; gap: 28px; }
    .llcc-section-head { margin-bottom: 10px; }
    .llcc-page h3 { font-size: 14px; }
    .llcc-status {
      display: inline-flex; flex: none; align-items: center; gap: 5px; padding: 1px 8px;
      border-radius: 99px; font-size: 12px; line-height: 18px;
    }
    .llcc-status::before {
      content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor;
    }
    .llcc-ok { color: var(--cds-text-success); background: var(--cds-bg-success); }
    .llcc-bad { color: var(--cds-text-danger); background: var(--cds-bg-danger); }
    .llcc-wait { color: var(--cds-text-warning); background: var(--cds-bg-warning); }
    .llcc-off { color: var(--cds-text-secondary); background: var(--cds-alpha-2); }

    .llcc-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .llcc-stat { flex-direction: column; gap: 6px; padding: 12px 14px; }
    .llcc-stat-label { display: flex; align-items: center; gap: 6px; font-size: 13px; }
    .llcc-stat-value {
      font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
    }

    .llcc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }

    .llcc-plugins {
      display: flex; flex-direction: column; gap: 8px; padding: 16px;
      border: 1px solid color-mix(in srgb, var(--cds-fill-brand-hover) 35%, transparent);
      border-radius: 16px;
      background: color-mix(in srgb, var(--cds-fill-brand-hover) 6%, transparent);
    }
    .llcc-plugins-head { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 8px; }
    .llcc-plugins-head h3 { font-size: 16px; line-height: 22px; }
    .llcc-plugins-head .llcc-body { flex-basis: 200px; gap: 0; }
    .llcc-brand { color: #fff; background: var(--cds-fill-brand); }
    .llcc-hint { font-size: 12px; line-height: 18px; }
    .llcc-counts { display: flex; flex-wrap: wrap; gap: 6px; }
    .llcc-plugin { align-items: center; gap: 12px; background: var(--cds-surface-2); }
    .llcc-disabled > :not(.llcc-actions) { opacity: .6; }
    .llcc-plugin-head { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; }
    .llcc-actions { display: flex; flex: none; align-items: center; gap: 10px; }
    .llcc-icon-button {
      display: grid; place-items: center; width: 30px; height: 30px; padding: 0;
      border: 0; border-radius: 8px; background: none;
    }
    .llcc-page .llcc-icon-button { color: var(--cds-text-secondary); }
    .llcc-icon-button:hover { background: var(--cds-fill-ghost-hover); }

    .llcc-switch {
      flex: none; width: 36px; height: 20px; padding: 2px;
      border: 0; border-radius: 99px; background: var(--cds-alpha-4); transition: background-color .15s;
    }
    .llcc-switch::before {
      content: ""; display: block; width: 16px; height: 16px; border-radius: 50%;
      background: #fff; box-shadow: var(--cds-shadow-sm); transition: transform .15s;
    }
    .llcc-switch[aria-checked="true"] { background: var(--cds-fill-accent); }
    .llcc-switch[aria-checked="true"]::before { transform: translateX(16px); }

    .llcc-page-head { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
    .llcc-back {
      display: flex; align-items: center; gap: 4px; margin-inline-start: -6px; padding: 4px 10px 4px 4px;
      border: 0; border-radius: 8px; background: none;
    }
    .llcc-page .llcc-back { color: var(--cds-text-secondary); }
    .llcc-back:hover { background: var(--cds-fill-ghost-hover); }
    .llcc-group { flex-direction: column; padding: 0 16px; }
    .llcc-row { display: flex; align-items: center; gap: 12px 24px; padding: 14px 0; }
    .llcc-row + .llcc-row { border-top: 1px solid var(--cds-border-line); }
    .llcc-row .llcc-body { flex-basis: 180px; gap: 2px; }
    .llcc-field {
      box-sizing: border-box; width: 260px; max-width: 100%; height: 32px; padding: 0 10px;
      border: 1px solid var(--cds-border); border-radius: 8px;
      background: var(--cds-fill-field); color: inherit; font: inherit;
    }
    select.llcc-field { width: auto; }
    .llcc-field option { background: var(--cds-surface-2); }
    .llcc-field::placeholder { color: var(--cds-text-secondary); }
    .llcc-field:focus-visible { outline: 2px solid var(--cds-fill-accent); outline-offset: -1px; }

    [data-liteloadercc="nav"] [hidden] { display: none; }
    .llcc-nav-item { position: relative; }
    .llcc-nav-item > :first-child { padding-inline-end: 34px; }
    .llcc-chevron {
      position: absolute; inset-block: 0; inset-inline-end: 4px; display: grid; place-items: center;
      width: 24px; height: 24px; margin-block: auto; padding: 0; border: 0; border-radius: 6px;
      background: none; color: var(--cds-text-secondary); cursor: pointer;
    }
    .llcc-chevron:hover { background: var(--cds-fill-ghost-hover); color: var(--cds-text-primary); }
    .llcc-chevron:focus-visible { outline: 2px solid var(--cds-fill-accent); }
    .llcc-chevron svg { transition: transform .15s; }
    .llcc-chevron[aria-expanded="true"] svg { transform: rotate(90deg); }
    #liteloadercc-plugin-pages { margin-inline-start: 18px; }

    .llcc-file { align-items: center; gap: 12px; width: 100%; }
    .llcc-file:hover { border-color: var(--cds-border-strong); background: var(--cds-fill-ghost-hover); }
    .llcc-file > svg { color: var(--cds-text-secondary); }
    .llcc-file .llcc-body { gap: 0; }
    .llcc-path { overflow: hidden; font-size: 12px; line-height: 18px; text-overflow: ellipsis; white-space: nowrap; }

    .llcc-alert {
      gap: 12px; border-color: var(--cds-border-danger); background: var(--cds-bg-danger);
      color: var(--cds-text-danger);
    }

    @container llcc (max-width: 560px) {
      .llcc-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .llcc-grid { grid-template-columns: minmax(0, 1fr); }
      .llcc-row { flex-wrap: wrap; }
    }
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

  // Claude's own entries leave our page, including the one that is already
  // selected behind it, for which Claude itself does nothing.
  document.addEventListener('click', ({ target }) => {
    if (!view || !(target instanceof Element)) return;
    const searching = dialog?.querySelector(`${SELECTOR.search}[aria-expanded="true"]`);
    const entry = target.closest(`${SELECTOR.navRow}, [role="tab"]`);
    if ((entry && entry !== tab && dialog?.contains(entry))
      || (searching && target.closest('[role="option"]'))) show(null);
  }, true);
  document.addEventListener('keydown', ({ key, target }) => {
    if (view && key === 'Enter' && target instanceof Element
      && target.matches(`${SELECTOR.search}[aria-expanded="true"]`)) show(null);
  }, true);

  // --------------------------------------------------------- account menu

  let openRequestedAt = -Infinity;

  const menuIcon = el('span', {}, icon('plug'));
  const menuItem = el('div', { role: 'menuitem', tabindex: '-1', 'data-liteloadercc': 'menu' },
    menuIcon,
    el('span', { class: 'min-w-0 flex-1 truncate' }, TITLE));
  menuItem.addEventListener('pointerenter', () => menuItem.setAttribute('data-highlighted', ''));
  menuItem.addEventListener('pointerleave', () => menuItem.removeAttribute('data-highlighted'));
  menuItem.addEventListener('click', (event) => {
    event.stopPropagation();
    openRequestedAt = Date.now();
    menuItem.parentElement?.querySelector(SELECTOR.menuSettings)?.click();
  });

  function placeInMenu(menu) {
    const settings = menu.querySelector(SELECTOR.menuSettings);
    if (!settings || settings.nextElementSibling === menuItem) return;
    menuItem.removeAttribute('data-highlighted');
    menuItem.className = settings.className;
    menuIcon.className = settings.firstElementChild?.className || '';
    settings.after(menuItem);
  }

  // ------------------------------------------------------------ placement

  let frame = 0;

  function place() {
    frame = 0;
    const menu = document.querySelector(SELECTOR.menu);
    if (menu) placeInMenu(menu);

    const current = document.querySelector(SELECTOR.dialog);
    if (!current) {
      dialog = null;
      leave();
      return;
    }
    if (!dialog) {
      refresh(); // so that the page is ready when it is opened
      if (Date.now() - openRequestedAt < DIALOG_TIMEOUT) {
        enter(PLUGIN_ID);
      }
      openRequestedAt = -Infinity;
    }
    dialog = current;
    placeInDialog();
  }

  // Runs before the next paint, so the entries appear together with Claude's.
  function schedule() {
    frame ||= requestAnimationFrame(place);
  }

  new MutationObserver(schedule).observe(document, { childList: true, subtree: true });
  schedule();
})();
