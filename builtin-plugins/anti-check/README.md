# anti-check

LiteLoaderCC 内置插件。用来 mock 设备检查（`device_check_token` / `umber-finch`）的两类返回值：

1. **外层 facts**：`sync.r` JSON 里的 `d1..d68` 字段（请求发出前修改）。
2. **内层原生查询**：heavy-work worker 里 wasm 调用的 `umberFinchAsk(key, query, arg)` 返回值。
3. **内层 given 上下文**：保持第一次响应 `v` 列表不变，在任务消息进入 wasm 之前替换直接传给 wasm 的 given 值（d10/d25/d28/d31/d129/k/d130/d176/d177/a/b/d222），以及通过主进程 native hook 用软件 P-384 密钥生成 d39 证明，避免直接删字段造成 `v` 与上报不匹配。
4. 先用内置的已知可解密密钥（前 32 字节）尝试解密当前 Claude 的 `resources/umber-finch.bin`；若当前版本解密失败，自动等待并捕获 `device_check_token` 响应里的 grant，取前 32 字节持久化后再次尝试。面板展示密钥来源、密钥和解密状态。
5. 记录每次原样放行的外层 facts / 原生查询值，让设置页在“原样”模式下也能看到最近一次真实值。
6. **Claude Code CLI 上报改写**：通过 `network-inspector` 的 CLI 代理读取同一份运行时配置，在转发前改写 `/api/event_logging/v2/batch` 遥测和 `/v1/messages` 请求中的设备/会话/本地画像字段；与桌面端共用 `antiBlock` 总开关。

没有匹配规则时直接放行；不改 `device_check_token` 之外的请求。

## 安装与生效

插件在 `builtin-plugins/anti-check/`，构建安装器时会自动打包。手动使用时把整个目录复制到插件目录（Windows 默认 `%APPDATA%\LiteLoaderCC\plugins\anti-check`），然后**重启 Claude**。

- `net.fetch` hook 和 `worker hook` 都在插件主进程加载时安装。
- 之后在 Claude 设置窗的 **LiteLoaderCC → anti-check** 里改设置即时生效，不用再重启。
- worker 每次 `umberFinchAsk` 都会检查插件目录旁的 `anti-check-runtime.json` 的修改时间（mtime），只有变化时才重读（主进程在设置变更后原子重写）。插件目录不可写时回退到 `%APPDATA%`/userData 下的同名文件。worker 还会把原生补丁结果写到旁边的 `anti-check-runtime.json.status.json`（设置页状态里显示为“worker 原生补丁”）。

## 设置页

