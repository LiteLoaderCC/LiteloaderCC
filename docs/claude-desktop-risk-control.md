# Claude Desktop 客户端风控/检测逻辑静态分析（v19.39161.7，Electron）

> 说明：本文是对 macOS 上已安装的 Claude Desktop（Electron 应用）做静态逆向的整理，与 `docs/claude-code-risk-control.md`（Claude Code CLI 2.1.308，Bun standalone）互为姊妹篇。证据索引格式 `提取文件@字符偏移`（基于下述 REA 提取产物，跨版本会漂移）。

> **想看简单版**：[桌面端隐私图解](desktop-privacy-guide.md)，配图说明收集什么、发给谁、能不能关。

> **2026-12-24 复核**：初稿有多处错误，本版对照代码改正，并新增 §0.1「上传了你的什么」。分析用的 `app.asar` 与官方原版 SHA-256 一致。
>
> **2026-12-25 补记（Windows 设备检查）**：§0.1 的“设备检查”增加 Windows 19.39161.4 解包件复核和 macOS 对比；同日晚在 Windows 20.3155.1 上完成 1p 抓包、解密内层程序与离线执行，见该节末尾。其余章节仍为 macOS 19.39161.7。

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
  - `.vite/renderer/`：本地壳窗口（`main_window`、`quick_window`、`find_in_page`、`file_viewer`、`local_exec_consent`、`about_window`、`buddy_window`、`config_template_window`）；主聊天界面在账号登录模式（1p）加载远程 claude.ai，在第三方推理模式（3p）加载随附的 `ion-dist.asar`（`app://localhost`）
  - `resources/`：`frame/`（artifact 运行时与外壳）、`artifact-libs/`、`bundled-skills/`、`i18n/`、`office365-mcp/`、`github-mcp/`、`umber-finch.bin` 等
  - `compile-cache/`：Bun/V8 编译缓存（`.jsc`）
  - `node_modules/@ant/*`：`claude-native`、`claude-for-chrome-mcp`、`claude-swift`、`computer-use-mcp`、`imagine-server`
- 范围说明：
  - Desktop 内嵌了与 Claude Code 共享/相似的一批逻辑（`tengu_*` 开关、`account_on_hold`、策略表等，见 `index.chunk-mcwi4y6o.js` 等），CLI 篇已详述；本文聚焦 **Desktop 特有** 的检测/风控面。
  - **反欺诈组件只写到大类**：`umber-finch` 和网页里的设备信号，只说明收集哪几类信息、什么时候发、发到哪、对你有什么影响。不写逐项清单、签名与加密细节，也不写伪造或绕过方法。
  - 随附的 `ion-dist` 网页也查过，但正常登录时用的是远程页面，**不能拿它断言 claude.ai 页面在做什么**。

---

## 0.1 上传了你的什么（先看这里）

都是静态阅读得出的代码行为，没有抓包，远程开关的线上取值看不到。

### 自动上报（账号登录模式）

| 通道 | 内容 | 能否关闭 | 证据 |
|---|---|---|---|
| 第一方事件 → `claude.ai/api/event_logging/v2/batch` | 每条都带账号/组织 UUID、安装 ID、CPU 型号、内存、系统版本与内部版本号、架构、本应用进程占用，加上事件自身字段 | 能：claude.ai 的统计 cookie 选择。拒绝后停发并丢弃排队内容 | `index.chunk-gi3tjcrw.js@2079300`、`@2076806` |
| 匿名故障行 → 同一地址 | 固定几类故障；用户 ID 写死为 `anonymous`，不带 cookie，时间取整到小时；每种事件每次启动最多 5 次 | **没找到开关**：判断在统计选择之前，关了统计仍会发 | `index.chunk-gi3tjcrw.js@2038397`、`@2076806` |
| Sentry 错误 → `claude.ai/api/landfill/desktop/v1` | 错误文字与堆栈（清洗后）、安装 ID、**时区与区域设置**、分辨率、开机时间、CPU/GPU。不含主机名 | 没找到界面开关，也没看到它参考统计选择 | `index.pre.js@623382`、`@186802`、`@267508` |
| 崩溃内存转储 | 进程内存快照，**内容不做脱敏**，可能含当时内存里的文字 | 同上。先过合规判断：HIPAA/ZDR 组织、未登录等不附带 | `index.pre.js@582714` |
| Datadog RUM（网页） | 性能与错误；录屏采样为 0，不自动记点击 | 能：统计选择或浏览器 GPC | `ion-dist` 的 `index-DHSpQ2zy.js@512238` |
| 设备检查（反欺诈；仅 1p，远程 gate 默认关） | 见下文 | 没找到个人开关 | macOS：`index.chunk-1gy0z3z9.js`；Windows：`index.chunk-nor0q2vm.js` |

统计选择的默认值看 IP 所在国家：欧盟、英国、加拿大、巴西、印度、瑞士、韩国等默认关，**美国、台湾等不在名单里的地区默认开**（`ion-dist` 的 `shared-160-lT6iMCu4.js@16162`；远程页面是否相同未验证）。

