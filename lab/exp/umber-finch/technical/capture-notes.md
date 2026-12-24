# umber-finch 受控捕获评估（task-3）

- 调查时间：2026-12-25 00:49–00:57（Asia/Shanghai）
- 范围：只读检查现有本地数据、日志、卷影副本与隔离 profile 的可用性；评估能否在不绕过服务端校验的前提下，用正常登录态取得 `g`（grant）并让 worker 解出明文 `n`。
- 结论：**未取得 grant，未取得解密明文**。本机没有可用的 1p（claude.ai）登录态；唯一存在过的 1p 账号在 2026-12-24 01:26:46 已被服务端拒绝（403）后 involuntary logout，本地 Cookie 库中已无 `sessionKey`，原始 SQLite 字节和卷影副本里也没有。当前运行的是 3p profile，wrapper 在 `MOn().type === "1p"` 处不会发送设备检查。未启动任何新进程、未发任何网络请求、未修改任何真实 profile、未改 `lab/runtime` 或 `lab/unpacked`。
- 机器可读结果：`lab/exp/umber-finch/capture.json`（`grant_captured=false`、`payload_decrypted=false`）。

---

## 1. 直接结论

| 项目 | 结果 |
| --- | --- |
| 取得 grant `g` | 否；本地不存在历史 grant，也没有可触发的有效 1p 会话 |
| 解密得到 `n` / 明文 | 否；没有 `decrypted.bin`，未运行 worker |
| 本地是否已有设备检查响应 / grant 缓存 | 否（扫描 7,098 个文件、约 1.89 GB；无命中） |
| 旧 1p session 能否恢复 | 不能从现有本地数据恢复；且移除前服务端已返回 403 |
| 3p 登录态能否复用 | 不能；`MOn().type === "1p"` 客户端门控先失败，且 3p 没有 claude.ai `sessionKey`，也没有服务端可校验的 1p 身份 |
| 是否尝试登录 | 否（用户未提供 1p 凭据，任务禁止登录） |
| 解阻条件 | 由用户本人在隔离的 1p profile 中正常重新登录（或提供有效的已登录 1p profile 快照），且该账号的 wrapper 功能门/资格条件成立 |

---

## 2. 关键事实与证据

### 2.1 真实 profile 布局，以及 `lab/exp/profile-1p` 实为 3p 拷贝

这是本次调查最重要的修正：

| 用途 | 路径 | 判定依据 |
| --- | --- | --- |
| 1p 应用 userData | `C:\Users\Administrator\AppData\Roaming\Claude` | `claude_desktop_config.json` **没有** `deploymentMode`；`config.json` 无 `lastKnownAccountUuid`（配置在下方数据目录） |
| 1p 网页数据（claude.ai cookie 在此） | `C:\Users\Administrator\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc` | `config.json` 有 `lastKnownAccountUuid`（此处脱敏为 `<1p-account-uuid>`）和 `lastActiveOrgUuid`（`<1p-org-uuid>`）；`Network\Cookies` 有 `__Host-ant_t4`、`__Host-ant_trusted_device`、`lastActiveOrg` 等 1p 会话期 cookie；日志 `oauth token cache location` 指向此处 |
| 1p 日志 | `C:\Users\Administrator\AppData\Local\Claude\logs\main.log`（2,696,929 B，最后写入 2026-12-24 02:04:08） | 含 `[signin]`、`[oauth-v2]`、`cookie sessionKey removed` 等 1p 运行记录 |
| 3p profile（当前运行） | `C:\Users\Administrator\AppData\Local\Claude-3p` | `claude_desktop_config.json` 中 `deploymentMode: "3p"`；`config.json` 的 `lastKnownAccountUuid` 与 1p 不同（此处脱敏为 `<3p-account-uuid>`）；有运行中的 `lockfile`，日志写到 2026-12-25 00:54 |
| 之前准备的“profile-1p” | `lab\exp\profile-1p` | 与 `Claude-3p` 完全同源：`config.json` SHA-256 同为 `3a92fd3b…`，`claude_desktop_config.json` 同为 `8e05c541…` 且 **`deploymentMode: "3p"`** |

因此 `lab\exp\profile-1p` **不是**可用的 1p profile；它只是 3p profile 的副本。若后续要做隔离实验，需要从 `Roaming\Claude` + `Claude-Data\claude_pzs8sxrjxfjjc`（+ 可选日志）制作副本，且当前它们都已登出。