- 面板分成两个一级区块：**桌面端设备检查** 和 **Claude Code CLI**。桌面端内部再把 **Umber Finch 模块**（内层 given、内层原生查询、高级原始覆盖）单独标出，外层 facts 放在它前面；两边字段不会混在一起。
- **启用 Anti-block（桌面端 + CLI）**：总开关，新安装时默认关闭，同时控制桌面 device-check hook 和 Claude Code CLI 上报改写；关闭时全部透传。打开且尚无规则时会自动生成一套固定随机配置，避免只切开关却没有实际屏蔽桌面字段。
- **生成随机配置**：从相互配套的普通桌面环境中随机生成一套（CPU/内存/主板/BIOS/GPU/Windows 版本构建号相互配套），把 GUID、安装时间等身份字段固定下来；**开机分钟数 fact.d13、BootId 保持“原样”透传**（随真实时间/重启自然变化），5 秒键鼠输入计数 `d176/d177` 使用每次请求重新采样的随机模式，避免固定值暴露合成痕迹；同时给内层 given 设置安全默认（d10=false、d25=000、d28=false、d31=dpapi、d129=2 + 随机 k、d130=false、a=自然用户名路径、b=DIRECT），并开启 d39 软件证明。固定字段生成后每次检查不会变化；再次点击会换一套。**全部恢复原样**会清空规则并关闭 Anti-block。
- **真实硬件候选表**：`hardware-data.cjs` 收录 247 个常见桌面 CPU（过滤了低功耗 T 系列、嵌入式 B/E/GE 型号和插槽不匹配的 HEDT X/XE 型号）、409 块真实主板（带 socket 和主板 tier，MSI 只保留 `MS-7xxx` SMBIOS 型号）、99 个现代桌面独立 GPU（真实 PCI vendor:device ID，带 tier 和驱动分组）和 11 档 4 GB 倍数内存容量（8~256 GB）；CPU 与主板按 socket+定位匹配，GPU 与驱动分组严格匹配（RTX 50 只配 572.16+，Arc B 只配新驱动），内存和硬盘容量按 CPU 定位与主板平台上限约束。数据来源见文件头注释：Wikipedia 的 AMD Ryzen / Intel Core desktop 列表、Pangoly 主板库和 pciutils 的 `pci.ids`。
- **面板头部状态**：显示解密状态（完整载荷已解密 / 等待密钥 / 密钥不匹配 / 未找到载荷）、Claude 版本与载荷信息、三个 hook 状态（✓ / ✕ / … 图标）、外层改写/启用规则计数，以及 32 字节密钥（HEX + base64url，可复制）。加密文件含多个互斥候选块，只需解密一个块就已还原完整载荷；面板会显示“命中候选块 2/4”。
- **默认值取向**：生成随机配置时，对隐蔽不利的项取 false/干净值（远程调试器、Wine、VM 特征、Defender 被动/关闭、hosts 改写、DevTools、非默认 userData、非公共 TLS 根、代理等为 false/干净）；单项“随机”的安全相关默认值也改为 false/正常。
- 每个可 mock 字段都有三种模式：
  - **原样**：不覆盖，走原值。
  - **随机**：每次请求/原生查询生成一个新值。
  - **手动**：使用输入框中的值。
  - 输入框在所有模式下都会展示：原样模式显示最近一次观察到的真实值（只读），随机模式显示提示，手动模式可编辑。没有观察到真实值时显示“尚未观察到原样值”。
- **高级 → 原始查询覆盖（JSON）**：数组，每项 `{ "match": "...", "encoding": "hex|base64|utf8|utf16le|null", "value": "..." }`。
  - `match` 可以写完整 `ask` 查询，也可以写以 `*` 结尾的前缀。
  - 原始规则优先于内置字段。
  - `encoding: "null"` 返回 `null`（用于模拟 `k|...` 查询发现注册表键不存在）；`utf16le` 会自动补 NUL 结尾。
  - 其余没有列在设置页里的原生查询，可以通过这里覆盖。
  - 限制为最多 50 条、正文合计约 48 KB；条目必须是对象。
  - 没有已保存的原始规则时，文本框默认列出一组真实查询格式示例（`utf16le` / `hex` / `utf8`）；`value` 留空的示例不会保存或生效，填入值后才会成为有效规则。

### 设置页 UI

设置页用 `ui.group / ui.row / ui.select / ui.text / ui.toggle / ui.button` 构建，和 `liteloader-home` 风格一致；section 标题字号 16px、加粗。每行右侧是模式选择框 + 值输入框；当模式为“随机”时输入框只读并提示“每次随机生成”。

## 可 mock 的字段

### 外层 facts

`d1` 系统版本、`d2` 构建字符串、`d3` 架构、`d4` ARM 转译、`d5` CPU 型号、`d6` 核心数、`d7` 内存 MB、`d8` GPU 列表（逗号分隔）、`d9` GPU 驱动、`d12` 色深、`d13` 开机分钟、`d22` 电池供电、`d24` 锁屏、`d29` 安装渠道、`d40` 管理员、`d45` BIOS 产品名、`d46` BIOS 厂商、`d59` 主目录卷 GB、`d68` 远程会话。

### 内层原生查询