第三方推理模式（3p）下事件日志默认直接发送，不看 cookie，由托管键 `disableNonessentialTelemetry` 关闭；Sentry 由 `disableEssentialTelemetry` 关闭。这两个键在账号登录模式下无效。

### 设备检查（`device_check_token`）

- **是什么**：Anthropic 的反欺诈检查，包装代码在 `index.chunk-1gy0z3z9.js`，加密程序在 `resources/umber-finch.bin`。
- **什么时候**：登录后或启动后约 30 秒，由远程开关控制；启动触发的每个账号约一天一次。部分企业托管或合规组织不运行。
- **发到哪**：`POST claude.ai/api/organizations/{org}/device_check_token`。
- **收集哪几类**：硬件与显示器概况、系统语言与时区、运行和电源状态、应用安装与调试状态、系统代理解析结果、几秒内键盘鼠标事件的**次数**（没读按键内容、坐标或文字）、硬件密钥签名和系统设备证明。实际发哪些由服务端点名。
- **没看到收集**：聊天内容、文件名、已装软件、Wi-Fi 名、MAC 地址、硬件序列号。加密部分没有解开，不能断言“只有这些”。
- **影响**：正常失败只记本地日志（或静默），不弹窗、不拦截使用；意外异常到外层兜底时可能写 error 并进 Sentry。服务端如何使用看不到。

