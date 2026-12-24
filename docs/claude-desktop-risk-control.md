# Claude Desktop 客户端风控/检测逻辑静态分析（v19.39161.7，Electron）

> 说明：本文是对 macOS 上已安装的 Claude Desktop（Electron 应用）做静态逆向的整理，与 `docs/claude-code-risk-control.md`（Claude Code CLI 2.1.308，Bun standalone）互为姊妹篇。证据索引格式 `提取文件@字符偏移`（基于下述 REA 提取产物，跨版本会漂移）。

## 0. 分析对象与方法

- 目标：`/Applications/Claude.app`（736 MB）
  - `CFBundleIdentifier`: `com.anthropic.claudefordesktop`
  - `CFBundleShortVersionString` / `CFBundleVersion`: `19.39161.7`
  - 主资源：`Contents/Resources/app.asar`（146,100,715 字节）
    - SHA-256：`0d5e48a8d464006724006078b1638df4381508d8266023b8071541b25a13e98d`
    - `package.json`: `name=@ant/desktop`、`productName=Claude`、`version=19.39161.7`、`main=.vite/build/launcher.js`
    - `.vite/build/build-stamp.json`: `commitHash=8886f361d995f1da5d3c7526d77094a0002371a4`、`commitTimestamp=2026-12-21T05:19:23.000Z`
  - `Contents/Resources/app.asar.unpacked`：如 `node_modules/@ant/claude-native/claude-native-binding.node` 等原生文件
  - `Contents/Info.plist`：`ElectronAsarIntegrity` 声明 `Resources/app.asar`（hash `a9212d630193c13724169d0edc2c2d3c9b603564edd7603ae021cf53f3ac4ee8`）与 `Resources/ion-dist.asar`（hash `30d86b203ef0307ecf491fb24173c102fb1be6b528e7f2dd2e57dd4065f45077`）；`ElectronSquirrelPreventDowngrades=true`；`LSMinimumSystemVersion=13.0`
- 工具链：REA 6.10.1
  - `rea inspect-artifact ... --integrity-policy record-and-continue --detail summary`：识别为 `asar`
  - 注意：默认 `integrity_policy=fail` 会报 `artifact_integrity_mismatch`（`node_modules/@ant/claude-native/claude-native-binding.node` 解包后与声明摘要不一致，常见于签名/后处理），故使用 `record-and-continue` 保留观察结果
  - `rea extract-artifact ... --output-root /tmp/rea-claude-desktop/extracted`：落地 208 MB
- 提取产物结构：
  - `.vite/build/`：主进程 bundles，共 1271 个 JS（44.1 MB），入口 `launcher.js` → `index.js` → `index.pre.js` + `index.chunk-*.js`（最大的 `index.chunk-gi3tjcrw.js` 8.6 MB，`index.chunk-h6ggtfos.js` 3.3 MB 等）
  - `.vite/renderer/`：本地壳窗口（`main_window`、`quick_window`、`find_in_page`、`file_viewer`、`local_exec_consent`、`about_window`、`buddy_window`、`config_template_window`）；主聊天界面加载远端的 claude.ai Web 应用
  - `resources/`：`frame/`（artifact 运行时与外壳）、`artifact-libs/`、`bundled-skills/`、`i18n/`、`office365-mcp/`、`github-mcp/`、`umber-finch.bin` 等
  - `compile-cache/`：Bun/V8 编译缓存（`.jsc`）
  - `node_modules/@ant/*`：`claude-native`、`claude-for-chrome-mcp`、`claude-swift`、`computer-use-mcp`、`imagine-server`
- 范围说明：
  - Desktop 内嵌了与 Claude Code 共享/相似的一批逻辑（`tengu_*` 开关、`account_on_hold`、策略表等，见 `index.chunk-mcwi4y6o.js` 等），CLI 篇已详述；本文聚焦 **Desktop 特有** 的检测/风控面。
  - **未纳入范围**：Desktop 包内含专门的反欺诈/反机器人原生组件（`umber-finch` 资源及其包装代码等）。本文不展开其内部算法/签名/加密细节或规避方法，也不提供任何绕过反欺诈、反机器人、账号风控的做法；只把它的存在作为边界记录在此。

---

## 1. 总览：Desktop 侧风控触点

| 层次 | 机制 | 位置/证据 |
|---|---|---|
| 安装身份 | `ant-did` UUID 安装标识、`anthropic-device-id` | `index.chunk-gi3tjcrw.js@1611083`、`@172629` |
| 客户端指纹头 | `anthropic-client-app/version/platform/device-class/total-memory-gb/os-platform/os-version` | `index.chunk-gi3tjcrw.js@1610215` |
| 会话/主机指纹 | `Claude-Computer-Name`（hostname）、`Claude-Login-Instance`、`Claude-Rollout`、`Claude-*` 断言头 | `index.chunk-gi3tjcrw.js@1419413`、`@4589090`、`@4590007` |
| 遥测/崩溃上报 | `/api/event_logging/v2/batch`、`/api/landfill/desktop/v1`、Datadog RUM | `index.chunk-gi3tjcrw.js@1672205`、`@2038991`、`index.pre.js@623382` |
| 远程开关 | GrowthBook（哈希 key，`/api/desktop/features`）、磁盘缓存 `fcache`、硬编码兜底 | `index.chunk-gi3tjcrw.js@1752765`、`@1751281` |
| 访问判定 | `current_user_access`（`available`/`blocked_by_platform`）、`tenant_restricted` | `index.chunk-gi3tjcrw.js@2667786`、`@2669000+` |
| 登录/账号风控 | `untrusted_device`、`approval_needed`、`missing_client_attestation`、`account_on_hold`、`subscription_past_due`、`org_not_allowed` 等 | `index.chunk-gi3tjcrw.js@1424248`、`@1426647`、`@1903275` |
| 区域/边缘拦截 | `region_unavailable`、`app-unavailable-in-region`、`cf-mitigated` → `edge_blocked`、`app_access_blocked` | `index.chunk-gi3tjcrw.js@2668006`、`@6214358`、`@8713824` |
| 组织策略/合规 | managed config（本地+远程）、`policy_limits` 的 `compliance_taints`（hipaa/zdr）→ 受限模式 | `managedConfigSchemas.js`、`index.chunk-gi3tjcrw.js@1612827` |
| 客户端安全 | ASAR 完整性、IPC 发送方校验、权限处理器、导航/弹窗拦截、沙箱 iframe、出口域名清单 | `index.chunk-gi3tjcrw.js@2037289`、`@3044856`、`Info.plist` |

