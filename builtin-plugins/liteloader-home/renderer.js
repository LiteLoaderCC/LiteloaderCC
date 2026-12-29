// Adds a LiteLoaderCC page to Claude's settings dialog, with the settings pages
// of other plugins below it, and an entry for it to the account menu.
// Runs in the preload's isolated world on every main-frame load. The DOM belongs
// to the page's React tree, so this only adds elements of its own and one
// attribute on the dialog; Claude's own page is hidden by a stylesheet, not
// changed. The entries use Claude's class names and the page uses its CSS
// variables, so both follow its theme and fonts.
// Before signing in there is no settings dialog, so the login page gets a button
// that shows the same pages in a window of their own (panel.html, see main.cjs),
// a line saying that LiteLoaderCC is active, and an animated background.
(() => {
  'use strict';

  const PLUGIN_ID = 'liteloader-home';
  const OPEN_ATTR = 'data-liteloadercc-open';
  const SNOW_ID = 'liteloadercc-login-snow';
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

  const IN_WINDOW = location.href === 'app://localhost/liteloadercc';
  const onLoginPage = () => /^\/login\/?$/.test(location.pathname);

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
      openPanel: 'Set up LiteLoaderCC plugins',
      required: 'Core',
      checkUpdates: 'Check for updates',
      checking: 'Checking…',
      upToDate: 'All plugins are up to date',
      updateCount: (n) => `${n} can be updated`,
      checkFailed: (n) => `Could not check ${n}, see the log file`,
      update: (version) => `Update to v${version}`,
      updateOf: (name, version) => `Update ${name} to v${version}`,
      updating: 'Updating…',
      loaderUpdate: (version) => `LiteLoaderCC v${version} is available`,
      loaderUpdateHint: (version) => `You have v${version}. Run the new installer once; plugins and settings are kept`,
      download: 'Download',
      loginPage: 'Login page',
      loginNotice: 'Show that LiteLoaderCC is active',
      loginNoticeHint: 'Above the sign-in button',
      loginText: 'Notice text',
      loginTextHint: 'Leave empty for the default text',
      loginDefault: 'LiteLoaderCC is active, plugins enabled',
      loginBackground: 'Falling Claude marks',
      loginBackgroundHint: 'Behind a frosted glass sign-in card',
      claudeCode: 'Claude Code privacy',
      claudeCodeHint: (file) => `Saved in ${file}, applies to new sessions`,
      claudeCodeSwitches: {
        traffic: ['Turn off nonessential traffic', 'Everything below, plus automatic updates and Remote Control'],
        telemetry: ['Turn off usage statistics', 'Some features such as Remote Control may be unavailable'],
        errors: ['Turn off error reports', 'Errors inside Claude Code are no longer sent'],
        survey: ['Turn off surveys', 'No more questions about how a session went'],
        feedback: ['Turn off /feedback', 'Also /bug and /share'],
      },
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
      openPanel: '设置 LiteLoaderCC 插件',
      required: '基础组件',
      checkUpdates: '检查更新',
      checking: '检查中…',
      upToDate: '所有插件都是最新版本',
      updateCount: (n) => `${n} 个可更新`,
      checkFailed: (n) => `${n} 个检查失败，原因见日志文件`,
      update: (version) => `更新到 v${version}`,
      updateOf: (name, version) => `把 ${name} 更新到 v${version}`,
      updating: '更新中…',
      loaderUpdate: (version) => `LiteLoaderCC v${version} 可更新`,
      loaderUpdateHint: (version) => `当前是 v${version}，运行一次新版安装器即可，插件和设置会保留`,
      download: '前往下载',
      loginPage: '登录页',
      loginNotice: '显示注入成功提示',
      loginNoticeHint: '位于登录按钮上方',
      loginText: '提示文字',
      loginTextHint: '留空则使用默认文字',
      loginDefault: 'LiteLoaderCC 注入成功，插件已启用',
      loginBackground: '飘落的 Claude 标',
      loginBackgroundHint: '登录框同时变为磨砂玻璃',
      claudeCode: 'Claude Code 隐私',
      claudeCodeHint: (file) => `保存在 ${file}，对新会话生效`,
      claudeCodeSwitches: {
        traffic: ['关闭非必要联网', '包括下面四项，以及自动更新和远程控制'],
        telemetry: ['关闭使用统计', '远程控制等部分功能可能无法使用'],
        errors: ['关闭错误报告', 'Claude Code 自身出错时不再上报'],
        survey: ['关闭满意度调查', '不再询问会话体验如何'],
        feedback: ['关闭 /feedback 命令', '/bug 和 /share 也会一起关闭'],
      },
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
      openPanel: '設定 LiteLoaderCC 外掛',
      required: '基礎元件',
      checkUpdates: '檢查更新',
      checking: '檢查中…',
      upToDate: '所有外掛都是最新版本',
      updateCount: (n) => `${n} 個可更新`,
      checkFailed: (n) => `${n} 個檢查失敗，原因見記錄檔`,
      update: (version) => `更新到 v${version}`,
      updateOf: (name, version) => `將 ${name} 更新到 v${version}`,
      updating: '更新中…',
      loaderUpdate: (version) => `LiteLoaderCC v${version} 可更新`,
      loaderUpdateHint: (version) => `目前是 v${version}，執行一次新版安裝程式即可，外掛和設定會保留`,
      download: '前往下載',
      loginPage: '登入頁',
      loginNotice: '顯示注入成功提示',
      loginNoticeHint: '位於登入按鈕上方',
      loginText: '提示文字',
      loginTextHint: '留空則使用預設文字',
      loginDefault: 'LiteLoaderCC 注入成功，外掛已啟用',
      loginBackground: '飄落的 Claude 標',
      loginBackgroundHint: '登入框同時變為磨砂玻璃',
      claudeCode: 'Claude Code 隱私',
      claudeCodeHint: (file) => `儲存在 ${file}，對新工作階段生效`,
      claudeCodeSwitches: {
        traffic: ['關閉非必要連線', '包括下面四項，以及自動更新和遠端控制'],
        telemetry: ['關閉使用統計', '遠端控制等部分功能可能無法使用'],
        errors: ['關閉錯誤報告', 'Claude Code 自身出錯時不再回報'],
        survey: ['關閉滿意度調查', '不再詢問工作階段體驗如何'],
        feedback: ['關閉 /feedback 命令', '/bug 和 /share 也會一起關閉'],
      },
    },
    ja: {
      about: 'Claude デスクトップ版のプラグインローダー',
      runtime: '実行環境',
      plugins: 'プラグイン',
      pluginsHint: '変更は Claude の再起動後に反映されます',
      disabledCount: (n) => `${n} 個が無効`,
      disabled: '無効',
      restart: '再起動後に反映',
      settings: '設定',
      back: 'LiteLoaderCC に戻る',
      enable: (name) => `${name} を有効にする`,
      settingsOf: (name) => `${name} の設定`,
      expand: 'プラグインの設定',
      loadedCount: (n) => `${n} 個を読み込み済み`,
      failedCount: (n) => `${n} 個が失敗`,
      failed: '読み込みに失敗しました',
      files: 'ファイル',
      pluginHome: 'プラグインフォルダ',
      logFile: 'ログファイル',
      loading: '読み込み中…',
      error: 'エラーが発生しました',
      openPanel: 'LiteLoaderCC プラグインを設定',
      required: '基本コンポーネント',
      checkUpdates: '更新を確認',
      checking: '確認中…',
      upToDate: 'すべてのプラグインが最新です',
      updateCount: (n) => `${n} 個を更新できます`,
      checkFailed: (n) => `${n} 個を確認できませんでした。詳しくはログファイルをご覧ください`,
      update: (version) => `v${version} に更新`,
      updateOf: (name, version) => `${name} を v${version} に更新`,
      updating: '更新中…',
      loaderUpdate: (version) => `LiteLoaderCC v${version} を利用できます`,
      loaderUpdateHint: (version) => `現在は v${version} です。新しいインストーラーを一度実行してください。プラグインと設定は保持されます`,
      download: 'ダウンロード',
      loginPage: 'ログインページ',
      loginNotice: 'LiteLoaderCC が有効であることを表示',
      loginNoticeHint: 'ログインボタンの上に表示されます',
      loginText: '表示テキスト',
      loginTextHint: '空欄の場合は既定のテキストを使用します',
      loginDefault: 'LiteLoaderCC は有効です。プラグインを使用できます',
      loginBackground: '舞い落ちる Claude マーク',
      loginBackgroundHint: 'ログイン欄がすりガラス風になります',
      claudeCode: 'Claude Code のプライバシー',
      claudeCodeHint: (file) => `${file} に保存され、新しいセッションから適用されます`,
      claudeCodeSwitches: {
        traffic: ['必須ではない通信をオフ', '以下の 4 項目に加え、自動更新とリモートコントロールも停止します'],
        telemetry: ['使用統計をオフ', 'リモートコントロールなど一部の機能が使えなくなる場合があります'],
        errors: ['エラーレポートをオフ', 'Claude Code 内部のエラーを送信しません'],
        survey: ['アンケートをオフ', 'セッションの感想を尋ねられなくなります'],
        feedback: ['/feedback コマンドをオフ', '/bug と /share もオフになります'],
      },
    },
  };

  function language() {
    const lang = (document.documentElement.lang || '').toLowerCase();
    // Claude's own UI has no Chinese, so a Chinese system still gets Chinese.
    const locale = /^(zh|ja)\b/.test(lang) ? lang : navigator.language.toLowerCase();
    if (/^ja\b/.test(locale)) return 'ja';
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

  // -------------------------------------------------------------- banner

  // Glass Claude marks falling like snow, in plain WebGL 2. Each layer of flakes
  // refracts what has been drawn behind it.
  const startSnow = (() => {
    const COMMON = `#version 300 es
precision highp float;
uniform float uTime, uAspect, uDark, uAct;
uniform vec2 uRes, uPtr;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) {
  float a = .5, s = 0.;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; }
  return s;
}
// Linear light; CLAY is Claude's orange.
const vec3 EMBER = vec3(.26, .035, .010), CLAY = vec3(.70, .165, .065), PEACH = vec3(1., .40, .16), CREAM = vec3(1., .82, .62);
`;

    const QUAD = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;

    const BACKDROP = `${COMMON}
uniform float uSeed;
out vec4 o;
void main() {
  vec2 p = (gl_FragCoord.xy / uRes * 2. - 1.) * vec2(uAspect, 1.);
  float f = fbm(p * vec2(.16, .30) + uSeed + vec2(uTime * .03, -uTime * .02));
  float glow = smoothstep(.30, .85, f);
  float low = smoothstep(1.3, -1.6, p.y);
  vec3 dark = vec3(.0072, .0054, .0047) + vec3(.030, .0125, .0078) * glow + vec3(.010, .0040, .0026) * low;
  vec3 light = vec3(.94, .89, .84) - vec3(.03, .12, .16) * (glow * .9 + low * .25);
  o = vec4(max(mix(light, dark, uDark), 0.), 1);
}`;

    // Softens the flakes far behind before nearer ones are drawn.
    const SOFTEN = `${COMMON}
uniform sampler2D uScene;
uniform float uLod;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes, e = exp2(uLod) * .5 / uRes;
  vec3 c = vec3(0);
  for (int i = 0; i < 4; i++) c += textureLod(uScene, uv + e * vec2(i & 1, i >> 1) * 2. - e, uLod).rgb;
  o = vec4(c * .25, 1);
}`;

    const FLAKE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
uniform mat3 uRot;
uniform vec3 uPos;
uniform vec2 uCam;
uniform float uAspect, uScale;
out vec3 vP, vN;
const float D = 6., NEAR = 1., FAR = 16.;
void main() {
  vP = uRot * (aPos * uScale) + uPos;
  vN = uRot * aNormal;
  float w = D - vP.z;
  vec2 q = vP.xy + uCam * (vP.z + 1.);
  gl_Position = vec4(q.x * D / uAspect, q.y * D, (w * (FAR + NEAR) - 2. * FAR * NEAR) / (FAR - NEAR), w);
}`;

    const FLAKE_FS = `${COMMON}
uniform sampler2D uScene;
uniform vec3 uTint, uAxis;
uniform vec2 uCam;
uniform float uScale, uFade;
in vec3 vP, vN;
out vec4 o;

// A small photo studio. soft: 0 crisp lights, 1 only a sheen.
vec3 studio(vec3 d, float soft) {
  vec3 c = mix(EMBER * .10, CLAY * .16, smoothstep(-.6, 1., d.y));
  vec3 key = normalize(vec3(-.35 + uPtr.x / uAspect * .25, .75, .62));
  float k = max(dot(d, key), 0.);
  c += mix(PEACH, CREAM, .5) * (2.6 * pow(k, 38.) + .5 * pow(k, 7.));
  float s = d.x * .85 + d.y * .55, front = smoothstep(-.3, .3, d.z);
  c += mix(CREAM * 2.4, PEACH * .5, soft) * smoothstep(mix(.10, .34, soft), .02, abs(s - .52)) * front;
  c += PEACH * mix(1.8, .4, soft) * smoothstep(mix(.18, .4, soft), .02, abs(s + .58)) * front;
  return c;
}

void main() {
  vec3 V = normalize(vec3(-uCam, 6.) - vP);
  vec3 N = normalize(vN), key = normalize(vec3(-.45, .72, .53));
  float face = smoothstep(.72, .98, abs(dot(N, uAxis))), edge = 1. - face;
  float ndv = clamp(dot(N, V), 0., 1.);
  float fres = .045 + .955 * pow(1. - ndv, 4.5);
  float lamp = dot(N, key) * .5 + .5;
  vec2 uv = gl_FragCoord.xy / uRes;

  // What is behind, bent and split by colour, tinted by the way through.
  vec3 T = refract(-V, N, 1. / 1.5);
  vec2 bend = (T.xy + V.xy) * vec2(1. / uAspect, 1.) * uScale * 1.1;
  vec3 through = vec3(
    textureLod(uScene, uv + bend * .90, 0.).r,
    textureLod(uScene, uv + bend, 0.).g,
    textureLod(uScene, uv + bend * 1.11, 0.).b);
  float path = .16 / max(abs(dot(T, uAxis)), .3);
  vec3 dye = uTint / uTint.r;
  vec3 c = through * pow(dye, vec3(.12 + path * 1.1 + edge * .35)) * mix(.97, 1.455, uDark);
  // Light held in the glass: faint on the faces, strong along the edges.
  c += uDark * uTint * (.045 + .17 * pow(lamp, 3.));
  c += uDark * mix(uTint, dye * mix(uTint.r, 1., .35), .4) * edge * (.16 + 1.15 * pow(lamp, 3.));
  c += studio(reflect(T, uAxis), face) * dye * mix(.02, .09, uDark);
  c += studio(reflect(-V, N), face * .75) * fres * mix(.35, 1.5, uDark);
  c = mix(c, mix(uTint, c, .45) * mix(1.15, .85, edge), (1. - uDark) * edge * .8);
  o = vec4(mix(textureLod(uScene, uv, 0.).rgb, clamp(c, 0., 1.15), uFade), 1);
}`;

    const FINAL = `${COMMON}
uniform sampler2D uScene;
uniform float uIn, uText;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 c = textureLod(uScene, uv, 0.).rgb;
  vec3 bloom = vec3(0);
  for (int i = 2; i < 7; i++) bloom += max(textureLod(uScene, uv, float(i)).rgb - .30, 0.);
  c += bloom * .10 * uDark;
  vec3 film = c * 1.35;
  film = film * (2.51 * film + .03) / (film * (2.43 * film + .59) + .14);
  c = pow(clamp(mix(c, film, uDark), 0., 1.), vec3(1. / 2.2));
  // Keep the part with text calm: up to uText pixels from the start, or the centre.
  vec3 plain = mix(vec3(.972, .945, .918), vec3(.118, .100, .092), uDark);
  float calm = uText > 0. ? mix(.07, 1., smoothstep(1., 2.05, gl_FragCoord.x / uText))
    : mix(.32, 1., smoothstep(.25, 1.05, length((uv - .5) * vec2(2., 2.2))));
  c = mix(plain, c, calm * uIn);
  o = vec4(c + (hash(gl_FragCoord.xy + fract(uTime)) - .5) / 180., 1);
}`;

    // Outline of the Claude mark on its 248 grid.
    const MARK = '52.4,162.9 98.8,136.9 98.8,133.3 17.0,130.0 11.4,128.8 6.2,121.9 6.7,118.4 11.4,115.3 99.5,121.9 '
      + '97.8,118.4 49.5,86.2 29.4,71.8 25.8,67.3 24.3,57.4 30.7,50.3 41.5,51.5 97.0,93.6 63.3,30.7 60.6,17.4 '
      + '67.8,7.5 71.9,6.2 81.7,7.5 85.8,11.0 101.7,46.8 121.5,85.5 124.8,96.1 132.9,23.5 136.6,14.5 '
      + '144.0,9.6 149.7,12.3 154.4,19.1 142.0,89.3 146.4,86.8 172.3,53.7 193.2,32.5 203.3,32.5 210.7,43.7 '
      + '207.4,55.1 197.0,68.3 175.9,96.2 168.2,109.6 232.0,98.7 240.1,102.5 241.0,106.4 237.9,114.3 '
      + '161.7,131.9 177.4,133.9 229.4,136.5 237.2,141.6 241.8,147.9 241.0,152.7 229.1,158.7 162.6,142.8 '
      + '215.8,195.0 217.1,200.7 213.9,205.2 210.6,204.7 160.4,165.1 187.8,207.8 188.9,218.4 187.3,221.8 '
      + '181.3,224.0 174.8,222.8 147.3,182.5 136.1,163.3 128.1,235.4 125.0,239.1 117.9,241.8 111.9,237.3 '
      + '108.7,230.0 123.1,156.2 86.3,204.7 69.4,222.8 65.3,224.4 58.3,220.8 58.9,214.3 109.6,149.5 '
      + '46.7,188.5 35.6,189.9 30.8,185.4 31.4,178.1 ';

    /** Triangulate a simple counter-clockwise polygon by clipping ears. */
    function triangulate(poly) {
      const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const left = poly.map((_, i) => i), out = [];
      while (left.length > 3) {
        const n = left.length;
        const i = left.findIndex((_, k) => {
          const [a, b, c] = [left[(k + n - 1) % n], left[k], left[(k + 1) % n]].map((j) => poly[j]);
          return cross(a, b, c) > 0 && !left.some((j) => {
            const p = poly[j];
            return p !== a && p !== b && p !== c && cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
          });
        });
        if (i < 0) break; // not a simple polygon
        out.push([left[(i + n - 1) % n], left[i], left[(i + 1) % n]]);
        left.splice(i, 1);
      }
      out.push(left);
      return out;
    }

    /** The mark, extruded with rounded edges, radius 1: [x, y, z, nx, ny, nz] per vertex. */
    function markMesh() {
      const depth = 0.17, bevel = 0.034, steps = 4;
      let poly = MARK.trim().split(' ').map((p) => p.split(',').map(Number)).map(([x, y]) => [(x - 124) / 118, (124 - y) / 118]);
      const area = poly.reduce((s, [x, y], i) => { const [u, v] = poly[(i + 1) % poly.length]; return s + x * v - u * y; }, 0);
      if (area < 0) poly.reverse();
      const n = poly.length;
      const normals = poly.map(([x, y], i) => {
        const [u, v] = poly[(i + 1) % n], l = Math.hypot(u - x, v - y);
        return [(v - y) / l, (x - u) / l];
      });
      const miters = normals.map((b, i) => {
        const a = normals[(i + n - 1) % n], k = Math.max(1 + a[0] * b[0] + a[1] * b[1], 0.55);
        return [(a[0] + b[0]) / k, (a[1] + b[1]) / k];
      });
      // Rings from the front face, round the edge, to the back face.
      const rings = [];
      for (const side of [1, -1]) for (let s = 0; s <= steps; s++) {
        const a = (side > 0 ? s : steps - s) / steps * Math.PI / 2; // 0 at the face
        rings.push({
          points: poly.map(([x, y], i) => {
            const inset = bevel * (1 - Math.sin(a));
            return [x - miters[i][0] * inset, y - miters[i][1] * inset, side * (depth / 2 - bevel * (1 - Math.cos(a)))];
          }),
          out: Math.sin(a), up: side * Math.cos(a),
        });
      }
      const data = [], put = (p, x, y, z) => data.push(...p, x, y, z);
      const front = rings[0].points, back = rings[rings.length - 1].points;
      for (const [a, b, c] of triangulate(front)) {
        for (const i of [a, b, c]) put(front[i], 0, 0, 1);
        for (const i of [a, c, b]) put(back[i], 0, 0, -1);
      }
      for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, [A, B] = [rings[r], rings[r + 1]], [x, y] = normals[i];
        for (const [ring, k] of [[A, i], [B, i], [B, j], [A, i], [B, j], [A, j]])
          put(ring.points[k], x * ring.out, y * ring.out, ring.up);
      }
      return new Float32Array(data);
    }

    const random = (seed) => () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    // Column-major 3x3 rotation about a unit axis.
    function rotation([x, y, z], a) {
      const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
      return [t * x * x + c, t * x * y + s * z, t * x * z - s * y,
        t * x * y - s * z, t * y * y + c, t * y * z + s * x,
        t * x * z + s * y, t * y * z - s * x, t * z * z + c];
    }
    function multiply(a, b) {
      const o = new Array(9);
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++)
        o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
      return o;
    }

    const DEPTH = 6; // camera distance; the canvas is 2 units high at z = 0
    const mix = (a, b, t) => a + (b - a) * t;

    /** Claude's orange #d97757 (linear light), up to a pale apricot and down to a burnt clay. */
    function tint(t) {
      const [a, b, k] = t < 0.5
        ? [[0.82, 0.31, 0.18], [0.694, 0.184, 0.095], t * 2]
        : [[0.694, 0.184, 0.095], [0.42, 0.075, 0.030], t * 2 - 1];
      return a.map((v, i) => mix(v, b[i], k));
    }

    const modulo = (a, b) => ((a % b) + b) % b;

    function snowfall(r, aspect, { flakes, size, calm }) {
      const ox = r(), oy = r();
      return Array.from({ length: flakes }, (_, i) => {
        const z = mix(-5, 1.6, ((i + r()) / flakes) ** 0.85), reach = (DEPTH - z) / DEPTH;
        const scale = mix(0.17, 0.74, r() ** 2) * size, limit = reach + scale * 1.3;
        // Evenly scattered, never in rows; denser away from a title at the start.
        const across = (i * 0.6180 + ox) % 1;
        const x = (calm === 'start' ? mix(-0.5, 1.06, across ** 0.8) : mix(-1.06, 1.06, across)) * aspect * reach, y = ((i * 0.7549 + oy) % 1) * limit * 2;
        const speed = mix(0.085, 0.19, r()) * mix(0.85, 1.25, scale / size / 0.6) * size, sway = mix(0.08, 0.24, r()) * size, rate = mix(0.22, 0.45, r());
        const lean = r() * 7, tilt = mix(0.35, 1.0, r()), nod = mix(0.2, 0.42, r()), spin = mix(0.06, 0.26, r()) * (r() < 0.5 ? -1 : 1);
        const phase = r() * 7, turn = r() * 7;
        return {
          scale, tint: tint(r()),
          // lift is how far the pointer has pushed it up.
          lap: (t, lift) => Math.floor((y + t * speed - lift) / (limit * 2)),
          at: (t, lift) => ({
            pos: [x + Math.sin(t * rate + phase) * sway + Math.sin(t * rate * 2.3 + turn) * sway * 0.3, limit - modulo(y + t * speed - lift, limit * 2), z],
            rot: multiply(
              rotation([Math.cos(lean + t * 0.05), Math.sin(lean + t * 0.05), 0], Math.sin(t * nod + phase) * tilt),
              rotation([0, 0, 1], turn + t * spin)),
          }),
        };
      });
    }

    const TEXT_END = 235; // of the title at the start, in CSS pixels
    // What the pointer has done to a flake: offset, velocity, rotation and spin.
    const REST = { x: 0, vx: 0, vy: 0, turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], spin: [0, 0, 0] };

    function isDark() {
      const mode = document.documentElement.dataset.mode;
      return mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    }

    /**
     * Start the animation on a new canvas; null without WebGL 2. Random every time.
     * size scales the flakes to the canvas's height. calm is the part that stays
     * dim for the text on it: 'start' or 'centre'.
     */
    function start({ flakes: count = 34, size = 1, calm = 'start' } = {}) {
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
      if (!gl) return null;
      const seed = Math.random() * 2 ** 31;
      const hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
      const FORMAT = hdr ? gl.RGBA16F : gl.RGBA8;

      function program(vs, fs) {
        const p = gl.createProgram();
        for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
          const s = gl.createShader(type);
          gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        }
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        const u = {};
        for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
          const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
          u[name] = gl.getUniformLocation(p, name);
        }
        return { p, u };
      }

      const back = program(QUAD, BACKDROP), soften = program(QUAD, SOFTEN), flake = program(FLAKE_VS, FLAKE_FS), final = program(QUAD, FINAL);
      const empty = gl.createVertexArray(), vao = gl.createVertexArray();
      const texture = gl.createTexture(), resolveFb = gl.createFramebuffer(), drawFb = gl.createFramebuffer();
      const colour = gl.createRenderbuffer(), depth = gl.createRenderbuffer();
      const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));

      const mesh = markMesh();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
      for (const i of [0, 1]) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
      }

      let width = 0, height = 0, aspect = 1, flakes = [], clock = 0, age = 0, last = 0, dark = null;
      const pointer = { x: 0, y: 0, tx: 0, ty: 0 }; // for the camera, -1 to 1
      const hand = { x: 0, y: 0, dx: 0, dy: 0, known: false }; // where it is and how far it moved, in units

      function build() {
        flakes = snowfall(random(seed | 0), aspect, { flakes: count, size, calm })
          .map((item) => ({ ...item, ...REST, y: 0, seen: item.lap(clock, 0) }));
      }

      function resize() {
        const ratio = Math.min(devicePixelRatio || 1, 2);
        const w = Math.max(1, Math.round(canvas.clientWidth * ratio)), h = Math.max(1, Math.round(canvas.clientHeight * ratio));
        if (w === width && h === height) return;
        canvas.width = width = w; canvas.height = height = h;
        aspect = w / h;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, FORMAT, w, h, 0, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
        gl.bindFramebuffer(gl.FRAMEBUFFER, resolveFb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, drawFb);
        for (const [buffer, format, point] of [[colour, FORMAT, gl.COLOR_ATTACHMENT0], [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
          gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, buffer);
        }
        build();
      }

      function use({ p, u }) {
        gl.useProgram(p);
        gl.uniform1f(u.uTime, clock); gl.uniform1f(u.uAspect, aspect); gl.uniform1f(u.uDark, dark ? 1 : 0);
        gl.uniform2f(u.uRes, width, height); gl.uniform2f(u.uPtr, pointer.x * aspect, pointer.y);
        return u;
      }

      function fill() {
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
        gl.bindVertexArray(empty);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      /** Copy what is drawn so far into the texture the next layer refracts. */
      function resolve() {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawFb);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolveFb);
        gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.bindFramebuffer(gl.FRAMEBUFFER, drawFb);
      }

      /**
       * Where a flake is now. A moving pointer stirs the air: flakes near it take on
       * a little of its motion and spin, coast to a stop and fall on from there.
       */
      function place(item, step) {
        const { pos, rot } = item.at(clock, item.y), reach = (DEPTH - pos[2]) / DEPTH;
        const lap = item.lap(clock, item.y);
        if (lap !== item.seen) Object.assign(item, REST, { seen: lap }); // out of sight, past an edge

        const dx = pos[0] + item.x - hand.x * reach, dy = pos[1] - hand.y * reach, radius = 1.1 * size;
        const near = Math.exp(-(dx * dx + dy * dy) / (radius * radius));
        if (near > 0.01 && (hand.dx || hand.dy)) {
          item.vx += hand.dx * near * 0.13;
          item.vy += hand.dy * near * 0.13;
          item.spin = [
            item.spin[0] - hand.dy * near * 0.22 / size,
            item.spin[1] + hand.dx * near * 0.22 / size,
            item.spin[2] + (dx * hand.dy - dy * hand.dx) / radius * near * 0.25 / size,
          ];
        }
        item.x += item.vx * step;
        item.y += item.vy * step;
        const drag = Math.exp(-step * 1.8), rate = Math.hypot(...item.spin);
        item.vx *= drag;
        item.vy *= drag;
        if (rate > 0.002) {
          item.turn = multiply(rotation(item.spin, rate * step), item.turn);
          item.spin = item.spin.map((v) => v * Math.exp(-step * 1.3));
        }
        return { item, pos: [pos[0] + item.x, pos[1], pos[2]], rot: multiply(item.turn, rot) };
      }

      function draw(now) {
        resize();
        const step = Math.min(0.1, Math.max(0, (now - (last || now)) / 1000));
        last = now; age += step; clock += step;
        dark = isDark();
        const ease = 1 - Math.exp(-step * 9);
        pointer.x += (pointer.tx - pointer.x) * ease;
        pointer.y += (pointer.ty - pointer.y) * ease;

        gl.viewport(0, 0, width, height);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.bindFramebuffer(gl.FRAMEBUFFER, drawFb);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        let u = use(back);
        gl.uniform1f(u.uSeed, seed % 97);
        fill();
        resolve();

        const placed = flakes.map((item) => place(item, step)).sort((a, b) => a.pos[2] - b.pos[2]);
        const groups = 5, each = Math.ceil(placed.length / groups);
        hand.dx = hand.dy = 0;
        for (let g = 0; g < groups; g++) {
          if (g === 1 || g === 2) {
            gl.uniform1f(use(soften).uLod, g === 1 ? 1.2 : 0.6);
            fill();
          }
          gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
          gl.bindVertexArray(vao);
          u = use(flake);
          gl.uniform2f(u.uCam, -pointer.x * 0.055, -pointer.y * 0.04);
          for (const { item, pos, rot } of placed.slice(g * each, (g + 1) * each)) {
            gl.uniformMatrix3fv(u.uRot, false, rot);
            gl.uniform3fv(u.uPos, pos); gl.uniform3fv(u.uAxis, rot.slice(6)); gl.uniform3fv(u.uTint, item.tint);
            gl.uniform1f(u.uScale, item.scale);
            gl.uniform1f(u.uFade, mix(0.35, 1, Math.min(1, (pos[2] + 5) / 4)));
            gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 6);
          }
          resolve();
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        u = use(final);
        gl.uniform1f(u.uIn, Math.min(1, age / 0.7)); gl.uniform1f(u.uText, calm === 'start' ? TEXT_END * width / canvas.clientWidth : 0);
        fill();
      }

      const clamp = (v) => Math.max(-1, Math.min(1, v));
      const onMove = (e) => {
        const b = canvas.getBoundingClientRect();
        if (!b.height) return;
        const unit = b.height / 2, x = (e.clientX - b.left - b.width / 2) / unit, y = (b.top + unit - e.clientY) / unit;
        // The camera follows the pointer across the whole window.
        pointer.tx = clamp(x * unit / (b.width / 2));
        pointer.ty = clamp(y * unit / (innerHeight / 2));
        if (hand.known) {
          const limit = 1.5 * size; // per frame, for when the pointer jumps
          hand.dx = Math.max(-limit, Math.min(limit, hand.dx + x - hand.x));
          hand.dy = Math.max(-limit, Math.min(limit, hand.dy + y - hand.y));
        }
        Object.assign(hand, { x, y, known: true });
      };
      const onLeave = () => { hand.known = false; };
      addEventListener('pointermove', onMove);
      document.documentElement.addEventListener('pointerleave', onLeave);

      // Draw only while the canvas is on screen, and just once with reduced motion.
      const still = matchMedia('(prefers-reduced-motion: reduce)');
      let frame = 0, visible = false;
      const loop = (now) => {
        frame = visible ? requestAnimationFrame(loop) : 0;
        if (!canvas.clientWidth) return;
        if (still.matches) {
          if (age && dark === isDark() && canvas.clientWidth === shownWidth) return;
          age = 1;
        }
        shownWidth = canvas.clientWidth;
        draw(now);
      };
      let shownWidth = 0;
      const observer = new IntersectionObserver((entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        last = 0;
        if (visible) frame ||= requestAnimationFrame(loop);
      });
      observer.observe(canvas);

      function destroy() {
        visible = false;
        cancelAnimationFrame(frame);
        observer.disconnect();
        removeEventListener('pointermove', onMove);
        document.documentElement.removeEventListener('pointerleave', onLeave);
        canvas.remove();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      canvas.addEventListener('webglcontextlost', destroy, { once: true });

      return { canvas, destroy };
    }

    return start;
  })();

  // Running animations of the home page by name, while it is shown.
  const snows = new Map();

  /** The canvas behind a part of the page, which is just as usable without it. */
  function snowCanvas(name, options) {
    try {
      if (!snows.has(name)) snows.set(name, startSnow(options));
    } catch (e) {
      console.warn('[liteloader-home] background animation failed', e);
      snows.set(name, null);
    }
    return snows.get(name)?.canvas;
  }

  function stopSnow() {
    for (const snow of snows.values()) snow?.destroy();
    snows.clear();
  }

  // ----------------------------------------------------------------- page

  // The id of the plugin whose page is shown (ours is the home page), or null.
  let view = null;
  let info = null;
  let cleanup = null; // of the plugin page that is shown
  let settings = null; // of this plugin, until they were read
  let updates = {}; // plugin id -> newer version
  let loaderUpdate = null; // newer version of LiteLoaderCC itself
  let checking = false;
  let checkResult = ''; // of the last check the user asked for
  const updating = new Set(); // plugin ids

  const errorText = (e) => String((e && e.message) || e);
  const invoke = (method, ...args) => claudePlugins.invoke(PLUGIN_ID, method, ...args);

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

  const pluginInfo = (id) => info?.plugins.find((p) => p.id === id);
  const pluginName = (id) => pluginInfo(id)?.name || id;

  /** The icon a plugin declares in its plugin.json, or the puzzle piece. */
  function pluginIcon(id) {
    const own = pluginInfo(id)?.icon;
    if (!own) return icon('puzzle');
    if (!own.monochrome) return el('img', { class: 'llcc-plugin-image', src: own.url, alt: '' });
    // As a mask, the shape takes the text color and so follows the theme.
    const shape = el('span', { class: 'llcc-plugin-icon', 'aria-hidden': 'true' });
    shape.style.maskImage = `url("${own.url}")`;
    return shape;
  }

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

  // Escape closes an open drop-down only, not Claude's dialog around it as well.
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.activeElement?.closest('select.llcc-field:open')) {
      event.stopImmediatePropagation();
    }
  }, true);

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
    // Plugins look their texts up by this and may not know Japanese.
    lang: language() === 'ja' ? 'en' : language(),
    group,
    row,
    toggle,
    select,
    text,
    button(label, onClick, { primary = false } = {}) {
      const node = button(primary ? 'button llcc-primary' : 'button', async () => {
        if (node.hasAttribute('aria-busy')) return;
        node.setAttribute('aria-busy', 'true');
        await attempt(onClick);
        node.removeAttribute('aria-busy');
      }, label);
      return node;
    },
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

  /** Look for new versions. Without `force`, a recent answer is good enough. */
  async function checkUpdates(force) {
    if (checking) return;
    checking = true;
    if (force) {
      checkResult = '';
      redrawHome();
    }
    try {
      const result = await invoke('checkUpdates', force);
      updates = result.updates;
      loaderUpdate = result.loader;
      if (force) {
        const t = texts();
        if (result.failed) checkResult = t.checkFailed(result.failed);
        else if (Object.keys(updates).length === 0 && !loaderUpdate) checkResult = t.upToDate;
      }
    } catch (e) {
      if (force) showError(e);
      else claudePlugins.log(`update check failed: ${errorText(e)}`);
    }
    checking = false;
    redrawHome();
  }

  async function updatePlugin(id) {
    updating.add(id);
    redrawHome();
    if (await attempt(() => invoke('updatePlugin', id))) delete updates[id];
    updating.delete(id);
    await refresh();
    redrawHome();
  }

  function pluginStatus(t, p) {
    if (p.enabled === p.skipped || p.installed !== p.version) return status('wait', t.restart);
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
    let update = null;
    if (updating.has(p.id)) {
      update = button('button llcc-small', () => {}, t.updating);
      update.disabled = true;
    } else if (updates[p.id]) {
      update = button('button llcc-small llcc-primary', () => updatePlugin(p.id), t.update(updates[p.id]));
      update.dataset.key = `update ${p.id}`;
      update.setAttribute('aria-label', t.updateOf(p.name, updates[p.id]));
    }
    let power = null;
    if (p.id === PLUGIN_ID) { // the base of the others: disabling it would leave no way back
      power = status('off', t.required);
    } else {
      power = toggle(p.enabled, (enabled) => setEnabled(p.id, enabled));
      power.dataset.key = `enable ${p.id}`;
      power.setAttribute('aria-label', t.enable(p.name));
    }
    return box(p.enabled ? 'card llcc-plugin' : 'card llcc-plugin llcc-disabled',
      box('tile', pluginIcon(p.id)),
      box('body',
        box('plugin-head', box('name', p.name), span('version', `v${p.installed}`), pluginStatus(t, p)),
        p.description && box('muted', p.description),
        p.error && box('error', p.error)),
      box('actions', update, gear, power));
  }

  function pluginList(t) {
    const count = (test) => info.plugins.filter(test).length;
    const loaded = count((p) => p.loaded);
    const off = count((p) => p.skipped);
    const failed = info.plugins.length - loaded - off;
    const updatable = count((p) => updates[p.id]);
    const check = button('button llcc-small', () => checkUpdates(true), checking ? t.checking : t.checkUpdates);
    check.dataset.key = 'check';
    check.disabled = checking;
    return el('section', { class: 'llcc-plugins' },
      snowCanvas('plugins', { flakes: 32, size: 0.42 }),
      box('plugins-head',
        box('tile llcc-brand', icon('puzzle')),
        box('body', el('h3', {}, t.plugins), box('hint', checkResult || t.pluginsHint)),
        box('counts',
          loaded && status('ok', t.loadedCount(loaded)),
          off && status('off', t.disabledCount(off)),
          failed && status('bad', t.failedCount(failed)),
          updatable && status('wait', t.updateCount(updatable))),
        check),
      ...info.plugins.map((p) => pluginRow(t, p)));
  }

  const fileCard = (name, label, file, method) => button('card llcc-file',
    () => attempt(() => invoke(method)),
    span('tile', icon(name)),
    span('body', span('name', label), span('path', file)),
    icon('open'));

  async function setSetting(patch) {
    settings = await claudePlugins.setSettings(PLUGIN_ID, patch);
  }

  let loginSection = null; // kept while the page is redrawn, with what is being typed
  const loginSettings = (t) => group(t.loginPage,
    row({ title: t.loginNotice, description: t.loginNoticeHint },
      toggle(settings.loginNotice !== false, (loginNotice) => setSetting({ loginNotice }))),
    row({ title: t.loginText, description: t.loginTextHint },
      text({ value: settings.loginText, placeholder: t.loginDefault, maxLength: 80 },
        (value) => setSetting({ loginText: value.trim() || undefined }))),
    row({ title: t.loginBackground, description: t.loginBackgroundHint },
      toggle(settings.loginBackground !== false, (loginBackground) => setSetting({ loginBackground }))));

  function claudeCodeSettings(t) {
    const { file, switches, error } = info.claudeCode;
    const rows = Object.entries(t.claudeCodeSwitches).map(([name, [title, description]]) => {
      if (!switches) return null;
      const control = toggle(switches[name], async (on) => {
        await Promise.all([
          invoke('setClaudeCode', name, on),
          new Promise((resolve) => { setTimeout(resolve, SWITCH_TIME); }),
        ]);
        await refresh();
      });
      control.dataset.key = `claude-code ${name}`;
      return row({ title, description }, control);
    });
    return el('section', {},
      box('section-head', el('h3', {}, t.claudeCode), box('hint', t.claudeCodeHint(file))),
      box('card llcc-group', ...(switches ? rows : [box('row', box('error', error))])));
  }

  /** Shown for a new LiteLoaderCC, the only way to learn of new built-in plugins. */
  function loaderCard(t) {
    const download = button('button llcc-primary', () => attempt(() => invoke('openDownload')), t.download, icon('open', 16));
    download.dataset.key = 'download';
    const card = box('card llcc-loader-update',
      box('tile llcc-brand', icon('restart')),
      box('body', box('name', t.loaderUpdate(loaderUpdate)), box('hint', t.loaderUpdateHint(info.version))),
      download);
    card.setAttribute('role', 'status');
    return card;
  }

  function redrawHome() {
    if (view === PLUGIN_ID) renderHome();
  }

  function renderHome() {
    const t = texts();
    if (!info) {
      content.replaceChildren(box('muted', t.loading));
      return;
    }
    const active = content.contains(document.activeElement) ? document.activeElement : null;
    const focused = active?.dataset.key;
    content.replaceChildren(...[
      box('card llcc-hero', snowCanvas('hero'),
        box('logo', icon('plug', 28)),
        box('body',
          box('title', el('h2', {}, TITLE), span('version', `v${info.version}`)),
          box('muted', t.about)),
        button('button', () => attempt(() => invoke('openRepository')), githubIcon(), 'GitHub')),
      loaderUpdate && loaderCard(t),
      section(t.runtime, box('stats',
        stat('claude', 'Claude', info.claude),
        stat('electron', 'Electron', info.electron),
        stat('chromium', 'Chromium', info.chrome),
        stat('node', 'Node.js', info.node))),
      pluginList(t),
      settings && (loginSection ||= loginSettings(t)),
      claudeCodeSettings(t),
      section(t.files, box('grid',
        fileCard('folder', t.pluginHome, info.pluginHome, 'openPluginHome'),
        fileCard('file', t.logFile, info.logFile, 'openLogFile'))),
    ].filter(Boolean));
    if (focused) focusKey(focused);
    else if (active?.isConnected) active.focus({ preventScroll: true });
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
    stopSnow();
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
      checkResult = '';
      loginSection = null;
      renderHome();
      refresh();
      checkUpdates(false);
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
    const key = JSON.stringify(pages.map(([id, name]) => [id, name, pluginInfo(id)?.icon?.url.length]));
    if (key !== subRowsKey) {
      subRowsKey = key;
      subRows = new Map(pages.map(([id, name]) => {
        const entry = el('button', { type: 'button' }, pluginIcon(id), navLabel(name));
        entry.addEventListener('click', () => show(id));
        return [id, entry];
      }));
      subList.replaceChildren(...[...subRows.values()].map((entry) => el('li', {}, entry)));
    }
    chevron.hidden = IN_WINDOW || pages.length === 0; // the window has room for all rows
    subList.hidden = !(IN_WINDOW || unfolded) || pages.length === 0;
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

  // The fine grain of frosted glass.
  const GRAIN = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">'
    + '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/>'
    + '<feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  .3 .3 0 0 -.23"/></filter>'
    + '<rect width="160" height="160" filter="url(#n)"/></svg>')}")`;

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
      min-width: 0; max-width: 100%; overflow-wrap: anywhere;
      font-size: 14px; line-height: 20px; color: var(--cds-text-primary);
      /* Claude sets the weight as a font axis, which would win over font-weight. */
      font-weight: 360; font-variation-settings: "GRAD" var(--cds-font-grad, 0);
    }
    .llcc-page :is(h2, h3) { margin: 0; font-weight: 600; }
    .llcc-page button { font: inherit; color: inherit; text-align: start; }
    /* Claude's desktop layout gives all buttons the arrow, with a stronger selector. */
    .llcc-page :is(button, select) { cursor: pointer !important; }
    .llcc-page :is(button:disabled, button[aria-busy]) { cursor: default !important; }
    .llcc-page button:focus-visible { outline: 2px solid var(--cds-fill-accent); outline-offset: 2px; }

    .llcc-card {
      display: flex; min-width: 0; max-width: 100%; box-sizing: border-box; padding: 14px;
      border: 1px solid var(--cds-border-line); border-radius: 12px;
      background: var(--cds-fill-card, var(--cds-alpha-1));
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
    .llcc-plugin-icon {
      display: block; flex: none; width: 20px; height: 20px; background: currentColor;
      mask: center / contain no-repeat; forced-color-adjust: none;
    }
    .llcc-plugin-image { display: block; flex: none; width: 20px; height: 20px; border-radius: 4px; object-fit: cover; }
    .llcc-tile > .llcc-plugin-image { width: 100%; height: 100%; border-radius: inherit; }

    .llcc-hero {
      position: relative; isolation: isolate; overflow: hidden;
      align-items: center; gap: 16px; padding: 20px;
    }
    :is(.llcc-hero, .llcc-plugins) > canvas { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%; }
    :is(.llcc-hero, .llcc-plugins-head) .llcc-button {
      background: color-mix(in srgb, var(--cds-surface-2) 55%, transparent);
      box-shadow: inset 0 0 0 1px var(--cds-border-line); backdrop-filter: blur(12px);
    }
    :is(.llcc-hero, .llcc-plugins-head) .llcc-button:hover { background: color-mix(in srgb, var(--cds-surface-2) 85%, transparent); }
    .llcc-loader-update {
      flex-wrap: wrap; align-items: center; gap: 12px 14px; padding: 14px 16px;
      border-color: color-mix(in srgb, var(--cds-fill-brand) 45%, transparent);
      background: color-mix(in srgb, var(--cds-fill-brand) 9%, transparent);
    }
    .llcc-loader-update .llcc-body { flex-basis: 200px; gap: 0; }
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
      transition: background-color .15s, box-shadow .15s, transform .1s, opacity .15s;
    }
    .llcc-button:hover { background: color-mix(in srgb, currentColor 28%, transparent); box-shadow: var(--cds-shadow-sm); }
    .llcc-button:active { transform: scale(.96); box-shadow: none; }
    .llcc-button:is(:disabled, [aria-busy]) { opacity: .6; transform: none; box-shadow: none; }
    @media (prefers-reduced-motion: reduce) { .llcc-button { transition: none; } }
    .llcc-small { padding: 4px 10px; font-size: 13px; }
    .llcc-page .llcc-primary { color: #fff; background: var(--cds-fill-brand); }
    .llcc-page .llcc-primary:hover { background: var(--cds-fill-brand-hover); }

    .llcc-slot:empty { display: none; }
    .llcc-content { display: flex; flex-direction: column; gap: 28px; min-width: 0; }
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
      position: relative; isolation: isolate; overflow: hidden;
      display: flex; flex-direction: column; gap: 10px; padding: 18px;
      border: 1px solid var(--cds-border-line); border-radius: 16px;
      background: var(--cds-fill-card, var(--cds-alpha-1));
    }
    .llcc-plugins-head { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 8px; }
    .llcc-plugins-head h3 { font-size: 18px; line-height: 24px; }
    .llcc-plugins-head .llcc-body { flex-basis: 200px; gap: 0; }
    .llcc-brand { color: #fff; background: var(--cds-fill-brand); }
    .llcc-hint { font-size: 12px; line-height: 18px; }
    .llcc-counts { display: flex; flex-wrap: wrap; gap: 6px; }
    .llcc-counts .llcc-status { background: color-mix(in srgb, currentColor 14%, var(--cds-surface-2)); }
    .llcc-plugin {
      align-items: center; gap: 14px; padding: 16px; background: var(--cds-surface-2);
      transition: background-color .15s;
    }
    .llcc-plugin .llcc-name { font-size: 16px; line-height: 22px; font-weight: 600; }
    .llcc-plugin .llcc-tile { width: 40px; height: 40px; border-radius: 12px; background: var(--cds-alpha-2); }
    /* Frosted glass over the marks, unless the system asks for solid cards. */
    @media (prefers-reduced-transparency: no-preference) and (forced-colors: none) {
      .llcc-plugins > canvas ~ .llcc-plugin {
        background: color-mix(in srgb, var(--cds-surface-2) 58%, transparent);
        backdrop-filter: blur(16px);
      }
      .llcc-plugins > canvas ~ .llcc-plugin:hover {
        background: color-mix(in srgb, var(--cds-surface-2) 70%, transparent);
      }
    }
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
    .llcc-switch[aria-checked="true"] { background: var(--cds-fill-brand-hover); }
    .llcc-switch[aria-checked="true"]::before { transform: translateX(16px); }

    .llcc-page-head { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
    .llcc-back {
      display: flex; align-items: center; gap: 4px; margin-inline-start: -6px; padding: 4px 10px 4px 4px;
      border: 0; border-radius: 8px; background: none;
    }
    .llcc-page .llcc-back { color: var(--cds-text-secondary); }
    .llcc-back:hover { background: var(--cds-fill-ghost-hover); }
    .llcc-group { flex-direction: column; padding: 0 16px; }
    .llcc-row { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 12px 24px; min-width: 0; padding: 14px 0; }
    .llcc-row + .llcc-row { border-top: 1px solid var(--cds-border-line); }
    .llcc-row .llcc-body { flex: 1 1 280px; gap: 2px; min-width: 0; }
    .llcc-row .llcc-muted { white-space: pre-line; overflow-wrap: anywhere; }
    .llcc-row > :not(.llcc-body) { min-width: 0; max-width: 100%; margin-inline-start: auto; }
    .llcc-field {
      box-sizing: border-box; width: 260px; min-width: 0; max-width: 100%; height: 32px; padding: 0 10px;
      border: 1px solid var(--cds-border); border-radius: 8px;
      background: var(--cds-fill-field); color: inherit; font: inherit;
    }
    select.llcc-field { width: auto; }
    .llcc-field option { background: var(--cds-surface-2); }
    /* The list of a drop-down, drawn like Claude's menus instead of the system's. */
    @supports (appearance: base-select) {
      select.llcc-field, select.llcc-field::picker(select) { appearance: base-select; }
      select.llcc-field {
        display: inline-flex; align-items: center; gap: 8px; cursor: pointer;
        transition: background-color .15s, border-color .15s;
      }
      select.llcc-field:is(:hover, :open) { border-color: var(--cds-border-strong); }
      select.llcc-field::picker-icon {
        content: ""; flex: none; width: 6px; height: 6px; margin: -3px 2px 0 auto;
        border: solid var(--cds-text-secondary); border-width: 0 1.5px 1.5px 0;
        transform: rotate(45deg); transition: transform .15s;
      }
      select.llcc-field:open::picker-icon { transform: translateY(3px) rotate(225deg); }
      select.llcc-field::picker(select) {
        margin: 4px 0; padding: 4px; scrollbar-width: thin;
        border: 1px solid var(--cds-border-line); border-radius: 12px;
        background: var(--cds-surface-2); color: var(--cds-text-primary);
        box-shadow: 0 8px 24px rgb(0 0 0 / .16), 0 2px 6px rgb(0 0 0 / .08);
        opacity: 0; transform: translateY(-4px);
        transition: opacity .12s, transform .12s, overlay .12s allow-discrete, display .12s allow-discrete;
      }
      select.llcc-field:open::picker(select) { opacity: 1; transform: none; }
      @starting-style {
        select.llcc-field:open::picker(select) { opacity: 0; transform: translateY(-4px); }
      }
      .llcc-field option {
        display: flex; align-items: center; gap: 16px; min-height: 32px; padding: 0 8px;
        border-radius: 8px; background: none; cursor: pointer;
        outline: 1px solid transparent; outline-offset: -1px; /* visible in high contrast */
      }
      /* One highlight at a time: the pointer wins over the keyboard. */
      .llcc-field option:hover, .llcc-field:not(:has(option:hover)) option:focus-visible {
        background: var(--cds-fill-ghost-hover);
      }
      .llcc-field option:checked { font-weight: 500; }
      .llcc-field option::checkmark {
        content: ""; order: 1; flex: none; width: 5px; height: 9px; margin: -3px 3px 0 auto;
        border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg);
      }
      @media (prefers-reduced-motion: reduce) {
        select.llcc-field, select.llcc-field::picker-icon, select.llcc-field::picker(select) { transition: none; }
      }
    }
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

    /* Between Claude's own sign-in options, as large as them but in its brand colour.
       The login page has other theme variables, so this only uses its text colour. */
    .llcc-login-entry {
      box-sizing: border-box; flex: none; position: relative;
      display: flex; align-items: center; justify-content: center; gap: 8px;
      width: 100%; min-height: 40px; padding: 8px 40px;
      border: 1px solid color-mix(in srgb, #d97757 60%, transparent); border-radius: 10px;
      background: color-mix(in srgb, #d97757 16%, transparent);
      color: inherit; font: inherit; font-size: 15px; font-weight: 500; line-height: 22px;
      text-shadow: none; cursor: pointer; transition: background-color .15s, border-color .15s;
    }
    .llcc-login-entry:hover { border-color: #d97757; background: color-mix(in srgb, #d97757 28%, transparent); }
    .llcc-login-entry:active { background: color-mix(in srgb, #d97757 36%, transparent); }
    .llcc-login-entry:focus-visible { outline: 2px solid #257de0; outline-offset: 2px; }
    .llcc-login-entry svg { flex: none; color: #d97757; }
    .llcc-login-entry svg:last-child { position: absolute; inset-inline-end: 14px; }

    .llcc-login-notice {
      display: flex; align-items: center; justify-content: center; gap: 8px; margin-bottom: 12px;
      font-size: 13px; line-height: 20px; pointer-events: none;
    }
    .llcc-login-notice::before { content: ""; flex: none; width: 8px; height: 8px; border-radius: 50%; background: #2e9e5b; }
    .llcc-login-notice.llcc-login-floating { position: fixed; z-index: 10; inset: auto 0 16px; margin: 0; }
    /* The page paints plain colours on the body and on each of its screens. */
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

    .llcc-file .llcc-name { font-weight: 600; }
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

  // ----------------------------------------------------------- login page

  const loginEntry = button('login-entry', async () => {
    try {
      await invoke('openPanel');
    } catch (e) {
      claudePlugins.log(`plugin panel failed to open: ${errorText(e)}`);
    }
  });

  const MIN_OPTION_WIDTH = 180;
  const MIN_OPTION_HEIGHT = 30;
  const OPTION_GAP = 12;
  // Without a recognizable button, wait this long before using the page bottom.
  const NOTICE_DELAY = 2000;

  const loginNotice = box('login-notice');
  let noticeTimer = 0;
  let noticeDue = false;
  let loginSnow = null;
  let loginSnowFailed = false;

  // The page keeps the screens of its other steps around, hidden.
  const isShown = (node) => node.checkVisibility({ visibilityProperty: true });
  const isOurs = (node) => node === loginEntry || node === loginNotice;
  const firstShown = (selector, test = isShown) => [...document.querySelectorAll(selector)]
    .find((node) => !isOurs(node) && test(node));

  function isSignInOption(node) {
    const { width, height } = node.getBoundingClientRect();
    return width >= MIN_OPTION_WIDTH && height >= MIN_OPTION_HEIGHT && isShown(node);
  }

  /** Where the sign-in options are: the notice goes before `first`, the entry after `last`. */
  function findLoginOptions() {
    const google = firstShown('[data-testid="login-with-google"]');
    const email = firstShown('[data-testid="email"], input[type="email"]');
    if (google && email) {
      // The part of the form with the Google button that ends before the email field.
      let part = google;
      while (!part.parentElement.contains(email)) part = part.parentElement;
      return { first: part, last: part };
    }
    // The other steps of claude.ai's form: around the list of known accounts,
    // and nowhere once a sign-in has begun.
    if (document.querySelector('claude-sign-in')) {
      const step = firstShown('claude-sign-in :is([data-step="chooser"], [data-step="email"])');
      const parts = step ? [...step.children].filter((node) => !isOurs(node)) : [];
      return parts.length ? { first: parts[0], last: parts.at(-1) } : null;
    }
    // The bundled page: around the first large button, outside its own wrappers.
    let part = google || firstShown('main button', isSignInOption) || firstShown('button', isSignInOption);
    if (!part) return null;
    const { height } = part.getBoundingClientRect();
    while (part.parentElement !== document.body
      && part.parentElement.getBoundingClientRect().height <= height + 4) part = part.parentElement;
    return { first: part, last: part };
  }

  function placeLoginBackground() {
    if (loginSnow?.canvas.isConnected || loginSnowFailed) return;
    removeLoginBackground();
    try {
      loginSnow = startSnow({ flakes: 44, size: 0.34, calm: 'centre' });
    } catch (e) {
      claudePlugins.log(`login background failed: ${errorText(e)}`);
    }
    loginSnowFailed = !loginSnow;
    if (!loginSnow) return;
    loginSnow.canvas.id = SNOW_ID;
    document.body.append(loginSnow.canvas);
  }

  function removeLoginBackground() {
    loginSnow?.destroy();
    loginSnow = null;
  }

  function placeLoginNotice(options) {
    if (!options && !document.querySelector('claude-sign-in')) {
      noticeTimer ||= setTimeout(() => {
        noticeDue = true;
        schedule();
      }, NOTICE_DELAY);
    }
    const floating = !options && noticeDue && !document.querySelector('claude-sign-in');
    if (!options && !floating) {
      loginNotice.remove();
      return;
    }
    // Already in place: return, or our own insertion would retrigger this.
    if (floating ? loginNotice.parentElement === document.body : loginNotice.nextElementSibling === options.first) return;
    loginNotice.textContent = settings.loginText?.trim() || texts().loginDefault;
    loginNotice.classList.toggle('llcc-login-floating', floating);
    if (floating) document.body.append(loginNotice);
    else options.first.before(loginNotice);
  }

  function placeLoginEntry(options) {
    if (!options) {
      loginEntry.remove();
      return;
    }
    const { last } = options;
    if (last.nextElementSibling === loginEntry) return;
    loginEntry.replaceChildren(icon('plug', 20), span('login-label', texts().openPanel), icon('open', 18));
    loginEntry.style.margin = '';
    last.after(loginEntry);
    // Most forms space their children themselves.
    const { top, bottom } = loginEntry.getBoundingClientRect();
    if (top - last.getBoundingClientRect().bottom < OPTION_GAP / 2) loginEntry.style.marginTop = `${OPTION_GAP}px`;
    const next = loginEntry.nextElementSibling;
    if (next && isShown(next) && next.getBoundingClientRect().top - bottom < OPTION_GAP / 2) {
      loginEntry.style.marginBottom = `${OPTION_GAP}px`;
    }
  }

  function placeOnLoginPage() {
    if (!onLoginPage()) {
      clearTimeout(noticeTimer);
      noticeTimer = 0;
      noticeDue = false;
      loginSnowFailed = false;
      loginNotice.remove();
      loginEntry.remove();
      removeLoginBackground();
      return;
    }
    // Leave the markup alone until the page has loaded and React has taken over.
    if (!settings || document.readyState !== 'complete') return;
    if (settings.loginBackground !== false) placeLoginBackground();
    const options = findLoginOptions();
    if (settings.loginNotice !== false) placeLoginNotice(options);
    placeLoginEntry(options);
  }

  // ------------------------------------------------------------ placement

  let frame = 0;

  function place() {
    frame = 0;
    if (IN_WINDOW) {
      placeRows();
      return;
    }
    placeOnLoginPage();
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

  claudePlugins.getSettings(PLUGIN_ID).catch((e) => {
    claudePlugins.log(`using the default settings: ${errorText(e)}`);
    return {};
  }).then((stored) => {
    settings = stored;
    redrawHome();
    schedule();
  });

  if (IN_WINDOW) {
    // All plugins have registered their pages by then.
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.lang = language();
      document.body.append(el('nav', { 'aria-label': TITLE }, navEntry), panel);
      show(PLUGIN_ID);
    });
    return;
  }

  new MutationObserver(schedule).observe(document, { childList: true, subtree: true });
  window.addEventListener('load', schedule);

  // The login page switches between its steps with attributes only.
  const loginObserver = new MutationObserver(schedule);
  function watchLoginPage() {
    loginObserver.disconnect();
    if (onLoginPage()) {
      loginObserver.observe(document, {
        subtree: true, attributeFilter: ['class', 'hidden', 'inert', 'data-active'],
      });
    }
    schedule();
  }
  navigation.addEventListener('currententrychange', watchLoginPage);
  watchLoginPage();
})();