> **Windows 19.39161.4 复核（2026-12-25）**
>
> 以下在 Windows 解包件（`lab/unpacked/app`）上核对，与 macOS 的差异见下一段；其余章节仍为 macOS。包装层为 `.vite/build/index.chunk-nor0q2vm.js`（9,444 B，SHA-256 `77640181…`），入口在 `.vite/build/index.chunk-e1eazldm.js@~8735792`（`Uku`），worker 为 `.vite/build/heavy-work-worker/heavyWorkWorker.js`，载荷 `resources/umber-finch.bin`（191,337 B，SHA-256 `141b6234…`）。
>
> - **触发更窄**：仅 1p，3p 不发；gate `4002574122` 无配置时返回 false（本机 2026-12-23 UTC 的 1p 缓存为默认关，当时 1p 已/正在登出，不能代表其他账号或现在）。除约 30 秒的启动/登录路径外，OAuth `grant` 路径约 45 秒触发；`launch` 每账号约 24 小时一次，`sign_in`/`grant` 不受该节流。POST 前还会 GET `/api/account` 和各 membership 组织，要求**全部** membership `hipaa === "not_regulated"` 且无 `customerKey`。在 macOS 版里，这个 `not_regulated` 比字面意思严格，有其他合规标记或数据保留不是默认值也不算，见 [§5.5](#55-组织标记taint)。
> - **数据分流**：外层字段分两类：直接进最终 `r` 的 facts（设备/固件/显示/本地化/运行电源/安装渠道/提权等），以及只交给本地加密 worker 的 given（含 DevTools 三态、非默认 userData、TLS 非公共根标记、`--startup`/版本/构建年龄/启动耗时；grant 时还含代理整段解析、userData 完整路径、5 秒键鼠计数、本地随机值、Node/Electron 版本等），可能影响 worker 输出。`d39` 硬件密钥签名单独走 `k`。一次检查通常至少两个 POST，特殊分支最多四个；URL 路径带组织 UUID，头带 `X-Expected-Account`，有 cookie 时带 `anthropic-device-id`。
> - **加密核心（当时未解开）**：`umber-finch.bin` 是 3 个互斥 AES-256-GCM 候选块，key 为服务端 grant 前 32 字节；明文为 JSON 描述 + wasm，运行在自定义受限 wasm VM。VM 没有直接 Node/文件/网络入口，但有 `agree/pad/random/wrap/ask` 外部接口。**该静态阶段未取得内层 program；同日晚已用 20.3155.1 实抓后解开，见下一段。**
> - **本地留存**：只看到每账号 `launch` 节流表（账号 UUID 的哈希 + 时间戳）与 safeStorage 加密的随机值；grant、challenge、响应、`n` 不落盘。字段级清单、偏移、协议细节和离线解锁器见 [Windows 设备检查复核](../lab/reports/umber-finch-re/README.zh-CN.md)（公开正文不展开）。

> **macOS 与 Windows 对比（2026-12-25）**
>
> 对照 macOS `index.chunk-1gy0z3z9.js`（9,823 B）与 Windows `index.chunk-nor0q2vm.js`（9,444 B），以及两版 worker 的加载代码。
>
> - **相同**：`umber-finch.bin` 的 SHA-256 完全一致；worker 加载代码除变量名外相同；gate、1p、组织资格、30 秒/45 秒触发和 24 小时节流一致（macOS 入口 `index.chunk-gi3tjcrw.js@~8721195`）。
> - **DeviceCheck**：`d223` 在 macOS 上由 `swift_addon.node` 生成令牌，属于 given，只在有 grant 时采集。Windows 没有对应采集器。
> - **App Attest**：macOS 在有 grant 且服务端要求时，用苹果 `DCAppAttestService` 出具证明，经加密 worker 处理后放进最终请求；同时在 `r` 里附硬件公钥的 SHA-256。Windows 对应位置是 `umberFinchStep` 多轮挑战和最多两次中间 POST，macOS 没有中间 POST。
> - **本地留存**：macOS 的 `umber-finch-2` 保存 App Attest 密钥编号、证明和时间，满 30 天后再用到时重建；Windows 创建了这个存储但没有使用。
> - **字段差异**：macOS 没有 BIOS 项（`d45`/`d46`）；`d29` 是应用所在位置，`d40` 是是否 root，`d68` 来自会话是否在本机屏幕，`d222` 是是否登录时自动打开；`d177` 同时计入键盘和鼠标按下，Windows 只计鼠标按下。
> - **推断**：传给 worker 的 `system` 在 macOS 为 3、Windows 为 4，多半是平台编号。

> **Windows 20.3155.1 实抓与解密（2026-12-25 晚）**
>
> 当日本机 1p 重新登录后，用 `network-inspector` 捕获到主进程 `net.fetch` 发出的 `device_check_token`：第一次响应 HTTP 200，包含 challenge、26 个检查项、`u=[1]` 和 `g`（894 个 base64url 字符）；最终提交 HTTP 204。`g` 解码 670 字节，前 32 字节作 AES-256-GCM key。
>
> - **解开新版载荷**：`20.3155.1` 的 `umber-finch.bin` 为 255,597 字节、4 个候选块；索引 1 通过认证，明文 62,530 字节（4 字节长度 + descriptor 814 + wasm 61,712）。
> - **离线跑通内层**：按新版 worker 的 host bridge 重建 harness，加载 20.3155.1 的原生 addon 执行 wasm；没有直接联网。本次执行 153 次原生 `ask` 查询，均未抛出异常；输出固定为 8,291 字节（查询全部返回假数据时也一样），与真实抓包的 `n` 等长只说明格式一致。运行环境是 `node.exe` 且部分输入为占位值，所以结果不代表真实 Claude 上报的内容。在 VM 内存中提取到 136 个字段的报告 JSON（32 bool / 30 int / 47 字符串 / 27 列表，`e: []`）。
> - **内层实际行为**：原生查询覆盖调试器/虚拟机迹象、已加载模块（带 Frida、MinHook、Detours、Sandboxie、Proxifier 等注入/Hook/重定向工具特征表）、进程命令行、Defender/Secure Boot/TPM/BitLocker、Windows 激活/开发者模式、MachineGuid 等机器标识、CPU/GPU/磁盘/固件、hosts 文件改写、网络/代理/RDP/SSH/域加入、代理软件标签（`clash` 由本机监听端口 7890 推断，不是进程名；`sing_box` 来源未确定）、会话/用户/环境变量等。这把结论从“外层字段清点”扩展为“外层 + 原生系统探测 + 加密报告”。
> - **输出封装**：2 字节头 + 65 字节临时 P-256 公钥 + 16 字节 IV + 16 字节未知校验/标签 + 8192 字节 AES-256-CTR 密文；ECDH 共享密钥作加密 key，服务端私钥才能解。
> - **密钥与版本**：同一个 `grant` 的 key 也能解开 `19.39161.4` 旧文件的候选块 1（明文 62,265 B、wasm 61,447 B，descriptor 相同）；所以不是“一版一钥”。文件按版本固定、内部放多个候选块，key 由服务端下发并决定解哪一块；它是否按账号/分组固定、多久轮换仍未知。
> - **仍未完全对应**：136 个 8 位 hex 字段与 153 个查询的逐项映射、尾部 16 字节算法、`random(32)` 用途、服务端使用/留存，以及 macOS/Linux 分支未实际执行。
>
> 完整过程、阶段产物和边界见 [设备检查全流程报告](device-check-umber-finch-conclusions.md)；本机原始抓包、grant、明文报告和 trace 均未入库。

### 主机名、电脑名、硬件 UUID

- **硬件 UUID**：会读 `IOPlatformUUID`，但只和账号 ID 一起算成 32 位摘要 `machine_id`。登记 Cowork 设备时连同**电脑名**上传到 `/api/organizations/{org}/cowork/remote_devices`；原始 UUID 没看到发出（`index.chunk-gi3tjcrw.js@5991240`，`ion-dist` 的 `shared-0-CVb8kmU8.js@306557`）。
- **主机名**：受信任设备登记 `Claude Desktop on <主机名> · <平台>`（`index.chunk-ik5qo7rk.js`）；远程控制还会带文件夹路径、git 分支和远端地址，该功能默认关（`index.chunk-o3xm7rjl.js@16534`）。
- MAC 地址、网卡 IP 只在本机比较网络变化，没看到上传。

### 主动使用某功能才发送

- **电脑操控**（默认关）：截图、已装和正在运行的应用名，发给模型。
- **快速改写 quick write**（默认关）：选中文字、剪贴板文字与图片、窗口标题与文字，发到 `/account/quick_write_requests`（`index.chunk-lh7cn97v.js@6500`）。
- **Cowork 反馈**：说明文字和脱敏日志包，日志默认勾选。
- 导入浏览器登录、诊断文件、支持包：只留在本机。

### 还没按发送就可能上传（网页代码）

只在随附网页里核对过，远程页面是否相同、开关是否打开都未知。

- 输入框自动补全：满 3 个字、停顿 0.3 秒，发送**输入框全文**，由服务端开关 `chat_autocomplete` 控制（`shared-21-C-os45wN.js@576251`）。
- Code 频道草稿：编辑后约 1 秒同步到服务器（`c44e31986-Ckab-fyR.js@546260`）。
- Code 输入框附件：加入时就上传，不发送会请求删除。

### 有没有检测 WebRTC 泄漏、DNS 泄漏、代理、VPN

| 问题 | 结论 | 是否上报 |
|---|---|---|
| WebRTC 泄漏 | 主进程和随附网页都没找到检测。WebRTC 只用于语音，没有配置 STUN；对不可信页面反而禁止绕过代理的 UDP | 否 |
| DNS 泄漏 | 没找到检测 | 否 |
| 公网 IP | 没找到自查。`/cdn-cgi/trace` 只取响应的 `Date` 头校时，正文不读（`index.chunk-gi3tjcrw.js@6005391`） | 否。服务端总能看到出口 IP |
| 代理 | 每次启动查一次 claude.ai 走不走代理；设备检查也读系统代理结果 | 启动性能事件只报“直连/走代理”和耗时，不含地址（`index.chunk-gi3tjcrw.js@1831255`） |
| VPN | 只在 Cowork 虚拟机启动失败或超时时诊断 | 随失败事件报有没有 VPN，名称换成摘要 |
| 地区 | 客户端没有按 IP、时区或语言判断地区，结论都来自服务端 | — |
| 第三方接口地址 | 只有 3p 模式报地址分类和清洗后的主机名 | 是，限 3p |

---

## 1. 总览：Desktop 侧风控触点

| 层次 | 机制 | 位置/证据 |
|---|---|---|
| 安装身份 | `ant-did` UUID 安装标识（随机，不由硬件算出） | `index.chunk-gi3tjcrw.js@1611083`、`@172629` |
| 客户端指纹头 | `anthropic-client-app/version/platform/device-class/total-memory-gb/os-platform/os-version` | `index.chunk-gi3tjcrw.js@1610215` |
| 自建会话主机请求头（普通登录不涉及） | `Claude-Computer-Name`（hostname）、`Claude-Login-Instance`、`Claude-Rollout`、`Claude-*` 断言头 | `index.chunk-gi3tjcrw.js@1419413`、`@4589090`、`@4590007` |
| 遥测/崩溃上报 | `/api/event_logging/v2/batch`、`/api/landfill/desktop/v1`、Datadog RUM | `index.chunk-gi3tjcrw.js@1672205`、`@2038991`、`index.pre.js@623382`（Sentry）；RUM 端点登记 `@1672578`，初始化在网页代码 |
| 设备检查 | `/api/organizations/{org}/device_check_token` | `index.chunk-1gy0z3z9.js`，见 §0.1 |
| 远程开关 | GrowthBook（哈希 key，`/api/desktop/features`）、磁盘缓存 `fcache`、硬编码兜底 | `index.chunk-gi3tjcrw.js@1752765`、`@1751281` |
| 访问判定 | `current_user_access`（`available`/`blocked_by_platform`）、`tenant_restricted` | `index.chunk-gi3tjcrw.js@2667786`、`@2669000+` |
| 登录/账号风控 | `untrusted_device`、`approval_needed`、`missing_client_attestation`、`account_on_hold`、`subscription_past_due`、`org_not_allowed` 等 | `index.chunk-gi3tjcrw.js@1424248`、`@1426647`、`@1903275` |
| 区域/边缘拦截 | 服务端判定，客户端只显示结果：`region_unavailable`、`app-unavailable-in-region`、`cf-mitigated` → `edge_blocked` | `index.chunk-gi3tjcrw.js@2668006`、`@6214358`、`@8713824` |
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
- 使用：`rp()` 提供该 UUID；`anthropic-device-id: HUe(rp())`（`HUe()` 仅清洗 ASCII 可打印字符并 trim），用于匿名拉取功能开关和更新检查（URL 参数 `device_id`）；同一 ID 还作为 `install_id` 进每条遥测、作为 Sentry 的 `user.id`
- 注意：OAuth 授权和设备检查请求的 `anthropic-device-id` **不是** `ant-did`，而是取自 claude.ai 的同名 cookie（`index.chunk-gi3tjcrw.js@1896860`、`@1945956`）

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

发送范围：claude.ai/claude.com 主站的请求，以及 `api.anthropic.com`、`api-staging.anthropic.com`、`api.claude.ai`；发往其他主机时会剥掉（`index.chunk-gi3tjcrw.js@8849840`）。

### 2.3 计算机名与窗口/会话头

`index.chunk-gi3tjcrw.js@4589090`（`Aoo()`）：`os.hostname()`，要求匹配 `^[A-Za-z0-9._+-]{1,64}$`，通过则作为 `Claude-Computer-Name` 发送到会话主机请求；不通过则省略。这个头只见于**企业自建会话主机**的请求，没看到发给 claude.ai；主机名发给 Anthropic 的途径见 §0.1。

`index.chunk-gi3tjcrw.js@1419413` 定义的一组 `Claude-*` 头（由会话主机请求类添加，`headersFor()` @4590007 等）：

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

- 正常事件每条都带账号/组织 UUID、安装 ID、CPU 型号、内存、系统版本（`index.chunk-gi3tjcrw.js@2079300`）；`TelemetryEvent.event_data` 包含 `auth { account_uuid, organization_uuid }`（用于按账号/组织聚合与同意判定，`index.chunk-gi3tjcrw.js@2066452+`）
- 故障行（fault row）@2038991 的 `metadata` 字段：`product_surface: "claude-desktop"`、`desktop_variant: "production"`、`deployment_mode: "1p"`、`app_version`、`platform`、`arch`、`os_version`（`process.getSystemVersion()` 取主版本）、`installer_variant`；`user_properties.user_id: "anonymous"`
- Sentry（主进程，`index.pre.js@623919`）：
  - `initialScope.user.id = D2()`（`installId`），`tags: { deployment_mode: "1p"|"3p", ... }`，`launch_home: "replaced"`（当路径包含 HOME 时）
  - `sendDefaultPii: false`，`includeServerName: false`（不发主机名）；但会带时区、区域设置、分辨率、开机时间
  - `crashReporter.start` 的 `globalExtra.sentry___initialScope` 包含 `name`、`version`、`installId`、`versions`（Electron/Chrome/Node/V8 等），`ignoreSystemCrashHandler: true`，`compress: true`，`rateLimit: true`
  - GPU 上下文富集（`GpuContext` enrichment，`dropGpuContext` 当禁用 GPU 时）；内存/进程占用、创建时间等也可能作为诊断数据采集（如 `readProcessFootprints`、`readOwnMemoryComposition`、`readProcessCreationTime`，`@2041000+`）

### 2.5 合规/组织身份

- 以下是合规数据保护，不是对账号的处罚。`compliance_taints`（`index.chunk-gi3tjcrw.js@1612827`）：读取 `policy_limits` 结果，`includes("hipaa")` → 触发 `restricted` 模式（`ap()` @1612181）；`coworkHipaaRestricted` 持久/内存标记；ZDR taint 亦有对应检查（`@1957466` 附近）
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
| `datadog-rum` | `disableEssentialTelemetry`（仅 3p） | `${anthropicHost}/api/v2/rum`（renderer，精确路径） ，多次失败后改发 `bGt` 中的 Datadog intake 主机。录屏采样为 0 |
| `anthropic-telemetry` | `disableNonessentialTelemetry` | `${anthropicHost}/api/event_logging/`（renderer）与 `claude.ai/api/event_logging/`（子进程 Claude Code 使用） |
| `connector-favicons` | `disableNonessentialServices` | `google.com/s2/favicons`、`gstatic.com/faviconV2` |
| `artifact-sandbox` | `disableNonessentialServices` | artifact 预览 iframe 主机（`claudeusercontent.com`），另有 cdnjs/fonts.googleapis/jsdelivr |
| `mcp-app-sandbox` | `disableNonessentialServices` | MCP App widget iframe（`*.claudemcpcontent.com`）+ 字体域名 |
| `spellcheck-dictionary` | `disableNonessentialServices` | Linux 拼写词典下载 |
| `dictation` | 无 | 语音转写自定义主机 |

这些托管键只对 3p 模式生效，普通账号登录时会被删掉（`index.chunk-gi3tjcrw.js@1668749`）。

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
  - `1p` 模式按统计 cookie 选择决定发送、扣留或丢弃；`3p` 模式默认直接发送，不看 cookie（`index.chunk-gi3tjcrw.js@2066926`）
  - `telemetry.disableNonessential` 为真 → 不上报（`"off"`），只对 3p 有效
  - `rk`/`jkn` 过滤：账号不匹配，以及 HIPAA/3p 环境下少数几个前缀的事件
  - 满 50 条或约 60 秒发一批；扣留在内存里的上限是 500 条；批大小上限（`kx`）与重试/回退；断网/429/4xx 时按策略丢弃或留存（上限 20 批 / 500 行 / 2 MiB / 24 小时）
- 元数据清洗：`nkn()` 在组织合规状态未确认时剔除 `error_message`；确认没有 HIPAA/ZDR 限制后会保留清洗过的文字，少数事件从不剔除
- 同意状态：`anthropic-consent-preferences` cookie 解析（`analytics`/`marketing` 的 `granted`/`refused`/`unset`，以及 `CONSENT_DECISION_OPT_IN` 结构，`@1892602`、`@2042328`），用于判定能否发送分析类事件
- 另有“故障行”（fault row）单发通道（`@2038991`）：`POST /api/event_logging/v2/batch`，`credentials: "omit"`，`redirect: "error"`，`user-agent: Claude/1`、`x-service-name: claude_desktop`，`TelemetryEvent` 的 `user_properties.user_id: "anonymous"`，5 秒超时，同一事件每次启动最多 5 次（一小时只用于时间取整）；`x-claude-desktop-fault-row` 是内部标记，发出前去掉。关掉统计后仍会发送

### 3.3 崩溃/错误上报（Sentry → landfill）

`index.pre.js@621000-626000`：

- DSN 哨兵：`https://2f98127cbffe4740b1f767a2de77d23b@sentry.invalid/4507368973008896`（打包态实际走自定义 transport，把请求导向 `https://claude.ai/api/landfill/desktop/v1`；`crashReporter.start` 的 `submitURL` 即该地址）
- `sendDefaultPii: false`；`beforeSend` 做 PII 清洗、环境终止事件重分类、凭据错误标签化（`custom3p_credential`）、告警降级、去重；`beforeSendTransaction` 类似；`beforeBreadcrumb` 过滤
- Crashpad 原生转储：使用 `crashReporter.start`，Crashpad 直传默认关，由远程开关启用；Sentry 附带转储是另一条路，1p 默认可用，见 §0.1；启动时若存在 crash dumps 且无法清理/有标记，则**阻断本次启动的 Sentry 外发**（`Sentry egress blocked for this launch: a crash-dumps marker ...`）；`__sentryDwocDropDisabled` 等 latch
- 受 HIPAA/ZDR 约束时：启动时清除/禁用 crash dumps 与离线队列（`coworkHipaaRestricted`、`restrictedAtSeed` 等）
- 离线队列：`userData/sentry/queue/queue-v2.json`（损坏会被清理）；`sentry/scope_v3.json`
- `transport` 的自定义 `shouldSend`/`shouldStore` 做的是 HIPAA/ZDR/自持密钥等合规拦截，没看到用户的统计选择参与

### 3.4 OAuth/授权请求头

`index.chunk-gi3tjcrw.js@~1938000`（`POST .../authorize`）：

- `anthropic-version: 2023-06-01`
- `Content-Type: application/json`
- `anthropic-client-platform: desktop_app`
- `anthropic-client-version: <app version>`
- `anthropic-device-id: <claude.ai 同名 cookie 的值>`（若有；不是 `ant-did`）
- 需要验证时，body 另带 `client_attestation`（hCaptcha 结果或错误码）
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
| 响应头有 `cf-mitigated` 或 `content-type` 不含 json | `edge_blocked`（代理或防火墙改写响应也会落到这里，不等于账号被限制） |
| 其他 | `refused` |

- 会话请求（`WW.send` @4589918）：403 且 `x-claude-error-code: app_access_blocked` → 记录 `lOn()`。这是**企业自建会话主机**不让此应用使用，与地区或账号封禁无关；响应头 `x-claude-error-code` 在标准化响应中被剥离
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
| `untrusted_device` | 403 `error.details.error_code` 或 `error.resource` | 远程会话的受信任设备检查；客户端登记设备后重试，不影响普通登录 |
| `session_stale_relogin` | `GET /authorize` 报 “this sign-in as too old” | 过期登录，需要重新登录 |
| `subscription_past_due` | 订阅逾期 | 订阅/计费状态阻断 |
| `org_not_allowed` | **客户端本地判断**：比对托管配置或保存的组织锁 | `Unable to start session. Your organization is not allowed on this computer.` |
| `missing_client_attestation` | 缺少客户端证明（attestation） | 走 Approve/授权流程（见 §5.3） |
| `approval_needed` | **客户端本地状态**：验证步骤已启用而还没通过 Approve 页 | `Unable to start session. Claude needs a quick security check. Open a new session in the Code tab, approve Claude, then try again.` |
| `bound_unattested` | 远程会话 403 的 `sub_reason` | 出现时不走设备登记重试，按拒绝处理 |
| `oauth_authorize_not_permitted` | OAuth 授权不被允许 | 作为被拒状态 |
| `account_on_hold` | `invalid_grant` 的 `error_description` 或错误文本 | 服务端判定；主进程识别后取出 `TS-…` 参考号。`/restricted` 是网页自己的页面，可查看原因和申诉 |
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
- 允许通过 Approve 页面/新会话确认后继续（用户提示见 §5.2）；登录时取得的 hCaptcha 结果（在本机内存约保留 75 秒，`Emn=75e3`，不是令牌的官方有效期）在 `Vv` 映射中按 `clientId+scope` + `accountUuid` 绑定缓存
- `oauth_authorize_not_permitted` 与 `missing_client_attestation` 的失败会被 `keptRefusalMaxAgeMs`（或 1/0 特定状态）保留，避免重复弹窗；某些状态在登录结果或 token cache 改变后清空
- 另有 `waitsForClick`/`stepServed`/`siteKey`/`checksSiteUrl` 等站点验证 UI 状态（`Uv`）

### 5.4 组织策略/合规（Desktop 侧）

- `compliance_taints`（`policy_limits` 返回）：`hipaa` / `zdr` 等 → `ap()` 切换为 `restricted`；HIPAA/ZDR 模式下禁用/清理部分本机数据与外发能力（crash dumps 清除、Sentry egress 阻断、`coworkHipaaRestricted`、ZDR 检查 `@1957466`）
- `index.chunk-gi3tjcrw.js@~2548000` 起还有多处 `current_user_access` 引用（组织访问判定在多个功能路径被复用）
- 数据留存/历史：`sessionRetention`（chatDays/coworkDays/codeDays/legalHold 等，见 managed config）

### 5.5 组织标记（`taint`）

> 2026-12-25 补充，只核对了 macOS 19.39161.7。

服务端在组织信息的 `capabilities` 列表里下发标记，大多以 `taint:` 开头，客户端据此收紧行为。它们来自服务端，不是用户能打开的隐私选项。客户端代码没有解释标记的含义，注明“推测”的只是按名称理解。

| 标记 | 含义 | 代码里看到的作用（节选） |
|---|---|---|
| `taint:hipaa_regulated` | 受美国医疗隐私法 HIPAA 监管 | 触发多处限制 |
| `taint:ferpa_regulated` | 受美国学生教育隐私法 FERPA 监管 | 与教育类套餐一起判断 |
| `taint:claude_code_zdr` | Claude Code 零数据保留 | 使用统计不带 Claude Code 的错误文字，停用 Sentry；会话不能转到云端 |
| `taint:cmek` | 客户自己管理加密密钥 | 会话不能转到云端 |
| `taint:internal_limited_retention` | 限期保留数据（推测为内部用） | 会话不能转到云端 |
| `taint:ant_hipi` | 不明 | 会话不能转到云端 |
| `taint:legal_ops` | 法律业务（推测） | 和零保留等标记一起判断 |
| `taint:disable_product_feedback` | 关闭产品反馈 | 参与账号类型判断 |
| `taint:aws_managed`、`taint:gcp_managed` | 通过 AWS / Google Cloud 管理 | 识别托管组织 |
| `taint:hybrid_3p` | 企业版，使用第三方推理 | 套餐名显示为 “Enterprise 3P” |
| `taint:limit-to-service-terms-…` | 限定适用某种服务条款（推测） | 多处判断会忽略它，不当作限制 |
| `zero_retention_lock` | 锁定零保留 | 与 `taint:` 标记同等对待 |
| `retain_restricted_pii` | 与受限个人信息的保留有关（推测） | 同上 |
| `no_anthropic_human_review_enabled` | 不允许 Anthropic 人工查看（推测） | 同上 |

名称里带 `hipaa` 或 `fedramp`（美国政府云安全标准）的能力也按标记处理。

**对设备检查的影响**：账号所属的组织里，只要有一个符合下面任一条，设备检查就不运行（`zwn` @2023185，经 `gnn` 供 `index.chunk-1gy0z3z9.js` 使用）：

- 有上面任何一个标记，`taint:limit-to-service-terms-…` 除外
- `data_retention` 不是 `default`，或者没有读到
- 使用客户自己管理的密钥，或者无法确认没有使用
- 能力列表为空，或者组织信息没有读到

普通个人账号一般没有这些标记，这是按名称和用途作的推断，没有用实际账号核对。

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
- 本次 REA 提取时，`node_modules/@ant/claude-native/claude-native-binding.node` 的解包文件摘要与 ASAR 索引声明不一致（`record-and-continue` 才成功提取）；这说明打包后原生文件被签名/后处理过，原因没有确认
- 更新/更新包另有校验：错误分类 `squirrel_checksum`、`desktop_download_checksum_mismatch`（含 `cc_`/`vm_` 前缀与 resumed 状态）、代码签名 `SQRLCodeSignatureErrorDomain` / `own_signature`。这些是更新失败时的**错误分类名**，不是应用在检查自己（`index.chunk-gi3tjcrw.js@2036212`、`~2037000`）
- JS 里没找到应用检查自己是否被改过、或上报改动的代码；原生模块的签名函数没有全部追完
- 也没找到虚拟机检测；调试状态用于拒绝自动填充密码，设备检查把 DevTools/inspector 三态交给加密组件（Windows 19.39161.4 复核）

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
| 运行形态 | Bun standalone 单文件 | Electron 主进程 + 本地壳页面 + 远程 claude.ai 页面（3p 模式用随附 ion-dist） |
| 安装标识 | `~/.claude.json` 的 `userID`（8-128 位 `[A-Za-z0-9_-]`） | `userData/ant-did`（base64 UUIDv4，0600） |
| 机器标识 | 没有；硬件 ID 读取是未调用的库代码 | 按账号由硬件 UUID 算出的 `machine_id`，只在登记 Cowork 设备时上传；另有内存档位等 `anthropic-client-*` 头 |
| 特性开关 | GrowthBook `/api/eval-authed/sdk-…`，明文 `tengu_*` 名称 | GrowthBook `/api/desktop/features`，DJB2 哈希后的数字 key + 硬编码默认表 + fcache 磁盘缓存 |
| 遥测端点 | `/api/event_logging/v2/batch`、`/api/claude_code/metrics` | `/api/event_logging/v2/batch`（`x-service-name: claude_desktop`）、`/api/landfill/desktop/v1`（crash/Sentry）、`/api/v2/rum`（Datadog RUM） |
| 账号风控 | `account_on_hold` + `claude.ai/restricted`、OAuth 吊销类错误 | 同上 + `untrusted_device`、`approval_needed`、`missing_client_attestation`、`subscription_past_due`、`org_not_allowed`、`oauth_authorize_not_permitted`、`bound_unattested`、令牌签发频控等 |
| 组织策略 | `policy-limits.json`（HIPAA/ZDR taint 表）+ managed-settings | 同一 `policy_limits` taint 体系 + 庞大的 Desktop managed config schema + `current_user_access`（`blocked_by org_policy/anthropic`） |
| 安全分类器 | auto-mode（HARD/SOFT BLOCK）与 handoff 分类器 | Desktop 自身侧重登录/会话/组织访问；Code 标签页仍调用内嵌/下载的 Claude Code 运行时（见 CLI 篇） |
| 完整性 | 发布清单 RSA 签名 + 校验和 | ASAR 完整性声明、Squirrel 更新签名/校验和、更新降级防护 |
| 区域拦截（服务端判定） | 只有固定提示文字 | `region_unavailable`、`app-unavailable-in-region`、`cf-mitigated` → `edge_blocked` |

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
| 组织标记（§5.5） | `index.chunk-gi3tjcrw.js@1882627`、`@1949702`、`@1951499`、`@1958063`、`@2023002`、`@2023185`、`@3185852`；`index.chunk-bj6s9qxd.js@3269`、`index.chunk-h6ggtfos.js@57985` |
| Managed config schema | `managedConfigSchemas.js@468916`、`@469421`、`@280593`、`@381659`、`@423127`、`@367080`、`@353290` |
| 更新/校验和错误分类 | `index.chunk-gi3tjcrw.js@2036212`、`@~2037000` |
| IPC 发送方校验 | `index.chunk-gi3tjcrw.js@6213300`、`@2037289` |
| 权限/下载/导航守卫 | `index.chunk-gi3tjcrw.js@3044856`、`@6153000`、`@2274280`、`@3164025` |
| 设备检查 | macOS 19.39161.7：`index.chunk-1gy0z3z9.js`；Windows 19.39161.4：`index.chunk-nor0q2vm.js`；Windows 20.3155.1：`index.chunk-e7pacadj.js`；全流程见 `docs/device-check-umber-finch-conclusions.md`，旧版静态复核见 `lab/reports/umber-finch-re/` |
| `machine_id` / 校时 | `index.chunk-gi3tjcrw.js@5991240`、`@6005391` |
| 启动代理状态 | `index.chunk-gi3tjcrw.js@1831255`、`@1821494` |
| OAuth 设备 ID 来源 | `index.chunk-gi3tjcrw.js@1896860`、`@1945956` |
| 本地执行同意页 | `.vite/build/localExecConsent.js`、`.vite/renderer/local_exec_consent/` |
| ASAR 完整性声明 | `/Applications/Claude.app/Contents/Info.plist`（`ElectronAsarIntegrity`） |

### REA 复现命令

```bash
npx rea-agents@6.10.1 inspect-artifact /Applications/Claude.app/Contents/Resources/app.asar \
  --integrity-policy record-and-continue --detail summary \
  --evidence_output /tmp/rea-claude-desktop/inspect-bundle.json --format json

npx rea-agents@6.10.1 extract-artifact /Applications/Claude.app/Contents/Resources/app.asar \
  --integrity-policy record-and-continue --output-root /tmp/rea-claude-desktop/extracted --format json

cd /tmp/rea-claude-desktop/extracted/.vite/build
grep -rIn "anthropic-client-device-class\|ant-did\|current_user_access\|account_on_hold" --include='*.js' . | head
```

---

*本文只记录从 Desktop 客户端静态代码中观察到的身份/遥测/策略/访问判定与客户端安全逻辑及证据位置；不覆盖服务端判定，也不包含反欺诈/反机器人组件的内部实现与任何规避方法。*