---

## 2. 身份与设备指纹

### 2.1 安装 ID（`ant-did`）

`index.chunk-gi3tjcrw.js@1611083`（`jzt()`，常量 `efe="ant-did"` @172629）：

- 文件位置：`path.join(app.getPath("userData"), "ant-did")`
- 内容：base64 编码的 UUIDv4 文本（写入时 base64(`uuid`)，mode `0o600`，独占创建 `wx`）
- 读取校验：base64 解码后必须匹配 `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`；还要求是普通文件且 `nlink===1`，否则删除后重建
- 失败兜底：`lstat`/读写失败 → `Tzt=false`（`Ezt()` 返回 false），回退随机 UUID；极端失败返回全零 UUID `00000000-0000-0000-0000-000000000000` 且不发送
- 使用：`rp()` 提供该 UUID；`anthropic-device-id: HUe(rp())`（`HUe()` 仅清洗 ASCII 可打印字符并 trim），用于 GrowthBook 拉取与 OAuth 授权流程

### 2.2 客户端指纹请求头

`index.chunk-gi3tjcrw.js@1610081-1610436`（`_zt()`、`yzt()`、`vzt()`）：

| Header | 取值/算法 |
|---|---|
| `anthropic-client-platform` | `desktop_app`（`VUe.DESKTOP_APP`） |
| `anthropic-client-app` | `com.anthropic.claudefordesktop` |
| `anthropic-client-version` | `app.getVersion()`（`19.39161.7`） |
| `anthropic-client-device-class` | 按 `os.totalmem()` 分桶：`<6e9 → "le4"`、`<12e9 → "8"`、`<2e10 → "16"`、否则 `"gt16"` |
| `anthropic-client-total-memory-gb` | `Math.round(totalmem / 1024^3)` |
| `anthropic-client-os-platform` | `process.platform` |
| `anthropic-client-os-version` | `process.getSystemVersion()` |
| `anthropic-client-capabilities` | `computer_use_allowed_apps_v1`（GrowthBook 请求附加，@1752765 的 `B3t`） |
| `anthropic-device-id` | 见 §2.1（条件发送） |

### 2.3 计算机名与窗口/会话头

`index.chunk-gi3tjcrw.js@4589090`（`Aoo()`）：`os.hostname()`，要求匹配 `^[A-Za-z0-9._+-]{1,64}$`，通过则作为 `Claude-Computer-Name` 发送到会话主机请求；不通过则省略。

`index.chunk-gi3tjcrw.js@1419413` 定义的一组 `Claude-*` 头（用于 claude.ai / 会话主机请求，`headersFor()` @4590007 等）：

| Header | 含义/用途 |
|---|---|
| `Claude-Login-Instance` | 登录实例标识（`loginInstance`） |
| `Claude-User-Assertion` | 用户断言（服务端/宿主下发的身份断言；见 §7.3） |
| `Claude-Computer-Name` | 主机名（见上） |
| `Claude-Rollout` | 分桶/发布实验标识（响应头亦返回，正则 `^[0-9A-Za-z._-]{1,32}$`） |
| `Claude-Site-List-Held` | 站点列表保持标记 |
| `Claude-Assertion-State` | 断言状态（`none`/`expired` 等） |
| `Claude-Sign-In-Challenge` / `Claude-Sign-In-Carried` | 登录挑战/携带的登录上下文 |
| `Claude-Login-Ended-By` | 会话结束原因（`expired`/`signed_out`/`evicted`/`revoked`） |
| `Claude-Shares-Artifacts/Chats/Plugins/Projects` | 共享能力开关（值为 `1`） |
| `Claude-Artifact-Content` | artifact 内容标识 |

### 2.4 遥测/崩溃上报里的身份字段

- 事件日志中的 `TelemetryEvent.event_data` 包含 `auth { account_uuid, organization_uuid }`（用于按账号/组织聚合与同意判定，`index.chunk-gi3tjcrw.js@2066452+`）
- 故障行（fault row）@2038991 的 `metadata` 字段：`product_surface: "claude-desktop"`、`desktop_variant: "production"`、`deployment_mode: "1p"`、`app_version`、`platform`、`arch`、`os_version`（`process.getSystemVersion()` 取主版本）、`installer_variant`；`user_properties.user_id: "anonymous"`
- Sentry（主进程，`index.pre.js@623919`）：
  - `initialScope.user.id = D2()`（`installId`），`tags: { deployment_mode: "1p"|"3p", ... }`，`launch_home: "replaced"`（当路径包含 HOME 时）
  - `sendDefaultPii: false`
  - `crashReporter.start` 的 `globalExtra.sentry___initialScope` 包含 `name`、`version`、`installId`、`versions`（Electron/Chrome/Node/V8 等），`ignoreSystemCrashHandler: true`，`compress: true`，`rateLimit: true`
  - GPU 上下文富集（`GpuContext` enrichment，`dropGpuContext` 当禁用 GPU 时）；内存/进程占用、创建时间等也可能作为诊断数据采集（如 `readProcessFootprints`、`readOwnMemoryComposition`、`readProcessCreationTime`，`@2041000+`）

