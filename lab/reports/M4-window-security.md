# M4 窗口创建与 Web 安全配置基线审计

**证据约定**
- `B/` = `app/.vite/build/`，`MAIN` = `B/index.chunk-e1eazldm.js`。
- 代码已压缩，单行极长，行号只能定位到文件段，因此附符号名供检索。
- grep 每行只显示首个命中的片段，所以清单**不保证穷尽**。
- 未标注的条目为观察；【推断】【未知】单独标出。

## 1. 结论摘要

1. 字面量检索未发现 `nodeIntegration:true`、`contextIsolation:false`、`sandbox:false`、`webviewTag:true`，也未命中 `webSecurity:`、`allowRunningInsecureContent`、`enableRemoteModule`。该检索不覆盖经变量赋值的配置（第 2 条即为一例）。
2. **主要宽松点**：主视图通过变量 `qBu=!0` 启用 `nodeIntegrationInSubFrames`（MAIN:7，`JBu`），preload 因此也在子框架执行。已看到顶层框架和来源门控作为补偿。
3. 主视图导航、弹窗、外链集中走 `G9`。外链出口 `Jf` 对协议采用**黑名单式**过滤，而非白名单。
4. `claude-media`、`claude-simulator` 注册了 `bypassCSP`；Sentry 的 IPC 协议也有此特权。
5. 主 CSP 的 script-src 未见 `unsafe-inline` 或 `unsafe-eval`，但 style-src 含 `unsafe-inline`，script-src 含 `wasm-unsafe-eval`。

## 2. 窗口与视图清单

"三项基线"指 sandbox=true、contextIsolation=true、nodeIntegration=false。

| 用途 | 加载目标 | preload | 关键配置 | 导航/弹窗 | 证据 |
|---|---|---|---|---|---|
| 主视图 | `getMainWindowUrl()`：3P 模式为 `app://localhost`，另一实现取 `anthropicOriginUrl()`（【推断】远程 claude.ai） | mainView.js | 三项基线在展开参数之后写入，不会被覆盖；**子框架 preload 开启** | will-navigate→`tVu`→`G9`；弹窗→`we` | MAIN:7 `eHe`/`JBu`；MAIN:1 `No` |
| 主视图弹出子窗口 | 仅 `about:blank` 且已预登记、所有者匹配 | 继承 `JBu` | 强制 nodeIntegration=false、contextIsolation=true；sandbox 默认 true | 其他请求走回退处理器 | B/index.chunk-ikp0o06d.js:1 |
| Artifact 弹窗 | window.open 的 URL | 未见 | `pxi` 冻结配置，禁 webview、对话框；打包版禁 devTools | 禁新窗口、主框架导航；子框架限 about/data/blob | MAIN:7 `pxi`/`FF`/`kxi` |
| Artifact App | `/code/artifact/<id>` | artifactAppWindow.js | 三项基线；**子框架 preload 开启**；使用 defaultSession | 弹窗 deny 后分流；阻止 webview；重定向受限 | B/index.chunk-igdf5r2h.js:1 |
| 第二 Claude 窗口 | `/messages`（主站来源） | 由传入的 webPreferences 决定【未知】 | 三项基线 | `p()` 按来源、路径、焦点、按键分流 | B/index.chunk-di0q586a.js:1 |
| 3P 推理配置 | 本地 SPA【推断】 | mainView.js | 三项**未显式声明** | 共用守卫 `dc`，内容未读 | MAIN:7 |
| 设备码验证 | `aCn` + `/device-code-verify` | mainView.js | 三项**未显式声明** | 弹窗 deny | B/index.chunk-gc60cs95.js:1 |
| 批准登录 | 调用方传入 URL，allowedOrigins 为其 origin | 无 | 内嵌视图见下行 | 框架仅额外放行 hCaptcha、Cloudflare 挑战 | B/index.chunk-jop3awxb.js:1 |
| 静默授权视图 | IdP 授权 URL | 无 | 三项基线、无 devTools、独立分区 | 禁弹窗、webview、下载；拦截 login | B/index.chunk-ksx5tilt.js:1 |
| 扩展弹出窗口 | 扩展页面 | 参数传入 | `Ce()`：三项基线、禁 webview | will-redirect 全阻止；弹窗 deny | B/index.chunk-lom3h5v9.js:1 |
| 网页预览 | 预览页面 | 无 | 三项基线、禁对话框 | 主/子框架均校验；弹窗 deny；拒客户端证书与蓝牙 | B/index.chunk-c39e8nss.js:3 |
| 本地执行/连接器确认 | 本地 `local_exec_consent/` | 有 | 三项基线、模态可选 | 未核实 | B/index.chunk-h0n87v2i.js:1 |
| 录制技能 | 未核实 | 有 | 三项基线 | 未核实 | B/index.chunk-dxqnj2zt.js:1 |
| Buddy 硬件 | 本地 `buddy_window/buddy.html` | buddy.js | 三项**未显式声明** | 仅 http(s) 外开 | B/index.chunk-l9xp26e0.js:1 |
| 配置模板导出 | 未核实 | configTemplateWindow.js | 三项**未显式声明** | 弹窗 deny | B/index.chunk-oqupqezt.js:1 |
| Computer Use 覆盖层 | 未核实 | 无 | 三项基线、独立分区、内容保护 | 导航、弹窗全禁 | B/index.chunk-bp13s7xe.js:8 |
| 隐藏缩略图 | 未核实 | 无 | 三项基线、静音 | 未核实 | B/index.chunk-nf53ffvz.js:1 |
| 模拟器预览缩放 | 仅允许 `about:` 请求 | 无 | 三项基线、禁 webview | 会话层取消其他请求 | B/index.chunk-fjdme7xl.js:1 |