- **机器标识/系统**：`MachineGuid`、`SQMClient\MachineId`、`ProductId`、`HwProfileGuid`、`InstallationType`、`EditionID`、`BuildLabEx`、`CurrentBuildNumber`、`UBR`、主/次版本号、`InstallDate`、`BootId`、`NtpServer`、W32Time `Type`、`SystemStartOptions`。
- **安全状态**：Secure Boot、Defender 服务运行/PassiveMode/DisableRealtimeMonitoring/TamperProtection、WinDefend Start、BitLocker BootStatus、RDP `fDenyTSConnections`、代码完整性策略。
- **虚拟机特征**：VMware/VirtualBox/QEMU/Parallels/Xen/AWS/GCE/Azure 的服务键与 `SOFTWARE\Microsoft\Virtual Machine\Guest\Parameters`。关闭时返回 `null`（不存在），打开时返回非空文本。
- **调试/兼容层**：`CheckRemoteDebuggerPresent`、`ntdll!wine_get_version`。
- **hosts 改写**：覆盖 `K|SystemRoot/System32/drivers/etc/hosts|...` 返回的匹配行；空字符串表示没有改写。
- **given 上下文**：`d10` GPU 加速禁用、`d25` DevTools/Inspector 三位状态、`d28` 非默认 userData、`d31` 安全存储后端、`d129` 本地随机值状态、`k` 16 字节本地随机值、`d130` 非公共 TLS 根、`d176/d177` 输入计数（随机配置下每次请求重新采样）、`a` userData 路径（自然用户名）、`b` 代理字符串、`d222` `--startup` 启动、`d39` 软件 P-384 硬件证明。任务消息拦截器会保留第一次响应 `v` 列表，只替换 worker 实际收到的 given 值。

更复杂的原生返回（模块枚举、固件表、TCP 表、Token 组成员、单字母命令等）没有内置字段，可用“原始查询覆盖”按实际返回格式写十六进制/Base64。TCP 监听端口类代理检测（`GetExtendedTcpTable`）目前仍不在内置字段中；given 中的 `b` 代理字符串已内置为可替换项。

## CLI 上报改写

`anti-check` 提供 `cli-transform.cjs`，由同级 `network-inspector` 的 Claude Code 代理在请求转发前调用。它读取同一份 `anti-check-runtime.json`，只有当 `antiBlock` 为 true 且 `hostPid` 等于当前 Electron 主进程 PID 时才生效，避免插件禁用后残留配置误触发。

设置页的 **Claude Code CLI** 区块有以下开关（随机配置会全部固定为 true；设为“原样”会写入显式 pass 规则，关闭对应改写）：

- `cli.rewriteDeviceId`：替换遥测和 `/v1/messages` 中的 `device_id` / `rh`
- `cli.rewriteProcess`：合成 `process` 内存/CPU 画像
- `cli.rewriteEnv`：归一化 `env` 里的 CI/远程/特殊环境标志
- `cli.rewriteInit`：归一化 `tengu_init` 仓库/权限/MCP 画像
- `cli.rewriteFlags`：归一化 `tengu_cli_flags`
- `cli.rewritePermissions`：归一化 `permissionMode` / `permission_mode`
- `cli.redactPaths`：替换 metadata/路径里的用户名

- **`POST /api/event_logging/v2/batch`**：
  - `device_id` 统一替换成持久化假 64 位 hex；`rh` 替换成假 16 位 hex。
  - `session_id`、`event_id`、`cc_prompt_id`、`queryChainId`、`user_message_uuid`、`tool_use_id` 以及各种内容/工具哈希保留原值：它们是正常的会话/请求关联 ID，不是设备指纹，改动反而会造成与对话内容或服务端日志不一致。
  - `process`（base64 内存/CPU JSON）替换成合理的合成数值。
  - `env` 中 `is_ci / is_claubbit / is_github_action / is_claude_code_action / is_claude_code_remote / is_conductor / is_local_agent_mode` 归零。
  - `additional_metadata` 递归改写 `device_id/rh`、权限字段以及路径里的用户名；会话/请求关联 ID 和内容哈希保持原样。
  - `tengu_init` 中仓库/权限/MCP 画像归一化为普通开发者形态（无 docker/secrets/private registry/移动项目等；GitHub remote；默认权限；0 MCP）。
  - `tengu_cli_flags` 归一化为无参数启动。
- **`POST /v1/messages`**：
  - 只替换 `metadata.user_id` 里的 `device_id`；`session_id`、请求头 `X-Claude-Code-Session-Id`、`account_uuid` 全部保留原值，保持正常的会话关联和登录态一致。
  - `messages`、`system`、`tools`、模型参数和正文完全不动。