### 2.5 合规/组织身份

- `compliance_taints`（`index.chunk-gi3tjcrw.js@1612827`）：读取 `policy_limits` 结果，`includes("hipaa")` → 触发 `restricted` 模式（`ap()` @1612181）；`coworkHipaaRestricted` 持久/内存标记；ZDR taint 亦有对应检查（`@1957466` 附近）
- 账号/组织标识用于遥测同意、策略与组织锁定（`forceLoginOrgUUID`、`allowedOrganizationUuids` 等）

---

## 3. 网络请求与头指纹

### 3.1 遥测/崩溃端点与网络清单

`index.chunk-gi3tjcrw.js@1671134-1675600` 定义了 Desktop 的“端点注册表”（每个端点带 `toggleKey`、`origin: main|renderer|subprocess`、用途说明）：

| 端点 | 触发开关 | 说明 |
|---|---|---|
| `vm-bundle` | 无 | VM workspace bundle 与 Claude CLI 二进制下载（后台/会话启动时） |
| `model-catalog` | 无 | `downloads.claude.ai/model-catalog/v1/catalog.json`（签名模型目录，5–15 分钟轮询） |
| `updater` | `disableAutoUpdates` | `${anthropicHost}/api/desktop/.../update`、`releases.claude.com`（`updateViaUpdatesHost` 时）、Linux 更新源、`downloads.claude.ai` 下载二进制 |
| `crash-reports` | `disableEssentialTelemetry` | `https://claude.ai/api/landfill/desktop/v1`（主进程，POST，崩溃/错误上报） |
| `datadog-rum` | `disableEssentialTelemetry` | `${anthropicHost}/api/v2/rum`（renderer，精确路径） + `bGt` 中的 Datadog intake 主机 |
| `anthropic-telemetry` | `disableNonessentialTelemetry` | `${anthropicHost}/api/event_logging/`（renderer）与 `claude.ai/api/event_logging/`（子进程 Claude Code 使用） |
| `connector-favicons` | `disableNonessentialServices` | `google.com/s2/favicons`、`gstatic.com/faviconV2` |
| `artifact-sandbox` | `disableNonessentialServices` | artifact 预览 iframe 主机（`claudeusercontent.com`），另有 cdnjs/fonts.googleapis/jsdelivr |
| `mcp-app-sandbox` | `disableNonessentialServices` | MCP App widget iframe（`*.claudemcpcontent.com`）+ 字体域名 |
| `spellcheck-dictionary` | `disableNonessentialServices` | Linux 拼写词典下载 |
| `dictation` | 无 | 语音转写自定义主机 |

开关判定 `pYt()` @1675555：`disableAutoUpdates`、`disableEssentialTelemetry`、`disableNonessentialTelemetry`、`disableNonessentialServices` 各自读取 managed config 的 `autoUpdate.disabled` / `telemetry.disableEssential` / `telemetry.disableNonessential` / `telemetry.disableNonessentialServices`（或旧平铺键 `disableEssentialTelemetry` 等）。

### 3.2 第一方事件日志（`/api/event_logging/v2/batch`）

`index.chunk-gi3tjcrw.js@2066452-2074000`（主进程事件管线）：

- 端点：`${bc()}/api/event_logging/v2/batch`（claude.ai 域）；`x-service-name: claude_desktop`（`DOn`）
- 请求体：`{events: [{event_type: "TelemetryEvent", event_data: {...}}, {event_type:"GrowthbookExperimentEvent", ...}]}`
- 认证（`Mkn()` @~2069000）：
  - `bearer`：`Authorization: Bearer <token>`
  - `cookie`：`credentials: "include"`，并设置 `pinHeaders`（如 `Claude-Login-Instance` 等）与 `x-organization-uuid`
  - 也支持无凭证/不带账号的发送（`withoutCredential` / `withoutAccount`），可能因 signInChanged 重试
- 发送前置条件（`Fx()`、`Px()`、`YOn()` 等）：
  - `process.env.CI` 为真时**扣留不上传**（`[EventLogging] CI run: withholding N events from upload`）
  - 仅 `1p` 模式发送（`N().type !== "1p"` 时不上报部分事件）
  - `telemetry.disableNonessential` 为真 → 不上报（`"off"`）
  - `rk`/`jkn` 过滤：账号不匹配、HIPAA/3p 环境下的 `desktop_ccd_*` 事件等
  - 事件队列最多 500 条；批大小上限（`kx`）与重试/回退；断网/429/4xx 时按策略丢弃或留存（上限 20 批 / 500 行 / 2 MiB / 24 小时）
- 元数据清洗：`nkn()` 会剔除 `event_data.metadata` 中的 `error_message` 字段后重新序列化
- 同意状态：`anthropic-consent-preferences` cookie 解析（`analytics`/`marketing` 的 `granted`/`refused`/`unset`，以及 `CONSENT_DECISION_OPT_IN` 结构，`@1892602`、`@2042328`），用于判定能否发送分析类事件
- 另有“故障行”（fault row）单发通道（`@2038991`）：`POST /api/event_logging/v2/batch`，`credentials: "omit"`，`redirect: "error"`，头带 `x-claude-desktop-fault-row: 1`、`user-agent: Claude/1`、`x-service-name: claude_desktop`，`TelemetryEvent` 的 `user_properties.user_id: "anonymous"`，5 秒超时，同一事件每小时最多 5 次

### 3.3 崩溃/错误上报（Sentry → landfill）

`index.pre.js@621000-626000`：