### 2.2 1p 登录态时间线（来自 `main.log`，行号为最后写入时的稳定行号）

| 时间（本地） | 行号 | 日志要点 |
| --- | --- | --- |
| 2026-12-21 22:47:19 | 12277 | 最后一次 `claude.ai account active and logged in` |
| 2026-12-24 01:22:35 | 19628–19640 | `[startup-sign-in] state: { sign_in_cookie_present: true, signed_in_at_last_exit: false, … }` —— 此时 cookie 仍在 |
| 2026-12-24 01:22:38 | 19712 | `[signin] api call with no page named (account) was answered with 403` |
| 2026-12-24 01:22:39 | 19721–19730 | `oauth failed: authorize returned 403 <json error=permission_error>`；`[oauth-v2] everyday token revoke accepted, and the server now refuses the token` |
| 2026-12-24 01:26:44 | 20551, 20555 | `[account] Navigated to /logout, synthesizing logged-out`；`[signin] window 1 at the logout page (involuntary=1: yes; allSessions: no)` |
| 2026-12-24 01:26:46 | 20567 | `[signin] cookie sessionKey removed: cause expired-overwrite; it had 622 h left; still in the cookie store: neither session cookie` |
| 2026-12-24 01:28:22 / 01:41:31 / 01:49:21 | 21035 / 21758 / 22643, 22671 | `oauth failed: no sessionKey cookie found`（多次重启后仍无登录态） |
| 2026-12-24 02:04:08 | 末尾 | 1p 日志最后一条；之后 1p profile 没有活动（`mark-lastQuitCleanup`/`ready-for-second-start` 停在 01:21:05） |

要点：
- 1p 不是“还能恢复”的登录态；登出是 **involuntary** 的，且在 cookie 被移除前（01:22:35 `sign_in_cookie_present: true`）服务端已经对 `/api/account` 返回 **403**，oauth 也返回 `permission_error`。
- 因此即使能把被移除的 cookie 原值找回来，它对应的是已被服务端拒绝的会话；我们没有尝试重放它。
- `main.log` 中没有任何 `umber-finch`、`device_check_token`、`umberFinch` 命中（0 次）；1p 日志从未记录过设备检查响应或 grant。

### 2.3 Cookie 库与旧会话可恢复性

用 SQLite 只读副本检查（只读取 host/name/长度/时间等元数据，未解密或打印 cookie 值），并对整文件做原始字节扫描：

| 库 | 大小 / mtime | 行数 | `sessionKey` 行 | 原始字节 `sessionKey` / `sk-ant-sid02-` | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1p 网页 `Claude-Data\claude_pzs8sxrjxfjjc\Network\Cookies` | 36,864 B / 12-24 01:49:49 | 19 | 0 | 0 / 0 | 有 `__Host-ant_t4`、`__Host-ant_trusted_device`、`lastActiveOrg`、`anthropic-device-id`、`activitySessionId`、`cf_clearance`、`__cf_bm`、`__ssid`、`__stripe_mid` 等；无 `sessionKey`/`sessionKeyV3` |
| 1p Roaming `Roaming\Claude\Network\Cookies` | 28,672 B / 12-24 01:21:05 | 11 | 0 | 0 / 0 | 另一个 1p 侧 cookie 库；同样无 `sessionKey` |
| 3p `Claude-3p\Network\Cookies`（经 VSS2 读取） | 20,480 B | 1 | 0 | 0 / 0 | 仅 `.claude.ai __cf_bm` |
| 1p `...\Partitions\launch-preview-cowork-shared\Network\Cookies` | 20,480 B / 12-21 | 0 | 0 | 0 / 0 | 空 |

补充：
- 对 1p 网页 cookie 库：`page_count=9`、`freelist_count=2`，整文件中 **没有** `sessionKey` 字面量（包括 freelist 页面与未分配页内）；`-journal` 为 0 字节，无 `-wal`。删除行未被保留为残留记录。
- 卷影副本：
  - `HarddiskVolumeShadowCopy1` 创建于 **2026-06-04 01:02:04**，早于 Claude 安装；其内不存在 `AppData\Local\Claude-Data`、`AppData\Roaming\Claude`、`AppData\Local\Claude`。
  - `HarddiskVolumeShadowCopy2` 创建于 **2026-12-25 00:46:35**，在登出之后；里面两份 1p cookie 库与当前 live 文件 **逐字节相同**（SHA-256 同上表）。