- **Profile**：假 `device_id/rh` 持久化在 `<pluginHome>/anti-check-cli-profile.json`（0600），保证跨请求稳定。

### 与桌面端随机配置保持一致

- 桌面端规则 `fact.d3` 固定为 `x64` / `arm64` 时，同步改写 CLI `env.arch` 和 `/v1/messages` 的 `X-Stainless-Arch`。
- 桌面端规则 `fact.d7` 固定为 N MB 时，CLI `process.constrainedMemory` 同步为 `N * 1048576` 字节；`fact.d7` 为原样时保留真实 `constrainedMemory`。
- 同一份 `anti-check-cli-profile.json` 同时用于：
  - CLI 遥测 / `metadata.user_id` 的假 64 位 `device_id` 和假 16 位 `rh`
  - 桌面端 `device_check_token` 请求头 `anthropic-device-id` 的假 UUID（由同一 profile secret 确定性派生）
- 桌面随机配置里的 CPU/GPU/BIOS 等字段目前不出现在 CLI 遥测中；若未来 CLI 增加对应硬件字段，需要继续从同一套桌面规则映射。

注意：`network-inspector` 的 CLI 代理只拦截由 Claude 启动器/主进程派生的 `claude.exe`（需开启其 `cli` 监控）；在系统终端里直接运行的 `claude` 若没有继承代理环境变量，不会经过这一层。

## 对其它插件暴露的 RPC

在渲染层或其它插件里：

```js
await claudePlugins.invoke('anti-check', 'getCatalog');
await claudePlugins.invoke('anti-check', 'getState');
await claudePlugins.invoke('anti-check', 'setFlag', 'enabled', true);
await claudePlugins.invoke('anti-check', 'setRule', 'fact.d1', { mode: 'fixed', value: '10.0.26200' });
await claudePlugins.invoke('anti-check', 'setRule', 'inner.machineGuid', { mode: 'random', value: '' });
await claudePlugins.invoke('anti-check', 'setRules', {
  'fact.d5': { mode: 'fixed', value: 'AMD Ryzen 7 9800X3D 8-Core Processor' },
  'inner.vmPresence': { mode: 'fixed', value: 'false' },
});
await claudePlugins.invoke('anti-check', 'setRawRules', [
  { match: 'f|kernel32|IsProcessorFeaturePresent|21|0|', encoding: 'hex', value: '00000000000000000000000000000000' },
]);
await claudePlugins.invoke('anti-check', 'generateRandomProfile');
await claudePlugins.invoke('anti-check', 'resetAll');
await claudePlugins.invoke('anti-check', 'refreshCrypto');
await claudePlugins.invoke('anti-check', 'copyKey');
await claudePlugins.invoke('anti-check', 'getStatus');
```

规则格式：

```js
{
  mode: 'pass' | 'random' | 'fixed',
  value: '用于 fixed 的字符串；bool 可写 true/false，int 写数字，list 用逗号分隔'
}
```

设置保存在 `<pluginHome>/plugin-host.json` 的 `settings['anti-check']`；主进程另外把 worker 需要的部分写到 `<pluginHome>/anti-check-runtime.json`（插件目录之外，避免被 `include_dir!("builtin-plugins")` 打进安装器）。运行时的其他文件：

- `anti-check-key.json`：捕获到的 32 字节密钥（HEX/base64url、捕获时间、来源）；只保存捕获结果，内置已知密钥写在 `main.cjs` 的 `BUILTIN_KEY_HEX` 中。
- `anti-check-proof-key.pem`：d39 软件证明使用的持久化 P-384 私钥（首次需要时生成）。
- `anti-check-runtime.json.observed-facts.json`：外层原始 facts 的最近值。
- `anti-check-runtime.json.observed-inner.json`：worker 中通过原样放行的原生查询最近值。
- `anti-check-runtime.json.observed-given.json`：worker 收到的原始 given 最近值。
- `anti-check-runtime.json.status.json`：worker 原生补丁状态。
- `anti-check-cli-profile.json`：CLI 假设备 ID、rh 和 HMAC 密钥。