未显式声明的窗口：现代 Electron 默认值与基线一致【推断】，未核对实际 Electron 版本。

## 3. 权限处理

| 会话 | 策略 | 证据 |
|---|---|---|
| defaultSession | 多级判定：`openExternal` 权限拒绝；剪贴板、全屏按来源、主框架、窗口类型放行；media 走设备规则与来源校验；无来源框架拒绝 | MAIN:7 `defaultSession.setPermissionRequestHandler`、`SZ` |
| 内置浏览/预览标签 | 剪贴板有条件放行；camera/microphone 拒绝并通知；其余走 `h()` | MAIN:7 |
| Artifact | 仅剪贴板写入，以及满足可见条件的全屏 | MAIN:7 `aVl` |
| 文件预览、对话框、覆盖层、静默授权 | 全部拒绝 | MAIN:7 `_ci`；B/index.chunk-emlxc5i1.js:1；bp13s7xe.js:8；ksx5tilt.js:1 |
| 网页预览 | 仅主框架的 `clipboard-sanitized-write`，且需满足来源与可见条件；设备权限拒绝 | B/index.chunk-c39e8nss.js:3 `T` |

屏幕共享经 `setDisplayMediaRequestHandler` 委托给 `NMc`，无处理器时返回空结果（MAIN:7 `FMc`）。`NMc` 的授权逻辑【未知】。

## 4. 协议与请求拦截

- **特权协议**（MAIN:7 `zju`）：`cowork-artifact`、`cowork-file`、`claude-media`、`claude-simulator`、`app`、`claude-mcp-app` 等。`app` 还允许 Service Worker。
- **claude-simulator**：onBeforeRequest 要求发起者为顶层框架，且协议和主机名与主站一致（MAIN:7 `Svu`）。处理器在门控未触发时返回 403（B/index.chunk-h3kme5fm.js:1），补偿较完整。
- **claude-media**：未定位到处理器，来源校验【未知】。
- **Sentry**：注册 `bypassCSP` 与 `corsEnabled`，并处理各会话（B/index.pre.js:1）。
- **文件预览**：请求限自身协议、内置 PDF 扩展和 `chrome://resources/`（MAIN:7；B/index.chunk-b5g6oxw0.js:1）。
- **证书**：`setCertificateVerifyProc` 用于额外拒绝不信任的密钥，否则返回 `-3` 沿用 Chromium 结果（MAIN:7 `hcn`）。属收紧，未见无条件放行。
- **启动开关**：代码含一份包括 `disable-web-security`、`ignore-certificate-errors`、`remote-debugging-port` 的列表（MAIN:1 `Ade`；B/index.pre.js:1 `Ue`）。【推断】用于检测或剥离危险参数，处理方式未核实。

