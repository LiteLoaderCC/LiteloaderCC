# H1 渲染进程 preload 注入方案

**证据约定**：`B/` = `resources/app/.vite/build/`，`MAIN` = `B/index.chunk-e1eazldm.js`。代码已压缩，行号只能定位到段，请配合符号名检索。【代码】= 本次读到；【知识】= Electron 知识，未在本机验证；【未知】= 未确认。全程只读，未做运行时测试。

## 1. 结论

1. 在 `app.once('ready')` 中调用 `session.defaultSession.registerPreloadScript({type:'frame', id, filePath})`，监听器必须在 `require launcher.js` 之前挂上。
2. 默认只注入 defaultSession。自定义分区多用于隔离，按需放行。
3. 不会覆盖应用 preload。session 级脚本先执行，`webPreferences.preload` 后执行【知识】。
4. 不要用 `eval` / `new Function` 执行插件。改用 `webFrame.executeJavaScript`（主世界）或 `executeJavaScriptInIsolatedWorld`（独立世界）。

## 2. API 对比【知识】

| API | 作用 | 限制 |
|---|---|---|
| `registerPreloadScript` | 追加注册，返回 id，可注销 | 按 session 生效；需绝对路径；重复 id 会抛错 |
| `setPreloads` | 旧接口，整体替换列表 | 已弃用，会冲掉他人注册；45 中是否保留【未知】，不要用 |
| `session-created` | 发现新 session，回调首参就是 session | 只是时机，需配合注册；会命中隔离分区 |
| `web-contents-created` | 发现新 webContents | 不能直接设 preload；适合诊断或兜底 |

- ready 前访问 `session.defaultSession` 会抛错。
- 注册只影响之后加载的文档。已打开的页面需 reload。

## 3. 应用现状

**Session**
- 主视图由 `eHe` 创建 `WebContentsView`，传入 `{...JBu(),...k1n(),...Gjs(),...ie}`。`JBu`、`k1n`、`Gjs` 和 `eHe` 都没有 partition（MAIN:7），因此应为 defaultSession。`ie` 的完整内容未读到，由下方日志确认。
- 页内查找（MAIN:7 `FLn`）、3P 配置（MAIN:7）、设备码窗口（B/index.chunk-gc60cs95.js:1）的可见配置也没有 partition。
- 使用独立分区的例子：
  - `cu-overlay`：B/index.chunk-bp13s7xe.js:8
  - `artifact-app-dialog`：B/index.chunk-emlxc5i1.js:1
  - `artifact-app-icon-draw`：B/index.chunk-igdf5r2h.js:1
  - 静默授权：B/index.chunk-ksx5tilt.js:1
  - 网页预览：B/index.chunk-c39e8nss.js:3

**已有的 preload 注册**
- Sentry 在 `app.once("ready")` 中对 defaultSession 调用 `kE`。它优先用 `registerPreloadScript`；仅在该 API 不存在时才 `setPreloads([t,...原列表])`，也会保留原列表（B/index.pre.js:1）。其 `preload/default.js` 是否存在【未知】，缺失时只打日志。
- 扩展模块只注册 `service-worker` 类型，且只注销自己的 id（B/index.chunk-lom3h5v9.js:1）。
- 检索未见其他 `setPreloads` 调用。

**执行顺序**：我们的脚本 → Sentry（若注册）→ mainView.js。我们先挂 ready 监听，所以排在 Sentry 前。各 preload 共用隔离世界的全局对象，因此代码要包 IIFE，也不要改原型。暴露名用 `claudePlugins`，避开应用的 `claude.*`。

**子框架**：主视图开启了 `nodeIntegrationInSubFrames`（MAIN:7 `qBu=!0`），我们的 preload 也会在 iframe 中运行，必须自行拦截。应用自己也做了顶层框架检查（B/mainView.js:1 `At`）。

## 4. 沙箱 preload 能力

| 能力 | 可用性 | 写法 |
|---|---|---|
| `require('electron')` | 可用，仅渲染端子集 | `fs`、`path`、相对路径不可 require，preload 须为单文件 |
| `contextBridge` | 可用（B/mainView.js:1 已用） | 只暴露窄接口，不暴露 `ipcRenderer` |
| `webFrame` | 可用（同上 `At`） | 用于执行脚本 |
| `sendSync` | 可用，但阻塞渲染 | 只在启动时调用一次；主进程先注册处理器，且所有分支都设 `returnValue` |
| `process.isMainFrame` | 预计可用，但沙箱文档子集未列出【知识】 | 改用 `window.top === window` |
| `eval` / `new Function` | 受页面 CSP 影响 | 不用 |
| `document` | 可用，但 `documentElement` 可能为 null | DOM 操作等 `DOMContentLoaded` |

## 5. 执行插件文本