## 实现

- `catalog.cjs`：可 mock 字段、随机生成器、类型解析与原生返回编码。
- `hardware-data.cjs`：CPU、主板、GPU、驱动版本和内存容量的真实候选表。
- `mock-core.cjs`：worker 侧规则匹配与 `umberFinchAsk` 包装。
- `worker-hook.cjs`：由 `utilityProcess.fork` 注入 heavy-work worker，先 patch `@ant/claude-native` 的 `umberFinchAsk` 和任务 MessagePort 的 given，再加载原 worker。
- `decrypt.cjs`：尝试每个候选 AES-256-GCM 块并解析解密后的 descriptor + wasm。
- `proof.cjs`：纯 JS P-384 ECDSA（对预计算 SHA-384 digest 签名），供 d39 软件证明使用。
- `cli-transform.cjs`：CLI 遥测和 `/v1/messages` 标识字段改写器，由 `network-inspector` 的 CLI 代理加载。
- `outer.cjs`：纯函数，修改 `sync.r` facts（旧响应过滤函数保留用于兼容，主流程不再调用）。
- `main.cjs`：安装 `electron.net.fetch` 和 `electron.utilityProcess.fork` hook，负责设置持久化与 RPC。
- `renderer.js`：LiteLoaderCC 设置页。

## 已知限制

- 只针对 Windows 版当前观察到的查询格式；Claude 升级后若查询或返回缓冲布局变化，需要按新版本复核。
- 只 hook `heavyWorkWorker` 里的 `umberFinchAsk`；其它 worker/进程如果也执行设备检查查询，不在此插件覆盖范围。
- `d10/d25/d28/d31/d129/k/d130/d176/d177/a/b/d222` 等 given 字段通过拦截 worker 任务消息修改；d39 通过主进程 native `hardwareKeyGetOrCreate/hardwareKeySign` hook 用软件 P-384 密钥签名。
- `inner.remoteDebugger` 的 16 字节缓冲布局是按 `CheckRemoteDebuggerPresent` 当前返回结构构造的；若实际检查逻辑变化，可用原始查询覆盖调整。
- d39 软件证明的包格式和签名已验证（P-384 SPKI + DER 签名，签名输入为 SHA-384 digest），但无法确认服务端是否会额外验证硬件背书/密钥注册；若严格校验硬件证明，服务端可能判定失败。可在对应字段把“用软件密钥生成 d39 硬件证明”切回原样。
- 主进程 `hardwareKeyGetOrCreate/hardwareKeySign` hook 只拦截 alias 以 `umber-finch` 开头的调用；其它硬件密钥用途保持原样。
- 第一次响应 `v` 不再被本插件过滤；如果之前版本在设置里留下过 `hideContext/hideAttestation`，新版本会忽略它们，不会再造成字段缺失。
- 修改 `sync.r` 不会重算客户端的其它字段；如果服务端交叉校验外层 facts 与内层报告，仍可能看出差异。
- 单项“随机”仍可能让不同字段不配套；需要自然结果时使用“生成随机配置”或少量“手动”值。
- `net.fetch` hook 只解析 `init.body` 为字符串或 Buffer 的请求；若未来客户端改用 `Request`/流式正文，会直接放行。
- 安装器重新构建后需要在插件目录里重新复制本插件并重启 Claude；`worker-hook` 需要在 Claude 启动时由主进程注入，不能对已经运行的 Claude 热加载。
- 当前已在真实 Electron 主进程验证两个 hook 的安装，并在 Node 里验证了 `worker-hook` 对原生 addon 的补丁；尚未在 20.3155.1 的真实 1p 登录流程里端到端跑过一次完整检查。首次使用后看设置页的“worker 原生补丁”状态或 `plugin-host.log`。
- 解密状态只在插件加载、捕获到 grant 或点击“刷新状态”时重新检测；如果面板打开时刚触发 device_check，点一下“刷新状态”即可看到新密钥和解密结果。
- 不要把 `anti-check-runtime.json`、`anti-check-key.json`、`.observed-*.json`、`.status.json` 或真实抓包日志提交到公开仓库。