## 5. CSP

**主 CSP**（MAIN:7 `sZt`、`rZt`），由响应处理代码写入，同时设置 Permissions-Policy：
- `default-src 'self'`；`object-src`、`base-uri` 为 `'none'`；`form-action`、`frame-ancestors` 为 `'self'`。
- `script-src 'self' 'wasm-unsafe-eval'`，另加 sha256 哈希与动态主机。
- `img-src` 允许 `data:`、`blob:`；`frame-src` 允许 `claude-mcp-app:`。
- 动态主机经正则校验；部分主机禁止通配，其余**可接受 `*.` 通配**。

该策略覆盖本地 `app://` 前端；远程 claude.ai 页面的 CSP 由服务端决定，【未知】。

| 其他位置 | 宽松点 | 证据 |
|---|---|---|
| Frame 本地 worker | script 含 `'unsafe-inline' 'unsafe-eval' blob:` | B/frame-local-worker/frameLocalWorker.js:1 |
| 文件预览外层 | `frame-src * mailto: tel:`，iframe 带 sandbox | MAIN:7 |
| Cowork 文件 HTML | 允许内联脚本；`default-src 'none'` 限制外联 | B/index.chunk-b5g6oxw0.js:1 |
| client-shell | 内联、blob 脚本；connect 等为 `'none'` | ion-dist/client-shell-v1.html:1 |

`app/.vite/renderer` 的 8 个 HTML 未命中 CSP meta；是否由响应头补充【未知】。

## 6. 偏宽松项与建议

| 级别 | 发现 | 已见补偿 | 建议 |
|---|---|---|---|
| 中 | 主视图与 Artifact App 在子框架运行 preload | 桥接要求顶层框架及来源白名单（B/mainView.js:1 `At`）；IPC 校验 `senderFrame.parent===null` 与来源（MAIN:1 `KMe`） | 子框架改用最小化 preload；对所有 IPC 通道做来源校验回归 |
| 中 | `Jf` 外链过滤为黑名单：拦截部分 Office 协议、`url*` 及超长不可解析文本，其他自定义协议可到达 `shell.openExternal`（MAIN:7 `azt`） | `kRt` 窗口仅允许 http(s)；`G9` 另有分流 | 在 `Jf` 内改为协议白名单，未知协议弹窗确认 |
| 中（待核实） | `claude-media` 绕过 CSP，处理器未定位 | 未知 | 核实来源与路径校验 |
| 低 | 4 个窗口未显式声明三项基线 | Electron 默认值【推断】 | 统一窗口工厂并显式声明 |
| 低 | preload 接受 `localhost` 主机名 | 主进程仅在 `isDeveloperApprovedDevUrlOverrideEnabled` 时接受 | 两侧条件保持一致 |
| 低 | CSP 主机可用通配 | 正则校验 | 限定到具体主机 |

**其他 openExternal 直接调用**
- 反馈频道：校验 https 与固定 origin（B/index.chunk-o4f97zu1.js:1）。
- 登录批准链接：要求主视图、Claude 页面、批准链接格式及用户按键（B/index.chunk-hl2sjul2.js:1）。
- 连接流程的 `v.url`（B/index.chunk-ntl3l2q6.js:1）：来源与校验【未知】。

**渲染层能否控制窗口参数**：能部分控制。`@loc/electron-window` 用渲染层登记的 props 构造选项（`buildConstructorOptions`），但有所有者检查，且三项安全字段在最后写入。`validateOrigin` 使用 `allowedOrigins:[t_()]`；props 字段白名单未核实。

## 7. 未覆盖项

- `dc` 通用守卫、defaultSession 末段放行分支、`fRs` 来源白名单全文。
- preload 暴露的 API 清单、各 IPC 通道的逐项校验。
- 原生二进制，以及远程页面的实际响应头。
- 全部结论来自静态读取，未做运行时验证。