- **eval**：隔离世界未单独设置 CSP 时沿用页面策略【知识】。应用 CSP 的 script-src 附加项只有 `'wasm-unsafe-eval'`（MAIN:7 `rZt`），它不允许 JS eval。远程页面的 CSP 由服务端决定。所以 eval 预计失败。
- **script 标签**：内联脚本同样受 CSP 限制，不推荐。
- **`webFrame.executeJavaScript`**：由宿主直接执行，不受内联脚本限制【知识】。插件能访问页面 JS，页面也能篡改插件环境。适合改 UI，作为默认方案。
- **`executeJavaScriptInIsolatedWorld`**：与页面 JS 隔离但共享 DOM。world id 用 1000 以上，避开 Electron 的 999。API 用 `contextBridge.exposeInIsolatedWorld` 提供。

不建议为绕过限制而删除或放宽应用 CSP。

## 6. 代码片段

**主进程**（在 launcher 之前 require 并调用）

```js
'use strict';
const path = require('path');
const { app, session, ipcMain } = require('electron');
const ID = 'claude-plugin-host';
const CHANNEL = 'claude-plugins:bootstrap';
const ORIGINS = new Set(['app://localhost', 'https://claude.ai']);

function originOf(url) {
  // 自定义协议的 URL.origin 在 Node 中为 "null"，故手工拼接
  try { const u = new URL(url); return `${u.protocol}//${u.host}`; }
  catch { return ''; }
}

function install({ log, getScripts, acceptSession = () => false }) {
  const filePath = path.join(__dirname, 'runtime-preload.cjs');
  const seen = new WeakSet();
  const register = (ses, why) => {
    if (seen.has(ses)) return;
    try {
      ses.registerPreloadScript({ type: 'frame', id: ID, filePath });
      seen.add(ses);
      log(`preload registered: ${why}`);
    } catch (e) { log(`preload failed: ${why}: ${e.stack}`); }
  };

  ipcMain.on(CHANNEL, (event) => {
    let result = { ok: false, scripts: [] };
    try {
      const f = event.senderFrame;
      if (f && f.parent === null && ORIGINS.has(originOf(f.url))) {
        result = { ok: true, scripts: getScripts() }; // [{id, code}]
      }
    } catch (e) { log(`bootstrap failed: ${e.stack}`); }
    event.returnValue = result;
  });

  app.on('session-created', (ses) => {
    try { if (acceptSession(ses)) register(ses, 'custom'); }
    catch (e) { log(`acceptSession failed: ${e.stack}`); }
  });
  app.once('ready', () => register(session.defaultSession, 'default'));
  app.on('web-contents-created', (_e, wc) => {
    try {
      log(`wc=${wc.id} type=${wc.getType()} default=${wc.session === session.defaultSession}`);
    } catch (e) { log(`wc inspect failed: ${e.message}`); }
  });
}
module.exports = { install };
```

**runtime-preload.cjs**

```js
'use strict';
(() => {
  if (window.top !== window) return;
  const { contextBridge, ipcRenderer, webFrame } = require('electron');
  let boot;
  try { boot = ipcRenderer.sendSync('claude-plugins:bootstrap'); }
  catch (e) { console.error('[plugins] bootstrap', e); return; }
  if (!boot || !boot.ok) return;

  contextBridge.exposeInMainWorld('claudePlugins', {
    version: '0.1.0',
    list: () => boot.scripts.map((s) => s.id),
  });

  const run = () => {
    for (const { id, code } of boot.scripts) {
      const src = `(() => { try {\n${code}\n} catch (e) {` +
        ` console.error('[plugin]', ${JSON.stringify(id)}, e); } })();` +
        `\n//# sourceURL=claude-plugin-${encodeURIComponent(id)}.js`;
      webFrame.executeJavaScript(src)
        .catch((e) => console.error('[plugins]', id, e));
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
  } else run();
})();
```

`file://` 本地窗口（如 Buddy）不在来源白名单内。如需支持，应按具体文件路径放行。

## 7. 风险与未知点

- **远程页面可见**：`window.claudePlugins` 对页面脚本同样可见。文件、命令类能力不要直接暴露，主进程须逐项校验 `senderFrame`。
- **来源**：`ORIGINS` 是候选值。M4 报告称 3P 模式为 `app://localhost`，另一模式推断为 claude.ai，请以实际 URL 为准。
- **about:blank 弹窗**：会被来源校验拒绝，属预期。
- **启动阻塞**：`getScripts()` 应返回内存缓存，不要在同步 IPC 中扫描磁盘。
- **SPA 路由**：页内跳转不会重跑 preload，插件需自行监听 DOM 变化。

**首次运行验收**
1. 日志出现 `preload registered: default`，且早于主视图的 `wc=` 行。
2. 主视图为 `default=true`。
3. DevTools 中 `window.claudePlugins.list()` 有返回，应用原有功能正常。
4. iframe 内没有 `claudePlugins`。
5. 演示插件在当前 CSP 下成功执行。