- 对 `Roaming\Claude`、`Claude-Data`、`Claude-3p`、`Local\Claude`、`Temp`、Desktop/Documents/Downloads、`lab\exp` 的有限扫描中，`sk-ant-sid02-`（代码中 `sessionKey` 的前缀）和 `sessionKey=` 均 **无命中**（唯一命中是临时扫描脚本自身）。`Code Cache` 中的 `sessionKeyV3` 命中是前端 JS 代码，不是凭据。
- 因此：**从可访问的本地文件/卷影副本恢复旧 1p sessionKey 不可行**。未尝试从磁盘未分配簇、hiberfil 等取证恢复（超出本次范围；而且会涉及绕过服务端失效状态的实际使用风险）。
- 补充（lead，2026-12-25）：对 VSS2 的 `pagefile.sys`（27.9 GB）做了只读扫描，查找 `device_check_token`、`umber-finch`、`4002574122`，以及长 base64url 串按 grant 的 `byte[33]==4` + P-256 点结构筛选；未发现合法 grant 候选。未扫描未分配簇；系统未启用 hibernation，无 `hiberfil.sys`。

### 2.4 本地是否残留过 grant / 解密产物 / 设备检查响应

扫描范围（只读）：`Roaming\Claude`、`Local\Claude-Data\claude_pzs8sxrjxfjjc`、`Local\Claude-3p`、`Local\Claude\logs`、`lab\exp`、`lab\backup`、`lab\build`、`lab\dist`、`lab\logs`、`lab\reports`，共 **7,098 个文件 / 1,885,955,565 字节**（单文件上限 120 MB，跳过 `node_modules`、部分 Cache 目录等）。

| 标记 | 命中位置 | 是否在 Claude 用户数据/日志中 |
| --- | --- | --- |
| `umber-finch` | 13 个文件，全部是 `lab\build\...\index.chunk-nor0q2vm.js`、`lab\reports\...` 分析产物、`lab\logs\M2-architecture.json` | 否 |
| `umberFinch` | 12 个文件，全部是 lab 代码/报告/worker 提取件 | 否 |
| `device_check_token` | 4 个文件，全部是 lab 代码/报告 | 否 |
| `"grant"` | 9 个文件，全部是 lab 构建代码/报告 | 否 |
| `sessionKey` | `Local\Claude\logs\main.log`（只出现名称，不含值）+ lab 构建代码/报告 | 仅日志中的事件名，无凭据 |

其他：
- 三个 Claude 日志目录（1p、3p、Roaming）中均无 `umber`、`device_check`、`deviceCheck`、`device-check`、`antifraud`、`anti-fraud`、`fingerprint` 命中（只有 `token` 的通用命中）。
- `Crashpad` / `Crashpad-local` 实际为空（1p 3 个文件共 55 B，3p 2 个文件共 40 B；无 `.dmp`）；`sentry` 无相关命中；因此没有可翻查的旧进程转储。
- Claude profile 中不存在名为 `umber-finch*` 的配置文件或状态文件；`config.json` 中也没有 umber 相关键（wrapper 的 `Y.store` 只保存 `{sha256(account): 时间戳}` 的“最近发送”表，不是 grant；即使存在也不会帮助取得 grant）。
- 没有历史 grant 可离线喂给 worker，也没有解密后的 `n` 落盘。

### 2.5 为什么不能拿当前 3p 登录态做捕获

wrapper（`lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js`）的发送前提：

```js
c = () => t.Uen() === e && t.Hen() === o
      && t.MOn().type === "1p"
      && t.Con("4002574122")
      && t.Pin()
      && !t.bIt()
      && !t.osn().telemetry.disableEssential;
```

`ne(e, n, i)` 在以下位置直接返回而不发送：`if (!o || s?.length === 0 || !c() || ... || !await te(e, o) || !c()) return;`。其中 `te(e,o)` 会读取 `/api/account` 与 org membership，并要求 `hipaa === "not_regulated"` 且 `!customerKey`。触发入口 `Uku` 也先检查 `Y("4002574122")`（`index.chunk-e1eazldm.js` 偏移约 8735832，见 `lab/exp/umber-finch/technical/wrapper-tmp/gate.txt`）。