- DSN 哨兵：`https://2f98127cbffe4740b1f767a2de77d23b@sentry.invalid/4507368973008896`（打包态实际走自定义 transport，把请求导向 `https://claude.ai/api/landfill/desktop/v1`；`crashReporter.start` 的 `submitURL` 即该地址）
- `sendDefaultPii: false`；`beforeSend` 做 PII 清洗、环境终止事件重分类、凭据错误标签化（`custom3p_credential`）、告警降级、去重；`beforeSendTransaction` 类似；`beforeBreadcrumb` 过滤
- Crashpad 原生转储：使用 `crashReporter.start`，`uploadToServer` 视 gate 决定；启动时若存在 crash dumps 且无法清理/有标记，则**阻断本次启动的 Sentry 外发**（`Sentry egress blocked for this launch: a crash-dumps marker ...`）；`__sentryDwocDropDisabled` 等 latch
- 受 HIPAA/ZDR 约束时：启动时清除/禁用 crash dumps 与离线队列（`coworkHipaaRestricted`、`restrictedAtSeed` 等）
- 离线队列：`userData/sentry/queue/queue-v2.json`（损坏会被清理）；`sentry/scope_v3.json`
- `transport` 的自定义 `shouldSend`/`shouldStore` 进一步按用户同意与目标过滤

### 3.4 OAuth/授权请求头

`index.chunk-gi3tjcrw.js@~1938000`（`POST .../authorize`）：

- `anthropic-version: 2023-06-01`
- `Content-Type: application/json`
- `anthropic-client-platform: desktop_app`
- `anthropic-client-version: <app version>`
- `anthropic-device-id: <ant-did UUID>`（若可用）
- Body 含 `response_type:"code"`, `client_id`, `organization_uuid`, `redirect_uri`, `scope`, `state`, `code_challenge`（PKCE）等

另一个 OAuth/token 端点使用 `x-api-key` 或 `authorization: Bearer <token>`（当 token 形状满足时附带 `anthropic-beta: oauth-2025-04-20`，`index.chunk-gi3tjcrw.js@~1890000` 附近 `cDr()`）。

### 3.5 错误码/响应头识别

`index.chunk-gi3tjcrw.js@2667786`（`MFr()`）对组织/策略类请求失败的分类：

| 条件 | 分类 |
|---|---|
| 403 且 body `error_code === "tenant_restriction_violation"` | `tenant_restricted` |
| `status < 400` | `bad_answer` |
| `status >= 500`、`408`、`425`、`429` | `unavailable` |
| 响应头 `x-claude-error-code: region_unavailable` | `region_blocked` |
| 响应头有 `cf-mitigated` 或 `content-type` 不含 json | `edge_blocked` |
| 其他 | `refused` |

- 会话请求（`WW.send` @4589918）：403 且 `x-claude-error-code: app_access_blocked` → 记录 `lOn()`；响应头 `x-claude-error-code` 在标准化响应中被剥离
- 响应头 `request-id`（`req_...`）被解析并记录（`lso()`，用于遥测关联）；`Claude-Rollout` 被解析为 rollout 标识（正则 `^[0-9A-Za-z._-]{1,32}$`）；`x-should-retry: false`、`Retry-After`、`Claude-Sign-In-Challenge`、`Claude-Assertion-State` 会被读取
- 登录/令牌错误码：`access_denied`、`unauthorized_client`、`invalid_client`、`permission_error`、`billing_error`、`invalid_scope`、`invalid_grant`、`invalid_grant` 的 `error_description: "account_on_hold"` / `"Refresh token expired"` / `"Refresh token not found or invalid"`

---

## 4. 远程开关：Desktop GrowthBook

`index.chunk-gi3tjcrw.js@1751281-1759500`：

- 端点：`${origin}/api/desktop/features`（`z3t` @1752765），`origin` 取当前环境（claude.ai / preview / staging 等），GET，30s 超时，`cache: "no-store"`，带 `if-none-match` 支持 304
- 请求头：
  - 全部客户端指纹头（§2.2，`_zt() + yzt()`）
  - `anthropic-client-capabilities: computer_use_allowed_apps_v1`
  - 条件性 `anthropic-device-id`
  - 也可能是 hybrid/authed 模式：`e.authedFetch` 带 bearer；否则匿名 GET（`N().growthBookSource()` 可能有 `static`/`remote`/hybrid 等来源）
- **Feature key 是哈希后的数字串**（DJB2 hash，如 `"3808318891"`、`"2340532315"` 等；静态默认表 `x3t` @1752412），而不是可读名称——这与 CLI 的 `tengu_*` 明文旗标不同
- 解析：响应必须包含合法 `features` 对象；`authedFetch` 情况下要求 `user != null`（否则 `anon-refused`）；`features` 为空 → `empty-features`
- 磁盘缓存：
  - 文件 `userData/fcache`（`Mzt="fcache"`），gzip 压缩 + 前缀魔数 `CLF\x03\x00\x9a\xb7\xe2`（8 字节；`Nzt`），内容 `{timestamp, mode, orgUuid, origin, features}`
  - 有效期 24h（`86400e3` ms）；`mode`/`orgUuid`/flag 来源不匹配则丢弃
  - hybrid 的 authed-origin 会持久化（`growthBookHybridAuthedOrigins` latch）
- 覆盖/兜底：`hardcodedMainGrowthBookFeatures()`、`growthBookRemoteAllowedKeys()`（仅允许的 key 覆盖）、`map-final`/`map-fallback` 等来源；实验曝光走 `GrowthbookExperimentEvent`
- 事件埋点：`desktop_hybrid_growthbook_fetch`（outcome/host/status）等
- 相关端点还包含：`/api/bootstrap/{org}/app_start`、`/api/organizations/{org}/model_selector_state/{surface}`、`/api/accounts/...`、`/api/organizations/{org}/experiences/track`、`/api/organizations/{org}/settings_carry_over`、`/api/organizations/{org}/notification/preferences`、`/api/account_profile`、`/api/account/settings`、`/api/organizations/{org}/icon` 等（`index.chunk-gi3tjcrw.js@1418076-1419413` 的路径表）

