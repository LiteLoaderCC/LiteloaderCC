# M2 架构地图与关键文件盘点（@ant/desktop 19.39161.4）

**约定**：`B/` = `app/.vite/build/`；`MAIN` = `B/index.chunk-e1eazldm.js`。代码已压缩，单行极长，行号只能粗定位，需配合所列符号 grep。未标注者为观察。

## 1. 目录构成

| 目录 | 内容 |
|---|---|
| `app/.vite/build` | 主进程、preload、工具进程产物。grep 共扫描 1236 个 .js，其中 `index*.js` 1200 个，另有 10 个 worker/runtime 子目录 |
| `app/.vite/renderer` | 8 个本地页面：about、buddy、config_template、file_viewer、find_in_page、local_exec_consent、main_window、quick_window |
| `app/compile-cache` | V8 字节码缓存 `*.x64.jsc`：根下 5 个，其余在 `launch-chunks/`。launcher 将其作为 `cachedData` 传入 `vm.Script`（`B/launcher.js:2`） |
| `app/node_modules` | 仅 `@ant/claude-native`（15.4 MB `.node`）、`agent-base`、`node-pty`、`ws` |
| `app/resources` | artifact-libs、bundled-skills、frame、i18n、github-mcp（exe 26.5 MB）、office365-mcp（mjs、dll、node）、`umber-finch.bin`（用途未知） |

- `app/package.json:23-32` 声明的 chrome-mcp、computer-use-mcp、imagine-server、https-proxy-agent 不在 node_modules 中。【推断】已打包进 chunk；claude-swift 应为 macOS 专用。
- 构建提交为 `bdcc3412…`（`B/build-stamp.json:1`）。

## 2. 启动链

```
package.json:14  main = .vite/build/launcher.js
 └ launcher.js:2   为 managedConfigSchemas.js、index.pre.js 安装一次性 .js 加载钩子
                   （打包态使用字节码缓存），再 require("./index.pre.js")
    └ index.pre.js:1  require("./managedConfigSchemas.js")；早期初始化；
                      末尾 Kne() → require("./index.js")
       └ index.js:1   → index.chunk-f5nm5rfn.js（打包器运行时）
                      → index.chunk-e1eazldm.js（主进程主体，9.07 MB）
          ├ BrowserWindow / WebContentsView + preload
          ├ utilityProcess.fork（MAIN:7，包装函数 R2i）
          └ 按需 require 其他 index.chunk-*
```

- launcher 确为启动垫片，业务逻辑不在其中。
- `index.js` 加载后，`Kne()` 还会读取 `launch-chunks.json` 并逐项 require（`B/index.pre.js:1`，常量 `T6`）。该 JSON 内容未读。
- `index.pre.js:1` 含 `requestSingleInstanceLock` 调用，以及带 `bypassCSP` 的 scheme 注册，后者从上下文看属 Sentry IPC【推断】。
- 应用自身 scheme 在 `MAIN:7` 的 `Bju()` 中注册（`zju` 列表未展开）。

## 3. 分类

### 3.1 主进程
- **入口**：launcher、index.pre、managedConfigSchemas、index、MAIN。
- **IPC 框架**：`MAIN:1` 用 `e.ipc.handle/on` 按 webContents 注册，含来源、参数、返回值三类校验及对应报错。`B/index.chunk-ikp0o06d.js:1` 的 WindowManager 也有来源校验。
- **全局 `ipcMain.on`**：命中 `index.pre.js:1`（Sentry）和 `B/index.chunk-lom3h5v9.js:1`（扩展宿主）。压缩别名可能造成漏检。

### 3.2 preload 与加载方

| preload | 加载方 | 暴露面或备注 |
|---|---|---|
| mainView.js | `MAIN:7`（`JBu`）、`index.chunk-gc60cs95.js:1` | 多个命名空间，另有 `buddyBle`、`desktopEarlyKeys`（:1, :55, :57, :58） |
| mainWindow.js | `MAIN:7`（`L6n`） | DesktopIntl、MainWindowTitleBar |
| quickWindow.js / aboutWindow.js / findInPage.js | `MAIN:7` | 各窗口 API，另暴露 `process` 替代对象 |
| designWindow.js | `MAIN:7` | `omeletteDesktopPdf`，有来源条件 |
| coworkArtifact.js | `MAIN:7`（`Rbl`） | `cowork.callMcpTool/askClaude/runScheduledTask` |
| artifactShell.js / claudePagePreview.js | `MAIN:7` | Artifact 容器与预览 |
| artifactAppWindow.js | `index.chunk-igdf5r2h.js:1` | `claudeDesktopArtifactPane` |
| localExecConsent.js | `index.chunk-h0n87v2i.js:1` | 本地执行授权 |
| computerUseTeach.js | `index.chunk-obg6z3zs.js:1` | HUD |
| computerUseWatchRecord.js / watchRecordChooser.js | `index.chunk-dxqnj2zt.js:1` | 录制 |
| configTemplateWindow.js / buddy.js | `index.chunk-oqupqezt.js:1` / `index.chunk-l9xp26e0.js:1` | 配置导出 / 硬件配对 |
| extensionWindow.js / extensionWorker.js | `index.chunk-lom3h5v9.js:1` | 浏览器扩展宿主；后者用 `executeInMainWorld`，虽名为 Worker，实为 preload 类脚本【推断】 |