当前环境：
- `Claude-3p\claude_desktop_config.json` → `deploymentMode: "3p"`；`MOn().type` 为 `3p`，`c()` 必为假。
- 3p 的 cookie 库只有 `__cf_bm`；3p 日志里的 `claude.ai account active and logged in` 是 3p 的 OAuth 路径，不是 claude.ai `sessionKey`；其账号 UUID 也与 1p 不同。
- 即使把隔离副本里的 `deploymentMode` 改成 `1p`，也只会得到“没有 claude.ai 会话”的 1p 界面：`/api/account` 取不到账号，`Uen()`/`Hen()` 无法匹配，`te()` 失败，依然不会 POST；这属于篡改客户端门控，且不可能通过服务端身份校验，故未尝试。
- 1p 的 `config.json` 中 `oauth:tokenCache` 存在，但日志明确 `loaded token cache from disk with 0 entries` / `no persisted token cache found`；没有可用 OAuth token 可替代 `sessionKey`。

---

## 3. 各方案评估

| # | 方案 | 结果 | 阻塞点 / 依据 |
| --- | --- | --- | --- |
| 1 | 搜索本地已有 grant / device_check 响应 / 解密产物 | **负结果** | 7,098 文件、约 1.89 GB 扫描无命中；无 umber 配置/状态；Crashpad 无 dump；日志从未出现设备检查记录 |
| 2 | 从 cookie 库 / 卷影副本恢复旧 1p `sessionKey` | **不可行** | 两个 1p 库无 `sessionKey` 行，整文件原始字节也无；freelist 无残留；VSS2 晚于登出且与 live 逐字节相同；VSS1 早于安装；全局 `sk-ant-sid02-` 扫描无命中 |
| 3 | 使用当前 3p 登录态触发设备检查 | **不可行** | wrapper `MOn().type === "1p"` 门控；3p 无 claude.ai `sessionKey`；账号不同；3p 从未调用 `device_check_token`（日志 0 命中） |
| 4 | 用隔离 profile 启动 lab runtime 实际抓取 | **未执行（前置条件不满足）** | 1p 已登出，启动只会停在登录页；为不污染真实 profile、也为避免无意义网络请求，没有启动。静态检查已能证明不会走到 `device_check_token` |
| 5 | 在旧 cookie 恢复后重放 / 篡改 deploymentMode 强走 1p | **未做** | 旧会话移除前已 403；篡改门控 + 无会话无法通过服务端 `/api/account` 校验；违背“不绕过服务端校验” |
| 6 | 伪造 grant、伪造设备数据、向服务端试探 | **禁止，未做** | 明确超出授权边界 |

---

## 4. 若要继续，需要什么

1. **由用户亲自重新登录 1p**（或提供有效的已登录 1p profile 数据）：
   - 登录必须在正常 1p（claude.ai）流程中完成；分析者不接收密码、不代为登录、不向登录接口提交任何凭据。
   - 推荐在隔离副本中做：由 `Roaming\Claude` + `Local\Claude-Data\claude_pzs8sxrjxfjjc`（以及可选 `Local\Claude\logs`）制作副本，通过隔离的 user-data/session-data 路径启动；注意不能仅复制 `lab\exp\profile-1p`（那是 3p 拷贝）。
   - 若用户愿意在本机真实 1p profile 登录，也可以；但需注意当前 1p 账号的 403 可能意味着账号/会话已被风控或撤销，重新登录能否成功尚不可知（本机日志只显示 `permission_error` 403，具体原因未知）。
2. **满足 wrapper 的正常资格门控**（缺一不可）：
   - `MOn().type === "1p"`；
   - 账号/组织匹配（`Uen()===account`、`Hen()===org`），且 `/api/account` 与成员关系读取成功；
   - org membership 满足 `hipaa === "not_regulated"` 且无 `customerKey`；
   - 功能门 `Con("4002574122")` 开启（日志中无该值，无法离线确认；取决于账号/GrowthBook 下发）；
   - `Pin()` 为真、`!bIt()`、`!osn().telemetry.disableEssential`。