---

## 5. 访问判定与账号/组织风控

### 5.1 `current_user_access`（后端功能访问判定，Desktop 特有）

`index.chunk-gi3tjcrw.js@2667786-2674000`（`NFr()`、`$Fr()`、`kFr()` 等）：

- 请求：`GET ${claude.ai}/api/bootstrap/{orgUuid}/current_user_access`，`cache: "no-store"`，10s 超时
- 响应 schema（`sFr`）：`features: [{feature, status, blocked_by?}]`、`core_skill_names?: string[]`、`code_execution_network_egress_enabled?: bool|null`、`code_execution_network_egress_template?: string|null`、`features_source?: string`、`umber_sparrow_on?: bool`
- 状态模型：`status` 可为 `available` 或 `blocked_by_platform`（`blocked_by` ∈ `org_policy` | `anthropic`，`CHr` 相关）；`yk()` 判断是否可用，`bk()`/`GFr()` 查询原因
- 失败分类（`MFr`）：`tenant_restricted`、`bad_answer`、`unavailable`、`region_blocked`、`edge_blocked`、`refused`、`no_answer`
- 退避：首次 5s，随后 [5,15,30,60,120,300]s 递增，上限 900s（`dFr`），并尊重 `Retry-After`（≤900s）与 wall-clock 修正；`features_source !== "live"` 时视为降级（`gFr`/`VFr`）；`tenant_restricted` 首次触发时 emit `tenantRestricted`，陈旧时 emit `stale`
- 监听对账号/组织/登录态变化（`resume`/`unlock`/`focus` 也会触发刷新，最小间隔 5s），并发请求合并（1 分钟节流）

### 5.2 登录/会话拒绝原因（`index.chunk-gi3tjcrw.js@1424248-1426800` 等）

| 类型/字符串 | 含义/来源 | 处理/提示 |
|---|---|---|
| `untrusted_device` | 403 `error.details.error_code` 或 `error.resource` | 设备不被信任（登录被拒/需重新登录） |
| `session_stale_relogin` | `GET /authorize` 报 “this sign-in as too old” | 过期登录，需要重新登录 |
| `subscription_past_due` | 订阅逾期 | 订阅/计费状态阻断 |
| `org_not_allowed` | 组织不在本机允许列表 | `Unable to start session. Your organization is not allowed on this computer.` |
| `missing_client_attestation` | 缺少客户端证明（attestation） | 走 Approve/授权流程（见 §5.3） |
| `approval_needed` | 需要快速安全检查/批准 | `Unable to start session. Claude needs a quick security check. Open a new session in the Code tab, approve Claude, then try again.` |
| `bound_unattested` | 绑定但未证明 | 作为失败分类/状态标记 |
| `oauth_authorize_not_permitted` | OAuth 授权不被允许 | 作为被拒状态 |
| `account_on_hold` | `invalid_grant` 的 `error_description` 或错误文本 | `on_hold`；引导到 `claude.ai/restricted`（带 `TS-uuid` 引用） |
| `Refresh token expired` / `Refresh token not found or invalid` | `invalid_grant` 变体 | `not_found_or_invalid`/`other` |
| `claude_code_missing_role_permission` / `claude_code_seat_required` | 角色/席位缺失 | 判定集 `lDt` |
| `the everyday token was made too often` | 令牌签发过频（限流） | 记为失败原因 |
| `skerry burdock was taken back from elsewhere` | 令牌被其他端收回 | 会话失效 |
| `account_on_hold`（文本） | `"Your account is on hold and can't use Claude Code. View details or appeal: ..."`（另见 CLI 篇） | 链接校验 `claude.ai/restricted` 等白名单；带 `ref=TS-...` 支持引用 |

- 判定函数：`Jd(e)`（408/429 属于可重试）、`vDt`（auth_error 且非 408/429）、`Yd`（不可重试类：past_due/org_not_allowed/oauth_authorize_not_permitted 或 4xx 非 401/408/429）、`bDt`（含 `access_denied` 等）、`xDt`（`invalid_scope`）、`Xd`（`invalid_grant`）、`SDt`（Refresh token expired）等
- 分类结果用于 UI/重试/登出策略

### 5.3 Approve / 安全检查流程

`index.chunk-gi3tjcrw.js@1902500-1904300`（`Wait/Approve` 状态机）：

- `approval_needed` 与 `missing_client_attestation` 触发等待/批准流程（`waitForApproval`、`waitForApprovePage`、`takeSignInResult`、`waitsAfterRefusedSignInResult`）
- 允许通过 Approve 页面/新会话确认后继续（用户提示见 §5.2）；`hcaptcha_token`（有效期约 75 秒 `Emn=75e3`）在 `Vv` 映射中按 `clientId+scope` + `accountUuid` 绑定缓存
- `oauth_authorize_not_permitted` 与 `missing_client_attestation` 的失败会被 `keptRefusalMaxAgeMs`（或 1/0 特定状态）保留，避免重复弹窗；某些状态在登录结果或 token cache 改变后清空
- 另有 `waitsForClick`/`stepServed`/`siteKey`/`checksSiteUrl` 等站点验证 UI 状态（`Uv`）

### 5.4 组织策略/合规（Desktop 侧）

- `compliance_taints`（`policy_limits` 返回）：`hipaa` / `zdr` 等 → `ap()` 切换为 `restricted`；HIPAA/ZDR 模式下禁用/清理部分本机数据与外发能力（crash dumps 清除、Sentry egress 阻断、`coworkHipaaRestricted`、ZDR 检查 `@1957466`）
- `index.chunk-gi3tjcrw.js@~2548000` 起还有多处 `current_user_access` 引用（组织访问判定在多个功能路径被复用）
- 数据留存/历史：`sessionRetention`（chatDays/coworkDays/codeDays/legalHold 等，见 managed config）