### 3.3 utility / worker

| 脚本（`B/` 下） | 启动方 |
|---|---|
| file-index、heavy-work、frame-local | `MAIN:7` |
| mcp-runtime/nodeHost.js、directMcpHost.js | `MAIN:7` |
| cli-spawn-host | `index.chunk-gh0dwdl9.js:1` |
| pty-host | `index.chunk-k1a98fqn.js:1` |
| shell-path-worker | `index.chunk-fwnmyp4d.js:1` |
| transcript-search | `index.chunk-jlmityd6.js:1` |
| msal-broker | `index.chunk-h0i04wb7.js:1` |
| emulator-grpc | `index.chunk-fwx1kki1.js:1` |

`worker_threads` 另见 cliSpawnHostWorker.js:1、`index.chunk-t2xdv82a.js:1`（grep，`eval:true`）和 `index.pre.js:1`（data URL）。

### 3.4 renderer 与库
- **renderer**：本地 HTML 在 `app/.vite/renderer`。对其 `*.html` grep `Content-Security-Policy` 为 0 命中；是否由响应头下发未知。
- **纯库**：`index.chunk-f5nm5rfn.js`、各 worker 目录的 `rolldown-runtime-*`；`file-index-worker/sdk-*`、`heavy-work-worker/dist-*` 为共享依赖【推断】。
- 其余 chunk 多为懒加载功能模块【推断】，未逐一归类。

## 4. 优先审计的 15 个文件

目录列表在 700 项处截断，未显示的大小记为未知。

| # | 路径 | 大小（字节） | 理由 |
|---|---|---|---|
| 1 | `B/index.chunk-e1eazldm.js` | 9,073,955 | 窗口、IPC 校验、深链处理（`claudeURLHandler`）、MCP 启动均在此 |
| 2 | `B/mainView.js` | 未知 | 远端 claude.ai 视图的 preload，桥接面最大 |
| 3 | `B/index.pre.js` | 未知 | 最早执行的业务代码，读取用户配置、单实例锁 |
| 4 | `B/mcp-runtime/nodeHost.js` | 17,981 | 按入口参数承载 Node MCP 服务 |
| 5 | `B/mcp-runtime/directMcpHost.js` | 716,920 | 直连 MCP，处理 `addServer` 消息与网络请求 |
| 6 | `B/index.chunk-h0n87v2i.js` | 15,485 | 本地执行授权的判定与弹窗 |
| 7 | `B/localExecConsent.js` | 未知 | 授权窗口 preload，与 #6 配对 |
| 8 | `B/index.chunk-lom3h5v9.js` | 未知 | 扩展宿主、全局 ipcMain、Native Messaging |
| 9 | `B/extensionWorker.js` | 36,205 | 向主世界注入函数，含 `sendSync` |
| 10 | `B/coworkArtifact.js` | 3,985 | Artifact 内容可请求 MCP 工具与计划任务 |
| 11 | `B/index.chunk-igdf5r2h.js` | 170,544 | Artifact 独立窗口，使用 `defaultSession` |
| 12 | `B/cli-spawn-host/cliSpawnHostWorker.js` | 14,941 | CLI 子进程启动 |
| 13 | `B/index.chunk-e0113z8l.js` | 547,862 | 含 `ClaudeSSHManager`，下载远端二进制，需核对校验 |
| 14 | `B/index.chunk-cdi47e5w.js` | 3,760 | 启动 github-mcp；`CLAUDE_DESKTOP_GITHUB_MCP_BINARY` 仅在非打包分支读取 |
| 15 | `B/managedConfigSchemas.js` | 未知 | 托管策略 schema，配置基线来源 |

## 5. 后续审计线索（均未证实为漏洞）

1. **主视图子框架**：`JBu` 设置 `nodeIntegrationInSubFrames:true`（`MAIN:7`），preload 会在子框架运行。同一视图固定 `sandbox:true`、`contextIsolation:true`、`nodeIntegration:false`（`eHe`）。应逐个核对桥接的顶层框架判断，已见 `mainView.js:1, :55` 有此判断。
2. **localhost 来源**：`mainView.js:55` 的 DesktopIntl 来源条件接受 `hostname==="localhost"`。需核对其他高权限接口和主进程侧是否同样接受。
3. **深链**：协议白名单含 `claude:`、`claude-dev:`、`claude-nest*:`（`MAIN:7`）。策略 `disableDeepLinkRegistration` 存在，但 `disableDeepLinks` 判断带有例外条件 `DPo(e)`，例外范围待查。
4. **窗口选项**：mainWindow、quickWindow、aboutWindow 的命中片段未见显式 `sandbox`，可能依赖 Electron 默认值【推断】。

## 6. 未知与限制

- 包外的 cowork-svc.exe、claude-ssh-*.exe 及各 `.node`、`.dll`、`.jsc` 未分析。
- 未解析 source map（文件尾仅有引用），未验证运行时行为。
- `ion-dist` 不在本模块范围，未查看。