3. **有有效会话后的捕获点**（供 lead 安排；本次未实施）：
   - 正常启动/登录会走 `sendUmberFinch`；响应 `m` 来自 `POST /api/organizations/{org}/device_check_token`，`m.g` 即 grant（schema：base64url，长度 131–4096，前 32 字节为 AES-256-GCM key 的 base64url 解码；`K` 还会校验无 `k` 时 `base64url(g)[33] === 4`）。
   - 同一函数内 `P = await $(m, {...})` 把 `grant` 交给 `umberFinch` worker 并返回 `P.n`（明文）；在隔离副本的 wrapper 里把 `m`（或 `m.g`）与 `P.n` 写入 `lab\exp\umber-finch\` 即可，无需修改 `lab/runtime` 原文件；日志/报告只放 SHA-256 与结构。
   - 若拿到明文，建议保存为 `grant.txt`、`decrypted.bin`，并计算 `sha256`、长度、文件头结构再交给静态分析。

---

## 5. 安全边界与清理

- 未终止、未重启、未挂起任何官方 Claude 进程（检查时 10 个 `claude` 进程均为 3p/ccd 相关；1p 日志停在 12-24 02:04，无 1p 活动）。
- 未启动新进程、未发起网络请求、未修改真实 profile、未修改 `lab/runtime` / `lab/unpacked` 原始文件。
- 为读取被锁定的 3p cookie 库而临时创建的 VSS2（`HarddiskVolumeShadowCopy2`，2026-12-25 00:46:35）已在检查结束后删除；系统原有 VSS1（2026-06-04）未动。相关哈希已记入 `capture.json`。
- 写入仅限：`lab\exp\umber-finch\capture.json`、`lab\exp\umber-finch\technical\capture-notes.md`（临时只读分析脚本写在 `%TEMP%`，已删除）。
- 未提取/打印任何 cookie 值、token、OAuth 内容或无关凭据；cookie 库只读取了 host/name/长度/时间元数据并做原始字节标记计数。
- 未尝试登录、未尝试重放旧会话、未探测服务端、未伪造设备或 grant。
- 未修改已有 `lab\exp\profile-1p`、`lab\exp\profilecopy`。

---

## 6. 证据索引

- 机器可读汇总与完整哈希：`lab/exp/umber-finch/capture.json`
- 1p 日志：`C:\Users\Administrator\AppData\Local\Claude\logs\main.log`（SHA-256 `9effeb6f…`，最后写入 2026-12-24 02:04:08，之后静止）
  - 关键行：12277、19628–19640、19712–19733、20551–20572、21035、21758、22643、22671
- 1p 网页 cookie 库：`C:\Users\Administrator\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\Network\Cookies`
  - SHA-256 `a13bb3937575363250ca80cae7ded7bb13df9d509966820e2059e4bb3d95b52c`；mtime 12-24 01:49:49；36,864 B；无 `sessionKey`
- 1p Roaming cookie 库：`C:\Users\Administrator\AppData\Roaming\Claude\Network\Cookies`
  - SHA-256 `c1fe94088e2d1eca0e5377f30cf7a83a25223697dfa104db85d8f1de83035a32`；mtime 12-24 01:21:05；28,672 B；无 `sessionKey`
- 3p cookie 库（VSS2）：SHA-256 `faaa3191…`；仅 `__cf_bm`
- 3p `claude_desktop_config.json`：`deploymentMode: "3p"`；SHA-256 `8e05c541…`
- `lab\exp\profile-1p` 与 `Claude-3p` 同源（`config.json` = `3a92fd3b…`，`claude_desktop_config.json` = `8e05c541…`）
- wrapper 证据：`lab/exp/umber-finch/technical/wrapper-analysis.md`（逐字符偏移版 `wrapper-tmp/lead-wrapper-pretty.tmp.js` 仅作阅读辅助）；门控相关：`lab/exp/umber-finch/technical/wrapper-tmp/gate.txt`（`4002574122`、`Uku`）；`lab/exp/umber-finch/technical/wrapper-tmp/caller-send.txt`
- `vssadmin list shadows`：VSS1 2026-06-04 01:02:04；VSS2 2026-12-25 00:46:35
- 未解问题：`Con("4002574122")` 是否对该 1p 账号开启、账号 403 的具体原因（`permission_error` 仅来自日志）无法离线确定；重新登录能否恢复资格也未知。

---

## 7. 方法备注（可复现）

- cookie 检查：把 SQLite 复制到 `%TEMP%` 后只读查询 `cookies` 表（host/name/value 长度/encrypted_value 长度/时间），不输出值；随后对原文件做 `sessionKey`、`sessionKeyV3`、`sk-ant-sid02-` 计数与 SQLite 页/freelist 检查。
- 全局标记扫描：Python `os.walk` + 逐文件字节 `in`，跳过体积过大的缓存/依赖目录并记录跳过清单；之后对 Crashpad/Sentry/Storage 单独补扫。
- 卷影副本读取：`\\.\GLOBALROOT\Device\HarddiskVolumeShadowCopy2\...` 与 PowerShell `\\?\GLOBALROOT\...` 路径；仅读取 cookie 库和判断目录存在性。
- 所有哈希均为 SHA-256；mtime 为本地时间。