---

## 6. Managed Config（企业/托管配置）与控制面

`managedConfigSchemas.js`（506 KB，`index.chunk-gi3tjcrw.js` 引用并校验）。顶层配置对象（`@468916`）：

`inference`、`selfHosted`、`otlp`、`dictation`、`tokenLimits`、`coworkSurface`、`codeSurface`、`chatSurface`、`sessionRetention`、`officeSurface`、`claudeCode`、`extensions`、`autoUpdate`、`featureDiscovery`、`bootstrap`、`lifecycle`、`models`、`plugins`、`skills`、`telemetry`、`mcp`、`workspace`、`builtinBrowser`、`artifacts`、`apps`、`authentication`、`entra`、`appearance` 等。

与风控/观测直接相关的子集（均为 schema 内的描述性字段）：

| 子系统 | 关键字段 |
|---|---|
| `telemetry`（`@469421` 相关 `JT`） | `disableEssential`、`disableNonessential`、`disableNonessentialServices`、`usageMetrics`、`mode`、`orgUuid`、`path` |
| `autoUpdate` | `disabled`、`viaUpdatesHost`、`releaseChannel`、`installedUpdateEnforcement`、`dangerousMaxVersion` 等 |
| `plugins`（`@~280,593`） | `userPluginMarketplacesEnabled`、`userPluginUploadsEnabled`、`allowedPluginMarketplaces`、`marketplaces[]`、`sharingEndpoint`、`settings` |
| `mcp`（`@~381,659`） | `managedServers`（含 `toolPolicy`、`defaultState`、`replacesBuiltinTools`、`allowedPluginServers`）、`localStdioEnabled`、`persistentAlwaysAllowEnabled`、`writeToolsAlwaysAllowEnabled`、`scheduledTaskApprovalLifetimeDays`、`appWidgetWriteToolsEnabled`、`claudeInChromeEnabled`、`fileUploadsEnabled`、`fileDownloadsEnabled` 等 |
| `workspace`（`@~423,127`） | `disabledBuiltinTools`、`builtinToolPolicy`（`allow`/`ask`/`blocked`）、`allowedFolders`、`coworkEgressAllowedHosts`、`skillScanningEnabled`、`skillScanningAllowedFingerprints`（按指纹放行安全扫描失败项）、`computerAccess`、`autoModeEnabled`、`disableBundledSkills`、`scheduledTasksEnabled`、`threadFolderAccessEnabled` 等 |
| `builtinBrowser` | `enabled`、`defaultDomainPolicy`（`standard`/`simple`/`off`）、`allow`/`block`、`allowedDomains`/`blockedDomains`、`nativeMessagingAllowlist/Blocklist`、`strictSiteCheck`、`clientCertificateHosts` |
| `authentication` | `disableClaudeAiSignIn`、`forceLoginOrgUUID`、`enforceConsoleSignInOrgList`、`disableMultiAccount`、`ssoOrgDomain`、`importThirdPartyHistoryIntoOrgUUID`、`disableDeepLinks`、`microsoftAuthBroker`、`allowOptionalClientAuth` 等 |
| `artifacts` / `apps` | `enabled`、`designSystems`、`connectorsEnabled`、`claudeWebSearchEnabled`、`certifiedQueriesEnabled` 等 |
| `sessionRetention` | `chatDays`、`coworkDays`、`codeDays`、`legalHold` 等 |
| `otlp` | 自定义 OTLP 导出（endpoint、protocol、headers、headersHelper、resourceAttributes、usageTags、desktopLogLevel、contentCapture 等） |

配置来源/优先级（`managedConfigSchemas.js` 与 `index.chunk-gi3tjcrw.js`）：本机 MDM/策略文件、远程托管（`bootstrap.url` / `configRecheckIntervalMinutes` / `serverUrl` / `disableLocalConfigCache`）、以及会话主机下发的 `remotePolicy`（含 `applyUnverified`、`hybrid`、`requiresUserConsent`、`hotApplied`、`deactivatedUserLevelSettings` 等字段和规则）。另有弃用键/迁移表（`coworkVmWindowsShareFallbackEnabled`、`organizationPluginsUrl` 等）与 `fail-closed` 解析策略。

---

## 7. 客户端安全与完整性

### 7.1 ASAR/应用完整性

- `Info.plist` 中 `ElectronAsarIntegrity` 对 `Resources/app.asar`、`Resources/ion-dist.asar` 做 SHA-256 声明（Electron 启动时校验），`ElectronSquirrelPreventDowngrades=true`
- 本次 REA 提取时，`node_modules/@ant/claude-native/claude-native-binding.node` 的解包文件摘要与 ASAR 索引声明不一致（`record-and-continue` 才成功提取）；这说明打包后原生文件被签名/后处理过，属于 Electron 解包原生模块的常见现象
- 更新/更新包另有校验：错误分类 `squirrel_checksum`、`desktop_download_checksum_mismatch`（含 `cc_`/`vm_` 前缀与 resumed 状态）、代码签名 `SQRLCodeSignatureErrorDomain` / `own_signature`（`index.chunk-gi3tjcrw.js@2036212`、`~2037000`）
- 这些机制与 CLI 的清单签名/校验和（见 CLI 篇）共同构成完整性防线

### 7.2 IPC 发送方校验与渲染隔离

- IPC 发送方检查（`index.chunk-gi3tjcrw.js@6213300`、`@2037289`）：失败记录 `desktop_ipc_sender_check_failed { reason, scheme, main_frame, enforced }`；reason 枚举 `other_frame`、`parent_gone`、`opaque_origin`、`opaque_origin_permission`；scheme 枚举 `https`/`http`/`app`/`file`；`staff_preview_site` 或 `ipcSenderCheckDisabledLatched` 时仅告警不拒绝
- 权限处理器（`@3044856`、`@6153000`、`@'setPermissionRequestHandler'` 共 8 处）：如 file preview 窗口将所有权限请求/检查直接拒绝（`n(!1)`/`()=>!1`）；fullscreen 权限带焦点/可见性判断；下载通过 `will-download` 限制（需用户手势/PDF 等条件）
- 导航/弹窗：`will-navigate`（18 处）、`setWindowOpenHandler`（14+ 处）拦截外部导航与新窗口；claude.com 页面的“keep out”逻辑（`@8713824`、`@6214358`）：非预期导航/区域受限时阻止加载并上报 `desktop_marketing_site_page_refused` 或跳转 `app-unavailable-in-region`
- 本地壳页面（quick window、file viewer、artifact frame、MCP app iframe、local exec consent 等）多使用受控 `app://`/`claude-ui://`/自定义协议与 CSP；`localExecConsent.js` 要求 IPC 来源是 `claude-ui://bundle` 或被 `webFrame` 验证的框架
- 沙箱/iframe：artifact（`claudeusercontent.com`）、MCP App（`claudemcpcontent.com`）在独立 frame/进程运行，且有域名/权限策略（`buildinBrowser`、egress 等）

---

## 8. 本地功能风控：同意、权限与出口

- 本地执行同意：`localExecConsent` 窗口与 IPC（`$eipc_message$...localExecConsent...LocalExecConsent...choose`），用于本地 code exec 场景的用户确认（`localExecConsent.js`、`index.chunk-k7be9xt6.js`）
- 计算机使用（Computer Use）权限：`NSAppleEventsUsageDescription`、`NSLocalNetworkUsageDescription` 等 TCC 声明；`accessibility` 检测/授权流程；`computerAccess`、`computerBannedBypassAtLastRead`（`@152391`、`@792023`）等偏好/策略字段
- 出口/网络策略：`coworkEgressAllowedHosts`（主机模式校验：`*`、`localhost`、`host[:port]`、`*.host[:port]`，禁止 IPv6 字面量与路径/协议）、`featureDiscovery`/`bootstrap` 的 egressRequirements、`allowedEgressHosts`（`managedConfigSchemas.js@416159`、`@452020` 等）；`api.anthropic.com`/`api.claude.ai`/`api-staging.anthropic.com` 为受信 API 主机（`Hyt` 集合，`@~1383000`）
- 自托管/会话主机：`/api/desktop/session-host/license`、license 校验（`open`/`not_machine_wide` 等失败原因）、`self_hosted_*` 错误族、`desktop_too_old`/`host_too_old`/`no_capabilities` 等；用户断言（`Claude-User-Assertion`）拒绝原因 `invalid_assertion`、`assertion_sourced_by_relay`、`assertion_user_mismatch`
- 本地存储：`safeStorage`/keychain 用于凭据加密（113 处与 122 处引用）；`ant-did`、`fcache`、`sentry/queue`、`coworkTrustedDeviceToken` 等均为本地风控/身份状态

---

## 9. 与 Claude Code CLI 版的对照

| 维度 | Claude Code CLI 2.1.308 | Claude Desktop 19.39161.7 |
|---|---|---|
| 运行形态 | Bun standalone 单文件 | Electron 主进程 + 本地壳页面 + 远程 claude.ai 渲染层 |
| 安装标识 | `~/.claude.json` 的 `userID`（8-128 位 `[A-Za-z0-9_-]`） | `userData/ant-did`（base64 UUIDv4，0600） |
| 机器标识 | node-machine-id（IOPlatformUUID / machine-id / MachineGuid） | `Claude-Computer-Name`（hostname） + `anthropic-client-*` 硬件桶（内存档/总量）+ Sentry `installId` |
| 特性开关 | GrowthBook `/api/eval-authed/sdk-…`，明文 `tengu_*` 名称 | GrowthBook `/api/desktop/features`，DJB2 哈希后的数字 key + 硬编码默认表 + fcache 磁盘缓存 |
| 遥测端点 | `/api/event_logging/v2/batch`、`/api/claude_code/metrics` | `/api/event_logging/v2/batch`（`x-service-name: claude_desktop`）、`/api/landfill/desktop/v1`（crash/Sentry）、`/api/v2/rum`（Datadog RUM） |
| 账号风控 | `account_on_hold` + `claude.ai/restricted`、OAuth 吊销类错误 | 同上 + `untrusted_device`、`approval_needed`、`missing_client_attestation`、`subscription_past_due`、`org_not_allowed`、`oauth_authorize_not_permitted`、`bound_unattested`、令牌签发频控等 |
| 组织策略 | `policy-limits.json`（HIPAA/ZDR taint 表）+ managed-settings | 同一 `policy_limits` taint 体系 + 庞大的 Desktop managed config schema + `current_user_access`（`blocked_by org_policy/anthropic`） |
| 安全分类器 | auto-mode（HARD/SOFT BLOCK）与 handoff 分类器 | Desktop 自身侧重登录/会话/组织访问；Code 标签页仍调用内嵌/下载的 Claude Code 运行时（见 CLI 篇） |
| 完整性 | 发布清单 RSA 签名 + 校验和 | ASAR 完整性声明、Squirrel 更新签名/校验和、更新降级防护 |
| 区域拦截 | `claude.ai/restricted` 等 | `region_unavailable`、`app-unavailable-in-region`、`cf-mitigated` → `edge_blocked` |

---

## 10. 可观测面/可测试点（供插件与兼容性研究）

- 网络层：`net.request` / `net.fetch` / webContents 会话的 `webRequest`（主进程与 renderer 都有）；重点观察：
  - `POST /api/event_logging/v2/batch`（`TelemetryEvent`/`GrowthbookExperimentEvent`）
  - `POST /api/landfill/desktop/v1`（Sentry 转储与错误）
  - `GET /api/desktop/features`（GrowthBook）
  - `GET /api/bootstrap/{org}/current_user_access` 与 `/api/bootstrap/{org}/app_start`
  - `/api/desktop/.../update`、`downloads.claude.ai`、`releases.claude.com`
  - `POST /api/v2/rum`
- 本地文件：`userData/ant-did`、`userData/fcache`、`userData/sentry/queue/queue-v2.json`、`sentry/scope_v3.json`、managed config 缓存、`coworkTrustedDeviceToken` 相关键值、偏好文件（含 `preferences`、`bypassPermissionsGateByAccount` 等字段）
- 事件名（自报）：`desktop_marketing_site_page_refused`、`desktop_ipc_sender_check_failed`、`desktop_telemetry_upload_lost`、`desktop_my_access_recovered`、`desktop_hybrid_growthbook_fetch`、`desktop_update_*`、`desktop_launch_*`、`desktop_download_checksum_mismatch`、`desktop_data_folder_lost`、`desktop_ccd_*` 等
- 环境/启动参数：`CLAUDE_E2E_INFERENCE_BASE_URL`（e2e 用）、`CLAUDE_HYBRID_BOOTSTRAP_URL`（仅非打包）、`process.env.CI`（事件日志扣留）、`NoDefaultCurrentDirectoryInExePath=1`（主进程启动设置）、`use-mock-keychain`（测试环境移除开关）等
- Electron 层：`app.commandLine.appendSwitch("site-per-process")`、fuses、`webPreferences` 的 `contextIsolation`/`nodeIntegration`/`sandbox` 设定、`protocol.handle` 自定义协议、CSP 头

> 提醒：上述内容是“客户端会采集/发送/门控什么”的静态映射，可用于 plugin-loader 的兼容性测试与隐私/安全评估；不代表也不能替代对服务端策略的合法授权。

---

## 11. 附录：证据索引

| 主题 | 证据（提取路径） |
|---|---|
| 包信息/版本/构建 | `package.json`、`resources/.vite/build/build-stamp.json`、`Info.plist` |
| 端点注册表/开关 | `index.chunk-gi3tjcrw.js@1671134`、`@1675555` |
| 客户端指纹头 | `index.chunk-gi3tjcrw.js@1610081`、`@1610215`、`@1610420` |
| `ant-did` 安装标识 | `index.chunk-gi3tjcrw.js@1611083`、`@172629` |
| Claude-* 会话头/断言 | `index.chunk-gi3tjcrw.js@1419413`、`@4589090`、`@4590007` |
| 主机名头 | `index.chunk-gi3tjcrw.js@4589090` |
| 事件日志管线/故障行 | `index.chunk-gi3tjcrw.js@2038991`、`@2039124`、`@2066452`、`@2069000+` |
| 同意 cookie | `index.chunk-gi3tjcrw.js@1892602`、`@2042328` |
| Sentry/crash 上报 | `index.pre.js@623382`、`@623919`、`@621000-626000` |
| GrowthBook 拉取/缓存 | `index.chunk-gi3tjcrw.js@1751281`、`@1752765`、`@1755034`、`@1753319` |
| `current_user_access` | `index.chunk-gi3tjcrw.js@2667786`、`@2670765`、`@2548290` |
| 登录/账号拒绝原因 | `index.chunk-gi3tjcrw.js@1424248`、`@1426647`、`@1424546`、`@1432320` |
| Approve / attestation | `index.chunk-gi3tjcrw.js@1902500`、`@1932600`、`@6169800` |
| 区域/边缘拦截 | `index.chunk-gi3tjcrw.js@2667882`、`@2668031`、`@6214358`、`@8713824` |
| 合规 taint/受限模式 | `index.chunk-gi3tjcrw.js@1612181`、`@1612827`、`@1957466` |
| Managed config schema | `managedConfigSchemas.js@468916`、`@469421`、`@280593`、`@381659`、`@423127`、`@367080`、`@353290` |
| 更新/校验和错误分类 | `index.chunk-gi3tjcrw.js@2036212`、`@~2037000` |
| IPC 发送方校验 | `index.chunk-gi3tjcrw.js@6213300`、`@2037289` |
| 权限/下载/导航守卫 | `index.chunk-gi3tjcrw.js@3044856`、`@6153000`、`@2274280`、`@3164025` |
| 本地执行同意页 | `.vite/build/localExecConsent.js`、`.vite/renderer/local_exec_consent/` |
| ASAR 完整性声明 | `/Applications/Claude.app/Contents/Info.plist`（`ElectronAsarIntegrity`） |

### REA 复现命令

```bash
npx rea-agents@7.1.0 inspect-artifact /Applications/Claude.app/Contents/Resources/app.asar \
  --integrity-policy record-and-continue --detail summary \
  --evidence_output /tmp/rea-claude-desktop/inspect-bundle.json --format json

npx rea-agents@7.1.0 extract-artifact /Applications/Claude.app/Contents/Resources/app.asar \
  --integrity-policy record-and-continue --output-root /tmp/rea-claude-desktop/extracted --format json

cd /tmp/rea-claude-desktop/extracted/.vite/build
grep -rIn "anthropic-client-device-class\|ant-did\|current_user_access\|account_on_hold" --include='*.js' . | head
```

---

*本文只记录从 Desktop 客户端静态代码中观察到的身份/遥测/策略/访问判定与客户端安全逻辑及证据位置；不覆盖服务端判定，也不包含反欺诈/反机器人组件的内部实现与任何规避方法。*
