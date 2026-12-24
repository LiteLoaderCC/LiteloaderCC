# 设备检查（`umber-finch`）审阅笔记：文档核对、可公开边界与修订草稿

- 任务：`task-4`（隐私审阅）；审阅者：`privacy-reviewer`；日期：2026-12-25（Asia/Shanghai）。
- 范围：只读核对 `docs/desktop-privacy-guide.md`、`docs/claude-desktop-risk-control.md` 及 `docs/images/` 中涉及设备检查的 4 张 SVG；对照 Windows 19.39161.4 解包件与 `lab/reports/umber-finch-re/` 的 `wrapper-analysis.md`、`vm-analysis.md`、`capture-notes.md`、`lab/exp/umber-finch/capture.json`。**未修改 docs 或他人报告**；本文件是唯一写入。
- 证据边界：**没有有效 1p 会话、没有 grant、没有解密明文、没有抓包**。因此“包装层/加载器在代码里做了什么”较硬；凡是“加密程序内部怎么判断、最终实际发了什么”都只能列为未知。本笔记不复述伪造、绕过、解密/hook 的操作步骤。
- 版本边界：本轮可直接验证的是 **Windows 19.39161.4**；现有 docs 的标题/版本写的是 **macOS 19.39161.7**。两个构建的 wrapper chunk 名不同，本轮没有 macOS 19.39161.7 的解包件可逐字比对，修订建议均按“保留 macOS 旧结论并标注来源 + 新增 Windows 补记”处理，不把 Windows 结果冒充 macOS 结果。

---

## 0. 摘要（供 lead 快速取用）

1. **现文的方向和大类基本正确，但三处框架性表述需要改**：
   - 设备检查不是无条件的“自动发送”。它只在 **1p 账号登录模式、远程 gate `4002574122` 打开、账号/组织/配置满足条件** 时才可能运行；代码默认值与 2026-12-23 本机 fcache 快照都是关。图解把设备检查放在“自动发送的五样东西”“五条自动上报通道”和“没找到个人开关”里，容易被读成“每次登录都会发”。
   - “检查会看应用的安装和调试状态，而注入后的应用换了签名”把两件事拼成了一个推断。检查确实看 DevTools 三态、安装渠道、数据目录是否非默认等；**但没有找到设备检查校验应用签名的外层代码**，是否关联、是否因此识别 LiteLoaderCC 未知。应写成“不能确定 + 已看到哪些环境信号”，不要暗示签名会被查。
   - “失败只写一行本地日志”只对 `sendUmberFinch` 内捕获到的正常失败成立。若懒加载或包装自身异常逸出到调用方的 best-effort 包装（例如模块加载失败），会写 `error` 日志并 `captureException` 到 Sentry。正常路径确实不弹窗、不拦截。
2. **现文缺少的重要隐私事实**（建议补入）：
   - 只发生 1p；3p 一定不发（图解未写，技术分析只隐含在“账号登录模式”）。
   - 一次检查可能多次 POST；URL 带组织 UUID，请求头带账号 UUID `X-Expected-Account` 和可选的 `anthropic-device-id`；POST 前还会读取 `/api/account` 及各 membership 组织信息来核对资格。
   - 数据分两路：25 个普通字段（facts）按服务端点名直接进最终 `r`；d10/d25/d28/d31/d130/d222/d224/d225/d226 与 d176/d177/d129 等只交给加密程序（`app.given`），可能影响或进入加密输出 `n`，**不能写成“直接上传”，也不能写成“不上传”**（d223 名单中有、但没有采集器，被静默忽略）。
   - 新增类别：进程是否提权、TLS 根证书异常、系统安全存储是否可用、远程桌面会话、家目录磁盘总容量；数据目录完整路径、代理字符串、本地随机值、Node/Electron 版本也会交给加密组件；硬件密钥若被要求，可能在本机系统密钥库留下跨会话可关联的公钥标识。
   - 本地落盘只有：每账号启动检查时间表（哈希键）与 safeStorage 加密的本地随机值；grant、challenge、响应、`n` 不落盘。
   - 触发除约 30 秒的 `launch`/`sign_in` 外，还有 OAuth 成功/续期后约 45 秒的 `grant` 路径；24 小时节流只限制 `launch`。
3. **版本边界要写进图解**：建议在“设备检查是什么”开头加一句“以下细节按 Windows 19.39161.4 复核；本页其他部分仍据 macOS 19.39161.7，两版未逐字比对”；“哪些还不知道”最后一条从“Windows 版是否相同，只看了 macOS”改为现状说明。
4. **CLI**：现文“2.1.354 的程序文件里都没找到同名模块或接口”超出了现有证据。`docs/claude-code-risk-control.md` 明确说 2.1.354 只有字节码、只做了字符串比对；本次在工作区也没有找到可复核的 CLI 提取件。应改成“已查的 2.1.308 源码与 2.1.354 字符串里没找到；2.1.354 只有字节码，不能据此断言不存在”。
5. **团队报告两处小勘误**（不影响主结论，但不要抄进 docs）：
   - `wrapper-analysis.md` §2.2 把 d5 的条件写反了。源码是 `runningUnderARM64Translation ? undefined : h(cpuModel)`：**非 ARM64 转译时**才上报 CPU 型号，转译环境下省略。同报告 §2.5 的举例（“d5（非 ARM 转译）”）与源码一致，需要统一。
   - `wrapper-analysis.md` §0/§2.3/§8 说 d223 被点名时会进 `errors`。按 `S()` 源码，`errors` 只来自已注册采集器的失败；d223 不在 `y`/`b` 的键里，因此被静默忽略（与该报告 §2.1“未注册键被静默忽略”一致）。服务端能否点名它没有实测。
   - `vm-analysis.md` 的旧版“d25 只进 POST r、不传 VM”与“d130=提权”已在 01:05 版更正为 x-list→VM、d130=TLS 非公共根、d40=提权，与我的独立核对一致；以现版为准。
6. **安全边界**：图解只保留用户能理解的隐私事实；字段级清单、偏移、哈希留在 lab 技术报告；任何“如何伪造字段/grant/签名、绕过 gate/attestation、hook/decrypt 以规避、精确判定阈值/密钥/签名预映像/交互长度校验或可直接照做的协议配方”都不进入 docs，也不在公开笔记里复述。详见 §5。

---

## 1. 证据基线（本次实际核对）

| 项 | 值 / 结果 |
|---|---|
| 分析包 | `lab/unpacked/app`（Windows，`package.json` `version=19.39161.4`）；与 `lab/runtime/claude/resources/app` 的 `index.chunk-nor0q2vm.js` SHA-256 相同 |
| 包装层 | `.vite/build/index.chunk-nor0q2vm.js`，9,444 B，SHA-256 `7764018150831b875d50b7797df2625e2037d569784df2925031ac35262d514c`（从 0 起字符偏移，记作 WR@） |
| 调用方/主 bundle | `.vite/build/index.chunk-e1eazldm.js`，9,073,955 B，SHA-256 `c36cb8c684a52e10c15bf895dec95af78d8d188cdcb9b38e351d7610c006a78f`（记作 M@） |
| worker | `.vite/build/heavy-work-worker/heavyWorkWorker.js`，1,244,728 B，SHA-256 `52fdc963ca4e4a90c5dceb8717f45b903701e08b62a31d0b40e259c32926641c`（仅静态核对加载器片段；VM 细节见 `vm-analysis.md`） |
| 加密载荷 | `resources/umber-finch.bin`，191,337 B，SHA-256 `141B6234BB2E3268FBA32AE5892E7C3B7AD53DDDCB2D2E624C09720002818429`（由 `vm-analysis.md` 实测为 3 个互斥的 AES-256-GCM 候选块；未解开） |
| 本机 1p 缓存 | `fcache` 解码：`timestamp=1798044539595`（2026-12-23T16:48:59.595Z）、`mode="1p"`、`origin="https://claude.ai"`；`features["4002574122"]={value:false,on:false,source:"defaultValue"}`。这是**当时登出/正在登出中的 1p profile 快照**，不代表登录账号、其他账号或当前服务端状态（见 `capture-notes.md`） |
| 1p 会话/grant | 本机唯一 1p 账号在 2026-12-24 01:22 被 `/api/account` 403 拒绝、01:26:46 involuntary logout；当前运行 3p。没有可用 1p session，没有 grant，没有解密产物（`capture.json`：`grant_captured=false`、`payload_decrypted=false`） |
| 本次核对方式 | 直接读 WR 原始字节（未用旧 pretty 稿做证据）、在 M 中用 `exports.* → 标识符 → 定义体` 回溯辅助函数；对照三份报告；未启动/修改 Claude 进程，未发网络请求 |

核对到的关键辅助函数（便于复核；定位均在 `index.chunk-e1eazldm.js`）：

| 包装层调用 | M 定义（约） | 含义 |
|---|---|---|
| `t.Con=Y` | M@1768332 | 远程 gate：`t?.on ?? false`；`CLAUDE_DEV_FORCE_GATES` 仅开发可覆盖 |
| `t.MOn=P` | M@136964 | 当前部署模式；`.type === "1p"` |
| `t.Uen=zb` / `t.Hen=jb` | M@2028796 / M@2024563 | 当前已登录账号 UUID / 当前活动组织 UUID |
| `t.Pin=Qan` | M@1835117 | 组合保护条件：`!o4t() && Vh().length===0 && !L_() && !op()`（非托管受限、无待处理项、非 session text 受限、非 HIPAA-restricted） |
| `t.bIt=pA` | M@2788568 | `fA`：合规 crash-report 关闭 latch（只在本进程置真） |
| `t.osn=J` | M@1736409 | 生效配置；`telemetry.disableEssential` |
| `t.xOn=sr` | M@158600 | build 信息（`commitTimestamp` 等） |
| `t.KSt=XF` | M@3222358 | d10：GPU 硬件加速关闭/软件渲染/Microsoft Basic 等 |
| `t.xin=acn` | M@1858559 | d130：TLS 根标记 `$sn`；仅当 errorCode=0 且 host 是 anthropic.com/claude.ai/claude.com 时 `$sn ||= !isIssuedByKnownRoot` |
| `t.XDn=Dde` | M@164606 | d29：`msix` / `squirrel` 安装渠道 |
| `t.Q8t=cHn` | M@2210632 | `allowDevTools` 配置（d25 用） |
| `t.$nn=ahn` | M@1909045 | 从 claude.ai 源读 `anthropic-device-id` cookie |
| `t.yH=uYs` | M@6295489 | 请求头 `X-Expected-Account: <accountUuid>` |
| `t.jOn=Qn` | M@137473 | 当前 1p 主窗口 URL / 源（生产为 `https://claude.ai`） |
| 调用方 | M@8735792 起 `Uku`；M@1913399 `Ahn`；M@1913476 `jhn`；M@1955002 OAuth 成功处 | `afterSignInReport` → 30s 定时器；`grant` 批量 45s；OAuth 换票后入队 |

---

## 2. 现有文档逐条核对

### 2.1 `docs/desktop-privacy-guide.md`

判定图例：**确凿**（有直接证据/负向检索支持）、**部分**（方向对但缺条件或范围）、**过度**（超出证据）、**不足**（漏了重要事实）、**无法复核**（本次没有对应材料）。

| 位置 | 现文（摘要） | 判定 | 证据 / 问题 | 修订建议 |
|---|---|---|---|---|
| L5–7 版本、依据 | macOS 19.39161.7，2026-12-24；只读代码未抓包；证据在技术分析 | 部分 | 版本与平台只覆盖 macOS；Windows 19.39161.4 设备检查已完成外层+VM 加载器静态分析；“只读代码”对本次还应包括本机缓存/日志 | 版本行补 Windows 设备检查；依据改为“读程序代码和本机缓存/日志”；明确平台/版本边界（§3.1） |
| L12 结论 | 三项没找到个人开关：匿名故障记录、错误与崩溃报告、设备检查 | 部分 | 设备检查确无个人开关（包装层不读用户统计设置；只有远程 gate/托管条件）；但“没找到个人开关”不等于“总是运行”：gate 默认关、仅 1p | 改为“没找到个人开关；但设备检查另有远程开关，默认关，只发生在 1p 账号登录模式”。另两项不在本次范围，未复核 |
| L17、L19 标题/图注 | “自动发送的五样东西”“五条自动上报通道” | 过度 | 设备检查是条件触发，且本机缓存中开关为关；不能与统计/崩溃等无条件通道并列称“自动发送” | 改成“五种上报通道”，设备检查标注“仅 1p、远程开关开启时”；同步改 `desktop-data-flow.svg` 的 title/desc 与底部说明 |
| L27 表格行 | 设备检查｜反欺诈用途，见下一节 | 部分 | 目的有内嵌说明支持；缺触发条件 | “反欺诈用途；仅 1p、开关开启时运行，见下一节” |
| L33 定义 | “这是 Anthropic 用来识别虚假账号和盗号的检查，代码里叫 umber-finch” | 基本确凿，需归因 | 代码名、端点、字段、内嵌英文说明（wrapper 与 worker 各一份）均支持；但“反欺诈用途”主要是**程序自述**，服务端实际用途未见 | 改为“程序内嵌说明自称：用来区分真实账号与虚假、被盗账号”；保留“代码里叫 umber-finch” |
| L35 图注 | 四步：触发、服务端点名、收集并发送、结束；以及大致收集哪几类 | 基本确凿，需更新图 | 四步示意成立；但“先领任务、再交结果”可多次请求；触发需 gate/1p；图上缺条件 | 改 SVG 文案（§3.2）并同步 alt；正文补条件与多请求说明 |
| L37 失败影响 | “客户端里没看到。检查失败只写一行本地日志。” | 部分/过度 | 正常处理失败确实不弹窗、不拦截，`re` 记一条 info `[umber-finch] not sent (...)`；但：(1) gate 不满足、节流、te 否定、首次非 200、最终非 2xx 等很多是静默；(2) 若懒加载/包装异常逸出到 `Vb` 兜底，会 `R.error("[account] best-effort umber-finch reset failed")` 并 `captureException` 到 Sentry；(3) 内层是否另写日志未知 | “不弹窗、不拦截使用；普通失败只写一行本地日志（或静默）；兜底捕获的意外异常会进错误上报；服务端和内层另计” |
| L38 服务端用途 | “客户端代码里看不到” | 确凿 | 静态客户端无法观察服务端处理/留存 | 保留；技术分析补“留存、是否影响账号未知” |
| L39 CLI | “没有。2.1.308 的源码和 2.1.354 的程序文件里都没找到同名模块或接口” | 不足/部分过度/无法复核 | `docs/claude-code-risk-control.md` §0.1 只说 2.1.354 是字节码、只比对了字符串；没有给出 `umber-finch`/`device_check_token` 的检索记录；工作区无 CLI 提取件，本次无法独立复核 2.1.354。“程序文件里没找到同名模块或接口”对字节码过强 | 改为“已查的 2.1.308 源码和 2.1.354 字符串里没找到 `umber-finch` / `device_check_token`；2.1.354 只有字节码，不能据此断言它或其他版本一定没有”；补检索证据或证据指针（§6） |
| L40 LiteLoaderCC | “不能确定。检查会看应用的安装和调试状态，而注入后的应用换了签名。” | 前半确凿；后半过度 | “不能确定”正确。已确认检查看 d25（DevTools 三态，交给 VM）、d29（安装渠道，直接 facts）、d28（userData 非默认，交给 VM）、d31（safeStorage）、d40（提权，直接 facts）等。**没有找到设备检查读/校验应用签名的代码**；d29 只是安装渠道；注入后签名变化是另一事实，二者是否关联、服务端或内层是否据此识别，均无证据、未测试 | 改为“不能确定。检查会看调试状态、安装渠道、数据目录是否非默认、安全存储/提权等环境信号；注入后应用签名变了是事实，但检查是否校验签名、是否关联，看不到证据；内层是否另有判断未知”（§3.1） |
| L42 边界声明 | “只写到信息大类，不列逐项清单，也不写怎么绕过。” | 原则确凿，建议保留 | 与安全边界一致；新增的 Windows 字段级证据留在 lab 报告，不在图解展开 | 保留；可加“字段级复核索引在 lab/reports/umber-finch-re/” |
| L60 代理 | “启动时记录……不记代理地址。设备检查也会读系统代理情况，最终以什么形式发出看不到。” | 部分 | 启动性能事件“只报直连/走代理和耗时”是旧文结论；设备检查的 `resolveProxy` **只在 grant 时**求值，结果是整段规则（可能含代理主机/端口），交给加密组件；最终形式未知。“不记代理地址”不能覆盖设备检查 | 改为“启动性能事件只记有没有走代理；设备检查拿到 grant 后还会读完整系统代理解析结果交给加密组件，是否/如何发出看不到”；`network-checks.svg` 同步限定 |
| L64–72 “你能做什么” | 表中无设备检查 | 不足 | 用户最关心“能不能关”；现文只写“没找到个人开关”不够 | 增加一行（§3.1），说明没有个人开关、仅 1p 会运行、3p 不运行、缓存默认关；不写任何绕过/拦截方法 |
| L74–79 “哪些还不知道” | 服务端开关/用途；线上网页；加密程序；Windows 是否相同 | 不足/过时 | “加密程序具体做什么”仍未知但应补充已知边界（受限 wasm VM、given 输入、原生 `ask`/`wrap`）；Windows 19.39161.4 外层已核对，不再是“只看了 macOS”；另缺“未实际抓包/未取得 grant”“服务端实际点名与留存”“gate 当前状态”“三段候选块”等 | 用 §3.1 的整段替换；更新版本边界并保留“线上网页”条 |

**应保留不要改坏的**：L6“代码里有，不等于你的电脑一定发过”与 L42 的边界声明与本次证据一致，建议保留并在设备检查段落强化；L33 的反欺诈定性有程序自述支持，只需加归因；L38 正确；L60 对启动性能事件的“只记有没有走代理”在旧文范围内成立（但不要外推到设备检查）。

### 2.2 `docs/images/` 中涉及设备检查的图

| 文件 | 现文/问题 | 建议 |
|---|---|---|
| `desktop-device-check.svg` | 第 1 格“触发：登录后，或启动后约 30 秒。启动触发每天约一次”未写 **gate 默认关/仅 1p**；第 4 格“失败只写本地日志”绝对化；下方“大致看哪几类”未含安全环境（调试/证书/权限/安全存储/密钥）；“其中一段程序是加密的……”边界句很好 | 第 1 格加一行“仅账号登录模式（1p）；远程开关开启才运行（默认关）”；可补“授权后约 45 秒另有触发”；第 4 格改“通常只写本地日志/不拦截”；类别补“调试/权限/证书/密钥存储”；保留加密声明 |
| `desktop-data-flow.svg` | title/desc 与 H1 写“会自动发送什么”“五条自动上报通道”；设备检查行“没找到个人开关” | 标题改“会上报什么（设备检查需开关开启）”；设备检查行加“仅 1p；开关开启才运行”；开关徽标改“没找到个人开关 / 远程默认关”；脚注补“设备检查仅 1p 且受远程开关控制” |
| `desktop-when.svg` | 第 8–9 行“自动发送 / 不用你操作”下方列“设备检查”；小标题“只计键鼠次数，不记内容”未提“拿到 grant 且被点名” | “设备检查”项改为“仅 1p、开关开启时”；副标题“只计键鼠次数，不记内容（需授权）”或保留简短并加脚注；不要放无条件“自动发送”列 |
| `network-checks.svg` | 桌面端代理行“会记录 / 只记‘有没有走代理’”容易覆盖设备检查；VPN 行写“少数情况 Cowork 虚拟机启动失败时”不涉及设备检查 | 桌面端代理副标题改“启动事件只记有没有走代理”；脚注或正文说明“设备检查在拿到 grant 后另读完整系统代理解析结果交给加密组件，最终形式未知”；VPN 行可保持（包装层设备检查不读 VPN，d130 证书异常不等于 VPN） |

### 2.3 `docs/claude-desktop-risk-control.md`

| 位置 | 现文（摘要） | 判定 | 问题与修订 |
|---|---|---|---|
| L7 复核说明、标题 | 通篇以 macOS 19.39161.7 为对象 | 部分/边界 | 需加 2026-12-25 Windows 19.39161.4 设备检查补记与“未逐字比对、其余仍为 macOS”声明；标题可保留，或在版本括号中并列 |
| L27 resources | 列 `umber-finch.bin` | 确凿 | 可保留；Windows 补记给出 wrapper/worker/主 bundle 名称与哈希 |
| L32 范围声明 | “反欺诈组件只写到大类……不写逐项清单、签名与加密细节，也不写伪造或绕过方法” | 原则确凿，建议微调 | 保留原则。可注明“字段级证据索引、偏移与边界见 lab/reports/umber-finch-re/；公开正文不展开阈值/校验/签名/协议配方”。不要为了“逐项事实”把 dNN 表搬进 docs |
| L50 表格行 | 设备检查（反欺诈）｜见下文｜没找到个人开关｜`index.chunk-1gy0z3z9.js` | 部分 | 追加“仅 1p、远程 gate 默认关”；证据列补 Windows `index.chunk-nor0q2vm.js`（并标明 macOS 旧 chunk） |
| L58 “是什么” | 包装代码 `index.chunk-1gy0z3z9.js`，加密程序 `umber-finch.bin` | 部分 | 对 macOS 旧分析可能成立；Windows 为 `index.chunk-nor0q2vm.js` + 调用方 `index.chunk-e1eazldm.js@~8735792` + `heavyWorkWorker.js`。补：三段互斥 GCM 候选块、无 grant/无明文；内嵌自述仅作用途声明证据；VM 限制与原生 `ask` 边界 |
| L59 “什么时候” | “登录后或启动后约 30 秒，由远程开关控制；启动触发的每个账号约一天一次。部分企业托管或合规组织不运行。” | 部分/不足 | 方向对，缺：gate `4002574122` 默认关（代码与 fcache）；仅 1p、3p 不发；OAuth 后约 45 秒 `grant` 路径不受 24h 限制；24h 只限 `launch` 且先写表再请求；条件还有当前账号/组织匹配、**所有** membership 组织 `hipaa==="not_regulated"` 且无 `customerKey`、`!bIt()`、`!telemetry.disableEssential`、`Pin()`；POST 前 GET 账号/组织；无个人开关 |
| L60 “发到哪” | `POST claude.ai/api/organizations/{org}/device_check_token` | 确凿但不足 | 保留；补：生产 `https://claude.ai`；URL 带 org UUID、头 `X-Expected-Account`、可选 `anthropic-device-id`；JSON、15s、不重定向；通常至少两次 POST（a:1 领任务→a:2 交结果），高保障分支最多再加两次 a:3；首次响应 `c/v/u/m/g/k`；POST 前 GET `/api/account` 与 org 信息；非 200/解析失败不重试 |
| L61 “收集哪几类” | 硬件与显示器、语言时区、运行和电源、应用安装与调试、系统代理解析、几秒键鼠次数、硬件密钥签名和系统设备证明；实际发哪些由服务端点名 | 部分/不足 | 大类方向对，但混合了“直接 facts”和“只交给 VM 的 given”；缺提权、TLS 证书异常、安全存储、远程会话、磁盘容量、数据目录路径/代理/本地随机值/版本等；代理只在 grant 时且整段 give；“系统设备证明”宜改为“原生挑战步骤（是否 TPM/平台证明未反编译）”；“实际发哪些由服务端点名”只对直接 facts 和 VM 输入列表成立，最终 n 内容未知；缺 `r.t` membership 哈希（grant） |
| L62 “没看到收集” | 聊天内容、文件名、已装软件、Wi-Fi 名、MAC、硬件序列号；加密部分没解开不能断言只有这些 | 方向确凿，范围需加限定 | 必须限定“在已读包装层/worker 加载器中未发现”。补：userData **完整路径**（可能含用户名）在 grant 时交给 worker；内层 `ask` 未解明。不要写“文件名”时忽略路径。保留“不能断言只有这些” |
| L63 “影响” | 失败只记本地日志，不弹窗、不拦截使用；服务端如何使用看不到 | 部分 | 补普通失败静默/一行 info、外层兜底异常进 Sentry；不 await；服务端处置/留存未知 |
| L93 代理行 | 启动事件只报直连/代理；设备检查也读系统代理结果 | 部分 | 补“仅 grant 时求值；把 `resolveProxy` 整段结果交给加密组件；最终是否/以何形式发未知”；启动性能事件仍是不含地址 |
| L94 VPN 行 | 只有 Cowork VM 诊断；设备检查不涉及 | 基本确凿 | 包装层设备检查没有 VPN 读取；d130 是 TLS 根异常，不是 VPN 检测，可备注避免读者混淆 |
| L108、L129、L380、L460 | 端点表、device-id 来源、debug 状态、证据索引 | 基本确凿/需扩 | L108 补 Windows chunk；L129 经核对正确（`ahn` 读 `anthropic-device-id` cookie）；L380 的 d25 确实读 DevTools/inspector（且交给 VM，不是直接 POST）；L460 补 Windows 偏移与 lab 报告索引 |
| 新增小节 | 本地留存/日志与异常 | **缺失** | 建议在 §0.1 设备检查块补“本地留下什么”“失败与日志”；内容见 §3.3 |

---

## 3. 可直接粘贴的修订草稿

> 说明：以下按 docs 现有语气写成。图解稿是可读版，不含 dNN 内部编号；技术分析稿保留必要证据指针。可按维护者排版微调，但请保留限定词（“外层可确认”“未取得明文”“只代表本机缓存”等）。

### 3.1 `docs/desktop-privacy-guide.md`

**（1）顶部版本/依据块（替换 L5–L7）**

```markdown
> **版本**：macOS 桌面端 19.39161.7（2026-12-24 整理）；Windows 桌面端 19.39161.4 的设备检查部分于 2026-12-25 补充核对。
> **依据**：读了程序代码和本机缓存/日志，没有抓包。代码里有，不等于你的电脑一定发过；设备检查还要看远程开关和账号/组织条件。
> **看证据**：每条结论的代码位置在[完整技术分析](claude-desktop-risk-control.md)里；设备检查的 Windows 复核索引在 `lab/reports/umber-finch-re/`。用手机的话看[安卓版图解](../android/PRIVACY-GUIDE.md)。
```

**（2）“先看结论”第 2 条（替换 L12）**

```markdown
- **有三项没找到个人开关**：匿名故障记录、错误与崩溃报告、设备检查。设备检查另有远程开关，默认关，只在 1p 账号登录模式运行。
```

**（3）“自动发送的五样东西”标题、表头行与设备检查行（替换 L17、L27）**

```markdown
## 五种上报通道

![桌面端五条上报通道：使用统计和网页性能可以关；匿名故障记录、错误与崩溃报告没找到个人开关；设备检查仅 1p、远程开关默认关](images/desktop-data-flow.svg)

| 名称 | 说明 |
|---|---|
| …… | …… |
| 设备检查 | 反欺诈用途；只发生在 1p 账号登录模式，远程开关默认关，见下一节 |
```

（其余四行保持原文。）

**（4）“设备检查是什么”整节（替换 L31–L42）**

```markdown
## 设备检查是什么

这是 Claude 桌面端在**账号登录模式（1p）**下的一项反欺诈检查，代码里叫 `umber-finch`。程序内嵌的说明自称：它用来区分真实账号和虚假、被盗的账号。

**先记住三点**：只有 1p 会运行，第三方推理（3p）没有这条路径；它受远程开关（`4002574122`）控制，**默认是关**；没找到给个人用的开关。

![设备检查的四个步骤：触发、服务端点名、收集并发送、结束；以及大致收集哪几类信息](images/desktop-device-check.svg)

> 下面设备检查的细节按 **Windows 版 19.39161.4** 核对；本页其他部分仍按 **macOS 版 19.39161.7**。两版不是同一构建，没有逐字比对，不能默认设备检查完全相同。

**什么时候会运行**
- 启动后（或登录、切换账号后）约 30 秒会安排一次；OAuth 授权成功或续期后约 45 秒，还可能再安排一次。只有“启动”这一类每账号约 24 小时最多一次，这个时间在发请求前就记下。
- 还要同时满足：当前是 1p；已登录并有当前组织；账号所属的**每一个**组织都不是 HIPAA 受监管组织、没有客户密钥；账号不在合规受限模式；托管配置没有关闭 essential telemetry。运行前它会读取账号和组织信息来核对。
- 本机 2026-12-23（UTC）的缓存里，这个开关是默认关（当时本机 1p 已/正在登出）。这只代表这台机器当时的缓存，不代表其他账号，也不代表现在或以后。

**它会看哪些信息**
服务端先在第一次响应里点名这次要哪些项。外层代码能确认的有：
- **通常直接随结果上报**：系统版本与构建号、架构、CPU 型号/核数、内存、显卡型号与驱动、显示器参数、BIOS 厂商/型号、主目录所在磁盘的总容量、语言/地区/时区、开机时长、是否电池供电、空闲时长分档、是否锁屏、是否远程桌面会话、安装渠道（MSIX/Squirrel）、是否以管理员权限运行。
- **只交给加密的 `umber-finch` 程序（拿到 grant 时；是否、以什么形式进入最终上报看不到）**：是否关闭硬件加速、DevTools 是否被允许/打开、数据目录是否偏离默认位置、系统安全存储是否可用、有没有见到给 Anthropic 域名的非公共根证书（抓包代理/自签根证书的迹象）、是否以 `--startup` 启动、应用版本、构建年龄、启动耗时；以及键鼠计数、代理字符串、数据目录完整路径（可能包含系统用户名）、本地随机值、Node/Electron 版本等。
- **键鼠只计数**：拿到 grant 且服务端点名时，在 5 秒内统计主窗口的键盘/鼠标事件次数；不读按了什么键、鼠标位置或输入的文字。
- **证明**：服务端要求时，可能用系统硬件密钥对一次摘要签名，把公钥和签名一起发送（这不要求 grant）；某些情况下还会走原生挑战步骤。另有一个原生 `ask` 接口，它能做什么还没有查清。

**发到哪、和谁绑定**
- 都发到 `https://claude.ai/api/organizations/{组织 ID}/device_check_token`。URL 里带组织 ID，请求头带当前账号 ID；本机有 `anthropic-device-id` cookie 时还带同名头。结果因此和你的账号、组织绑定。
- 一次检查通常不止一个请求：先领任务、再交结果；特殊情况下还会多两次中间请求。第一次不是 200 就停止，不重试。

**本机留下什么、失败会怎样**
- 只看到两处落盘：一张“每个账号上次启动检查的时间”表（键是账号 UUID 的哈希，用于 24 小时节流；发请求前写入）；以及拿到 grant 且被点名时，用系统安全存储加密保存的一份随机值。grant、挑战、服务端响应、加密程序返回的内容都不落盘。
- 如果服务端要求硬件签名，可能在本机系统密钥存储里创建/使用一个设备密钥；它是否持久、存在哪里，由系统和原生模块决定，还没有完全查清。
- 没看到它拦截登录或任何功能，也不弹窗。普通失败一般只在本地日志写一行 `[umber-finch] not sent (...)`，有些失败直接静默；如果意外异常跑到外层兜底，会记错误日志并可能进错误上报（Sentry）。服务端是否据此做风控、保存多久，客户端看不到。

**用了 LiteLoaderCC 会不会被认出来**
- 不能确定。检查会看调试状态、安装渠道、数据目录是否非默认、安全存储/提权等环境信号；注入后应用签名变了是事实，但检查是否校验签名、是否会把两者联系起来，现有静态代码里没有证据；加密程序内部是否另做判断也不知道。

> 这里只写到信息大类；逐项字段与偏移的复核索引在 `lab/reports/umber-finch-re/`，不写怎么绕过。
```

**（5）“你能做什么”表新增一行（可加在“少发 CLI 遥测”之前）**

```markdown
| 不想让设备检查运行 | 没有个人开关；它只在 1p 账号登录模式、且远程开关开启并满足账号/组织条件时运行 | 1p 下不能在应用内关闭；3p 不运行；本机现有缓存为默认关 |
```

**（6）“哪些还不知道”整节（替换 L74–L79）**

```markdown
## 哪些还不知道

- 服务端现在对哪些账号开了开关、实际点名要哪些项、收到后怎么用、留多久。本机只看到 2026-12-23（UTC）的缓存快照为默认关，当时本机 1p 已/正在登出；不能代表其他账号或现在。
- 线上 claude.ai 网页的实际行为（随附网页代码只能说明随附的那份）。
- 加密的 `umber-finch` 程序内部具体做了什么：明文没有解开。已知它运行在受限的 wasm 虚拟机里，只拿到外层给的设备/行为事实、challenge 和 grant；还能调用原生 `ask` 和向服务器公钥加密回传的 `wrap`。所以不能断言“只做已看到的事”，也不能断言它一定联网或读取更多内容。
- 加密文件里有三段候选程序，哪一段在什么情况下使用还不知道；少数被点名的项目在包装层找不到实现。
- Windows 19.39161.4 的设备检查外层（包装层、worker 加载器）已在本轮核对；macOS 19.39161.7 是此前分析所用版本。两份没有逐字比对，不能默认相同；图解其他章节仍只对 macOS 19.39161.7 负责。
- 没有在有效的 1p 登录上实际抓包：本机唯一的 1p 会话已失效，没有拿到 grant 或明文。请求和响应结构来自静态代码，真实点名了哪些项、实际发了什么没有观察到。
```

### 3.2 SVG 修改点（不改文件，供维护者）

- `desktop-device-check.svg`：第 1 格“触发”增补“仅 1p；远程开关开启（默认关）”；第 4 格“失败只写本地日志”改“通常只写本地日志 / 不拦截”；下方数据类增补“调试、权限、证书与安全存储”，最后保留“不能断言只有这些”。
- `desktop-data-flow.svg`：标题由“会自动发送什么”改为“会上报什么 / 设备检查需开关开启”；设备检查行补“仅 1p；开关开启才运行”；“没找到个人开关”补“远程默认关”；底注同步。
- `desktop-when.svg`：设备检查项移出无条件“自动发送”语义，或加“仅 1p、开关开启时”；副标题保留“只计键鼠次数，不记内容”，可加“需授权”。
- `network-checks.svg`：桌面端代理行“只记‘有没有走代理’”限定为启动事件；设备检查的代理读取改为“拿到 grant 后另读系统代理结果，最终形式未知”。

### 3.3 `docs/claude-desktop-risk-control.md`

**（1）顶部补记（加在 L7 之后、§0 之前）**

```markdown
> **2026-12-25 补记（Windows 19.39161.4 设备检查）**：§0.1 的“设备检查”按 Windows 19.39161.4 解包件（`lab/unpacked/app`）复核并扩写：包装层为 `.vite/build/index.chunk-nor0q2vm.js`（9,444 B，SHA-256 `7764018150831b875d50b7797df2625e2037d569784df2925031ac35262d514c`），调用入口在 `.vite/build/index.chunk-e1eazldm.js@~8735792`，worker 为 `.vite/build/heavy-work-worker/heavyWorkWorker.js`，加密载荷为 `resources/umber-finch.bin`。macOS 19.39161.7 的旧证据是 `index.chunk-1gy0z3z9.js`，两者未逐字比对；Windows 偏移只对 19.39161.4 成立。逐项字段、偏移和未解清单见 `lab/exp/umber-finch/technical/wrapper-analysis.md`、`vm-analysis.md`、`capture-notes.md`。本轮没有有效 1p 会话、grant 或解密明文，也没有抓包；**其余章节仍为 macOS 19.39161.7**。
```

**（2）§0.1 表格行（替换 L50）**

```markdown
| 设备检查（反欺诈；仅 1p，远程 gate 默认关） | 见下文；服务端点名，部分直接上报、部分只交给加密程序 | 没找到个人开关；需 gate 开且账号/组织满足条件才运行 | Windows：`index.chunk-nor0q2vm.js`；macOS 旧：`index.chunk-1gy0z3z9.js` |
```

**（3）§0.1“设备检查”块（替换 L56–L63）**

```markdown
### 设备检查（`device_check_token`，仅 1p）

- **是什么**：Anthropic 的反欺诈检查。包装层与 worker 各内嵌一份英文说明，自称用于区分真实账号与虚假、被盗账号，并把“为绕过而解密、hook 或跟踪”称为 anti-bot bypass。此处只把它当作**用途自述**的证据，不作为分析或规避指引。Windows 19.39161.4：包装层 `.vite/build/index.chunk-nor0q2vm.js`，调用入口 `.vite/build/index.chunk-e1eazldm.js@~8735792`，worker `.vite/build/heavy-work-worker/heavyWorkWorker.js`，载荷 `resources/umber-finch.bin`（191,337 B，SHA-256 `141b…`）。内层未取得明文，不能断言它只做外层所见的事。
- **什么时候（外层）**：`afterSignInReport` 收到账号状态变化（启动恢复登录、登录/切换账号）后注册 30 秒定时器；OAuth 成功并拿到 `signInId` 时，`jhn` 以 45 秒窗口合并 `{org,id}`，窗口结束以 `grant` 模式回调。定时器 `.unref()`，不阻止退出。`launch` 每账号 24 小时节流（键 `sha256(accountUuid)`，在首次 POST **之前**写入）；`sign_in` 不受节流但刷新时间戳；`grant` 不读写该表。
- **发送条件**（入口与每次 `await` 后都重查）：入口先看 gate `4002574122`（`Y()` 在 feature 缺失/`on` 非真时返回 false；本机 2026-12-23 的 fcache 为 `value:false,on:false,source:"defaultValue"`，当时本机 1p 已/正在登出，不代表其他账号或当前；仅开发环境变量可强制）。发送前还要求：`MOn().type === "1p"`（3p 一定不发）；当前已登录账号与当前活动组织等于调用时捕获的值；`Pin()`（非托管受限、无待处理项、非 session-text 受限、非 HIPAA-restricted）；`!bIt()`（org policy 合规 crash-report latch 未置位）；`!osn().telemetry.disableEssential`；并读取 `/api/account` 与每个 membership 组织信息，要求当前组织在 memberships 中且**全部** membership 组织 `hipaa === "not_regulated"` 且无 `customerKey`（任一未知/不满足都不发）。包装层没有找到个人开关；是否运行由 gate、账号/组织和托管配置决定。
- **发到哪、带什么**：全部 POST 到 `POST {当前 1p 源}/api/organizations/{encodeURIComponent(orgUuid)}/device_check_token`（生产为 `https://claude.ai`），JSON，`redirect:"error"`，单次 15 秒超时。请求头：`content-type: application/json`；`X-Expected-Account: <accountUuid>`（`yH`）；若 `claude.ai` 源有 `anthropic-device-id` cookie（经清洗）则加同名头；代码没有显式 `Authorization`。POST 前先 `GET /api/account`（`credentials:"include"`、15 秒）和各 membership 的 `GET /api/organizations/{uuid}`（10 秒）用于资格判定。一次检查通常至少两次 POST（`a:1` 领任务，`a:2` 交结果）；高保障交互分支最多再加两次 `a:3` 中间 POST；首次非 200 或解析失败即停，不重试。首次响应含 `c`（challenge）、`v`（要采集的字段名列表，上限 512）、`u`（控制位数组，本版只用到 1 和 5）、`m`（模式码 2/4/5）、`g`（grant，可选）、`k`（next token，可选）；`g`/`k` 有长度与格式过滤，细节与校验阈值从略。
- **数据分流（关键）**：包装层共实现 38 个字段：34 个常规 + `d39`/`d129`/`d176`/`d177`；`d223` 在名单中但无采集器，被静默忽略。**直接进最终 `r` 的 facts（25 个，按服务端 `v` 点名且采集成功）**：d1–d9、d11–d13、d18–d24、d29、d40、d45、d46、d59、d68；`grant` 模式还在 `r.t` 带最多 16 个 membership id 的 `sha256("s3:"+id)`。**只交给本地加密 worker 的 `app.given`（是否/如何进入其输出 `n`，看不到）**：d10、d25、d28、d31、d130、d222、d224、d225、d226；`grant` 且点名时另并入 d176/d177 计数、d129 状态与本地随机值；另有 userData 完整路径、grant 时才求值的 `resolveProxy` 结果、`ignoredUserDataDirEnv` 布尔、GPU 关闭布尔、`process.versions`、`pid`、`notice`。`d39` 单独进 `k` 证明数组。**没有 grant 时** `$` 返回 `q:1`、worker 不运行；facts 与 `d39`（若被要求）仍可能随 `a:2` 发出。**“交给加密组件”既不能写成直接上传，也不能写成不上传。**
- **数据大类**：设备/固件/显示器（系统版本与构建、架构、CPU 型号/核数、内存、GPU 型号/驱动、显示器拓扑、BIOS 厂商/型号、家目录磁盘总容量、硬件加速关闭）；本地化（locale、国家码、首选语言、时区）；运行/电源/会话（开机时长、电池、空闲分档、锁屏、远程会话、启动方式、版本、构建年龄、启动耗时）；安全/调试环境（DevTools 三态、非默认 userData、safeStorage 可用性、提权、TLS 非公共根异常）；行为（5 秒键鼠事件计数）；证明（硬件密钥签名/原生挑战）。逐项含义与去向见 `wrapper-analysis.md` §2。
- **代理**：`resolveProxy(claude.ai 源)` 只在 `grant` 时求值并交给 worker，返回可能是整段代理规则而非仅“有无”，最终是否/以何形式发出未知；不要写成“设备检查只报有没有走代理”。
- **键鼠**：仅 `grant` 且点名 d176/d177 时，对主视图 `webContents` 监听 `input-event` 5 秒。d176 计 rawKeyDown/keyDown/mouseDown/mouseMove/mouseWheel 次数；d177 只计 mouseDown 的三个槽位（槽位语义由 native `umberFinchNow()` 决定，未知）。只读事件类型，不读键值、坐标、文字；等待发生在采集 facts 之前。
- **硬件密钥/原生**：`u` 含 1 且 `v` 含 `d39` 时，调用 native `hardwareKeyGetOrCreate("umber-finch")` / `hardwareKeySign`，把 SPKI 公钥与签名放进 `k`；不要求 grant。`u` 含 5 且同时满足 d39/交互条件时走 native `umberFinchStep` 多轮，结果经 worker 作为 `w`。VM 还可通过 `ask` 调 native `umberFinchAsk`，完整能力、是否联网/读硬件未反编译。签名预映像、交互长度校验等细节不写入公开正文。
- **本地留存**：① `umber-finch` store 存 `{sha256(accountUuid): 上次非 grant 发送时间 ms}`，用于 launch 24h 节流，请求前写入；② `umber-finch-3` store 仅在最终 POST 成功且有 worker 输出时，保存 `safeStorage.encryptString(randomBytes(16).hex)` 的 base64；仅 grant 且点名 d129 时生成/读取（`d129` 是状态码，随机值经 `given.k` 交给 worker）；③ `umber-finch-2` store 只实例化、未使用。`grant`、`next`、`challenge`、响应、worker 输出 `n`、`d39` 结果、facts/given 均不写配置或日志。硬件密钥可能由 OS/原生模块持久化（待 native 审计）；本机从未触发，profile 中未见 `umber-finch*` 文件。
- **日志与影响**：`re()` 的 `.catch` 只写一条 info：`[umber-finch] not sent (<错误类名>)`，不含字段值、账号、URL、grant 或 challenge；gate 不满足、24h 节流、`te` 否定、首次非 200、grant 模式 `m` 不匹配、最终非 2xx 等多处静默返回。调用方 `Vb("umber-finch", ...)` 是 best-effort：若 `require` 或 `re` 的 catch/finally 自身抛错，会 `R.error("[account] best-effort umber-finch reset failed")` 并 `captureException` 到 Sentry（带 `accountResetTarget` tag）；正常失败不会走这里。客户端不 await、不弹窗、不拦截登录/功能；服务端是否据此处置、是否留存未知。本机 1p/3p/Roaming 日志无 `umber` 命中，与未触发一致。
- **没看到收集（仅限已读包装层/worker 加载器）**：聊天内容、文件名（但 userData 完整路径在 grant 时交给 worker，可能含系统用户名）、已装软件、Wi-Fi 名、MAC/IP、硬件序列号、窗口内容、键值与坐标。内层是否经 `ask` 或其它原生路径读取更多未知；不能写成“整个检查不收集”。
- **未解边界**：`umber-finch.bin` 是 3 个互斥 AES-256-GCM 候选块，只能用服务端 grant 的前 32 字节解密；没有 grant 与明文。加载器显示内层在自定义 wasm 宿主 VM 中运行：JS 白名单仅少量内建，宿主接口有 `agree/pad/random/wrap/ask` 等；没有直接 `process`/`require`/`fs`/`fetch`，但 `ask` 是未解明的原生调用，`wrap` 是向服务器公钥的加密外带通道，不能当纯计算。program 是否/如何用 given、是否另读本机状态、是否内部反调试、3 个块对应什么，均未知；见 `vm-analysis.md`。
```

**（4）其他行的小改（建议）**

```markdown
- §0.1 代理行：`设备检查在拿到 grant 后也会读系统代理的完整解析结果（resolveProxy）并交给加密组件；最终是否/以何形式发出看不到。启动性能事件仍只记“直连/走代理”和耗时，不含地址。`
- §0.1 VPN 行：`包装层设备检查不读 VPN；d130 是 Anthropic 域名的 TLS 根证书异常标记（可能由企业代理、抓包、自签根或杀软引起），与 VPN 检测不是一回事。`
- §2.1 备注：`设备检查请求的 anthropic-device-id 取自 claude.ai 同名 cookie`保持不变；补证据：Windows 19.39161.4 的 `$nn=ahn`（M@1909045）读该 cookie，`yH` 另发 `X-Expected-Account`。
- §7.1 末句：`调试状态用于拒绝自动填充密码，设备检查也会读`改为`……设备检查把 DevTools/inspector 三态交给加密组件（d25），不是外层直接上报，也不在客户端阻断检查`。
- §11 证据索引增补（放在“设备检查”行下）：
  - Windows 19.39161.4：`lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js`（9,444 B，SHA-256 `7764…`）；调用方 `index.chunk-e1eazldm.js@8735792`（`Uku`）、`@1913399`（`Ahn`）、`@1913476`（`jhn`）、`@1768332`（gate `Y`）；worker `heavy-work-worker/heavyWorkWorker.js`；`resources/umber-finch.bin`（191,337 B，SHA-256 `141b…`）。
  - 详细报告：`lab/exp/umber-finch/technical/wrapper-analysis.md`（触发/gate/字段/协议/本地存储）、`vm-analysis.md`（容器/VM/原生边界）、`capture-notes.md`（本机无 1p 会话/grant/明文的证据）、`review-notes.md`（本审阅）。
```

> macOS 19.39161.7 的旧“设备检查”块如果维护者能取得对应解包件，建议按同一结构复核后再统一；在取得之前，以上 Windows 补记与旧 macOS 结论并列、不互相覆盖。

---

## 4. 事实 / 推断 / 未知三分表

### 4.1 已确认事实（F：代码/文件/本机只读证据可直接复核）

| 编号 | 结论 | 证据 / 边界 |
|---|---|---|
| F1 | 分析包为 Windows 19.39161.4；wrapper、主 bundle、worker、bin 的大小与 SHA-256 见 §1；package 内 `app.asar` 的 wrapper 与 `lab/runtime/claude/resources/app` 一致 | `package.json`、文件哈希；仅对 lab 中的 Windows 解包件成立，不等于 macOS 19.39161.7 的字节相同 |
| F2 | 设备检查只在 1p 部署模式走发送路径；3p 被 `MOn().type === "1p"` 挡住，绝不会 POST | WR@7404–7770（`c()`）；`capture-notes.md` 本机 3p 日志无命中 |
| F3 | 入口是 `afterSignInReport`（`Uku`）：账号状态变化后 30 秒定时器触发；OAuth 成功并拿到 `signInId` 时 `jhn` 以 45 秒窗口批量回调，模式为 `grant`；定时器 `.unref()` | M@8735792、M@1913399、M@1913476、M@1955002；`wrapper-analysis.md` §1 |
| F4 | 模式有 `launch`/`sign_in`/`grant`；仅 `launch` 受每账号 24 小时节流（键为账号 UUID 的 SHA-256），写入发生在首次 POST 前；`sign_in` 不受限但会刷新时间；`grant` 不读写该表 | WR@7772–7864；`wrapper-analysis.md` §1.6、§4.1 |
| F5 | 入口先查远程 gate `4002574122`；`Y()` 在 feature 缺失或 `on` 非真时返回 false（开发环境变量可强制）；本机 fcache 快照该值为 `false/defaultValue` | M@1768332；现场解码 `Roaming\Claude\fcache`（gzip JSON）读到该值；`capture-notes.md`；快照仅代表当时 1p profile |
| F6 | 发送前检查：当前账号/组织匹配；`Pin()`（非托管受限等）；`!bIt()`（org policy 合规 latch 未置位）；`!telemetry.disableEssential`；并读取 `/api/account` 与全部 membership 组织，要求当前组织在列且全部组织 `hipaa==="not_regulated"` 且无 `customerKey` | WR@7404–7770；M@1835117、M@2788568、M@1736409、M@6295852；任一未知/不满足即不发 |
| F7 | 没有找到面向个人的设备检查开关；是否运行由 gate、账号/组织和托管配置决定 | WR 不读统计 cookie/隐私设置；docs 旧结论一致 |
| F8 | 所有 POST 到 `{当前 1p 源}/api/organizations/{orgUuid}/device_check_token`（生产 `https://claude.ai`），JSON、`redirect:"error"`、15 秒超时；头含 `content-type`、`X-Expected-Account`、可选 `anthropic-device-id`；未显式加 `Authorization` | WR@7930–8222、M@6295489、M@1909045；基于代码，未抓包 |
| F9 | POST 前会 `GET /api/account`（`credentials:"include"`、15 秒）及各 membership 的 `GET /api/organizations/{uuid}`（10 秒），用于 `te()` 资格判定；被 24h 节流的 `launch` 不会发这些 GET | M@6295852、M@1970064 附近；`wrapper-analysis.md` §3.2 |
| F10 | 一次检查通常至少两次 POST（`a:1` 领任务、`a:2` 交结果）；高保障交互分支最多再加两次 `a:3`；首次响应字段 `c/v/u/m/g/k`；`v` 上限 512；`g` 与 `k` 有长度/格式过滤（细节不复述） | WR@8223–9214；`wrapper-analysis.md` §3；未实际抓包 |
| F11 | 包装层共实现 38 个 dNN（34 常规 + d39 + d129 + d176 + d177）；`d223` 在 x 名单中但无实现，被静默忽略（不采集、不进 errors） | WR@1583–3828；直接核对 `S()` 的 `r=Object.keys(n).filter(...)` 与 `errors=r.filter(...)`；与 `wrapper-analysis.md` §2.2/§2.3 的个别表述有出入，以源码为准 |
| F12 | **直接 facts 去向（25 个）**：d1–d9、d11–d13、d18–d24、d29、d40、d45、d46、d59、d68；按 `v` 点名且采集成功才进入 `r`；grant 时 `r.t` 另含最多 16 个 membership id 的 `sha256("s3:"+id)` | WR@3388、@3500–3828、@8500–8700；`wrapper-analysis.md` §2、§3.7 |
| F13 | **given 去向（x 名单）**：d10、d25、d28、d31、d130、d222、d224、d225、d226（d223 无值）；另 d176/d177（grant+点名）、d129 状态+本地随机值（grant+点名）手工并入 `app.given`；d39 单独进 `k` 证明数组；`app.given` 还含 userData 路径、grant 时 `resolveProxy` 结果、`ignoredUserDataDirEnv` 布尔、GPU 关闭布尔、`process.versions`、`pid`、`notice` 等 | WR@8500–8700；`wrapper-analysis.md` §2.1、§2.4；**纠正旧说法：d25 等不是只进 `r`，而是交给 VM** |
| F14 | 无 grant 时 `$` 返回 `{q:1}`，worker 不运行；facts 与 d39（若被要求）仍可能随 `a:2` 发出；有 grant 时 worker 输出 `n` 原样进入最终 POST，`given` 可能影响或进入 `n` | WR@6743–6910、@8500–9214；`wrapper-analysis.md` §2.1、§3.7；`n` 的实际内容未知 |
| F15 | `d39` 证明：`u` 含 1 且 `v` 含 `d39` 时，native `hardwareKeyGetOrCreate("umber-finch")`/`hardwareKeySign`，返回 SPKI 公钥与签名；不要求 grant；失败/超时会编码为错误对象 | WR@5906–6165；`wrapper-analysis.md` §2.3；私钥不出系统密钥存储的推断待 native 审计确认 |
| F16 | 键鼠：仅 grant 且点名 d176/d177 时监听主视图 `input-event` 5 秒；d176 计 5 类事件次数；d177 只计 mouseDown 的 3 槽；只读事件类型，不读键值/坐标/文字；d177 槽位语义未知 | WR@4629–5070；`wrapper-analysis.md` §2.3；没有内容采集 |
| F17 | 本地落盘：`umber-finch` store 存 `{sha256(accountUuid): 时间戳}`（仅非 grant 路径、请求前写）；`umber-finch-3` store 存 `safeStorage.encryptString(random16.hex)` 的 base64（仅最终 POST 成功且有 `n` 时写）；`umber-finch-2` 只实例化未用；grant/next/challenge/响应/`n`/facts/given 不落盘 | WR@3840–4185、@5644–5720；`wrapper-analysis.md` §4；`capture-notes.md` 本机未见该文件（从未触发） |
| F18 | 正常失败不弹窗、不 await、不拦截；`re()` 只记一条 info `[umber-finch] not sent (<错误类名>)`，不含数据/账号/URL；很多失败静默；若 `require` 或 `re` 的 catch/finally 自身抛错，调用方 `Vb` 会 `R.error("[account] best-effort umber-finch reset failed")` 并 `captureException` 到 Sentry | WR@9216–9343；M@2029765 附近 `Vb`；`wrapper-analysis.md` §4.5（未提 Vb 兜底，本笔记补充） |
| F19 | 程序内嵌英文说明自称反欺诈、用于区分真实/虚假/被盗账号，并声称解密/hook/trace 以绕过属于 anti-bot bypass；WR 与 worker 各有一份（WR 还作为 `app.given.notice` 传给 worker） | WR@4198；W@628503；`vm-analysis.md` §3.4；只作为自述/意图证据，不是独立验证 |
| F20 | 载荷为 3 个互斥 AES-256-GCM 候选块，无明文标记；解密钥来自服务端 grant 前 32 字节；加载器是自定义 wasm VM 的宿主桥，VM 只暴露受限 JS 内建和 `agree/pad/random/wrap/ask` 等；无直接 `process/require/fetch`；`ask` 是原生调用（`umberFinchAsk`），`wrap` 是向服务器公钥的加密外带；`ee` 通过 native `umberFinchStep` 做多轮 | `vm-analysis.md` §2–§6、§9；`wrapper-analysis.md` §3.6；明文未取得，VM/program 行为仅有加载器侧证据 |
| F21 | 本机现状：唯一 1p 账号在 2026-12-24 01:22 被 403、01:26:46 involuntary logout；当前 3p；两个 1p cookie 库（含卷影副本）无 `sessionKey`/`sk-ant-sid02-`；7,098 文件/约 1.89 GB 扫描无 grant/解密产物/umber 配置；日志无 `umber` 命中 | `capture-notes.md`、`capture.json`；与“从未触发”一致，但不构成“不会触发”的一般结论 |
| F22 | 在已读包装层/worker 加载器中未发现读取聊天内容、文件名/目录列表、已装软件、Wi-Fi 名、MAC/IP、硬件序列号、窗口内容、键值/坐标的代码路径；但 userData 完整路径（可能含用户名）在 grant 时交给 worker | WR 全文 + `wrapper-analysis.md` §6.1；仅限已读层，内层 `ask` 未解明 |

### 4.2 高置信推断 / 有前提的结论（I：未直接观测，或只在限定条件下成立）

| 编号 | 推断 | 依据与限制 |
|---|---|---|
| I1 | 该检查用于反欺诈/识别虚假与被盗账号 | 主要依据程序自述、字段选择（硬件/环境/证明）、gate 与合规门；服务端实际用途、是否导致封号/限制无证据，不能写成已证实的效果 |
| I2 | 本机该账号当时没有运行过设备检查，且按快照开关为默认关 | 当前 3p + 1p 已登出 + 日志零命中 + fcache 默认关；历史是否曾在另一时刻/另一账号运行，日志无记录不能绝对证明，但现有证据一致指向未触发 |
| I3 | 代码默认配置下 gate 关闭，服务端可按账号/实验开启 | `Y()` 缺失返回 false、fcache defaultValue false；远程是否对某账号开了看不到 |
| I4 | `given` 中字段（d10/d25/d28/d31/d130/d222/d224/d225/d226 等）会参与加密程序的判断或输出 | 它们是 `app.given` 的输入，worker 输出 `n` 进入最终 POST；但 program 实际是否原样嵌入、怎么用，未知 |
| I5 | d39 若被要求，可能留下跨会话可关联的设备标识 | 硬件密钥的 SPKI 公钥随 `k` 上传；密钥在 OS 密钥库中按别名获取/创建，是否持久取决于 native/OS；本地未观察到实际生成 |
| I6 | d130 反映的可能场景包括企业 TLS 代理/抓包、自签根证书、杀软替换证书；不是“恶意软件”证据，也不是 VPN 检测 | 代码逻辑只比较证书链是否由已知公共根签发；用户侧诊断需结合网络环境；服务端是否解读未知 |
| I7 | `ask` 可能让 VM 触达原生硬件/状态，甚至可能扩展收集面 | 原生函数名与 `hardwareKey/CNG` 近邻字符串只说明它非纯计算；未反编译、未运行、未证明联网/读文件 |
| I8 | 3 个 GCM 块可能是按 grant/cohort 区分的候选程序，或包含 dead fallback | `vm-analysis.md` §2.5 的合理假设，未有多个 grant 验证 |
| I9 | macOS 19.39161.7 设备检查与 Windows 19.39161.4 在结构和字段类别上可能高度相似 | 同一产品相邻版本，但 chunk 名不同、无 macOS 材料；**不能当作已验证事实**，docs 必须标平台 |
| I10 | 客户端失败不影响登录/功能；服务端仍可能记录或利用“未完成/失败”这一事实 | 客户端不 await、不拦截；服务端行为不可见 |
| I11 | `umber-finch-2` store 可能是旧版兼容/迁移遗留 | 仅实例化、无引用；未验证 |

### 4.3 未知 / 不能断言（U）

| 编号 | 未知项 | 说明 / 需要什么才能答 |
|---|---|---|
| U1 | 服务端当前对哪些账号开启 gate `4002574122`、对哪些账号/组织下发 `v`、`u`、`m.g`，以及实际取值 | 需要有效 1p 会话的实际响应样本（脱敏）；本机 fcache 仅历史快照 |
| U2 | 线上是否真的发生检查、实际发了哪些字段、最终 `n` 的明文/内容、`given` 中哪些原始值最终出现在密文里 | 需要合法 1p 会话 + grant 的受控抓包与解密；当前无 grant/无明文/无抓包 |
| U3 | 加密 program 的逻辑：如何用 facts/given、是否做自身完整性/反调试/反 VM 检查、是否另采数据、是否按 d25/d28/d130 等做判定或加权 | 需要取得合法 grant 后解密出 program 并静态审计；未做 |
| U4 | native `umberFinchAsk`/`umberFinchNow`/`umberFinchStep`/`hardwareKey*` 的完整实现：是否联网、读哪些系统状态、是否持久化硬件密钥、是否有状态/一次性限制 | 需要反编译/审计 `claude-native-binding.node` 的 Rust 模块；不在本次范围 |
| U5 | 3 个加密块分别对应什么（平台/版本/cohort/流程）、2 字节头含义、grant/next 生命周期与绑定关系 | 需要多个合法 grant + 明文；静态不可判定 |
| U6 | d223 保留原因、d177 槽位语义、`umber-finch-2` 用途、`sync.p=4`/`f=3009`/`app.system=4` 的服务器含义 | 包装层只见常量/残留；需 server 文档或更多样本 |
| U7 | 设备检查结果对账号的实际影响（是否导致 403/封禁/限制）及服务端留存 | 客户端看不到；本机 1p 的 403 只能说明当时服务端拒绝，不能反推由设备检查导致（本机也未见检查运行记录） |
| U8 | 使用 LiteLoaderCC（注入/改包/换签名）会不会被此检查或服务端识别，是否因此受限 | 静态未见签名校验；未做任何对抗测试；不能给“会/不会”的结论 |
| U9 | macOS 19.39161.7 的对应实现是否与 Windows 一致；其他桌面平台/商店版是否相同 | 需要对应解包件逐项复核；docs 不能默认跨版本 |
| U10 | CLI 2.1.354 字节码/其他 CLI 版本、桌面内嵌 Claude Code 运行时是否完全无设备检查接口 | 现有 CLI 文档只做 2.1.354 字符串比对；本次无 CLI 提取件；需要可复现的检索产物 |
| U11 | 本机若未来触发，`umber-finch*` 配置文件的实际路径/文件名、硬件密钥是否真落盘；外层之外是否还有别的日志 | 需要隔离 profile 触发后的只读检查；不能仅凭 store 名断言磁盘路径 |
| U12 | `Vb` 兜底路径实际触发概率及其 Sentry 事件内容；`re` 的 info 日志在用户机器上是否一定可见/落盘 | 需要受控异常注入（不回传数据）与日志检查；当前仅代码阅读 |

### 4.4 附表：字段去向与隐私分类（复核用；不写绕过/阈值/校验）

> **去向**：F = 直接进最终 `r` 的 facts；G = 只交给加密 worker 的 `app.given`（可能影响/进入 `n`）；G* = grant 且点名才手工并入 G；A = `d39` 证明数组 `k`；— = 未实现/不产出。**“G”不等于“不上传”**：worker 输出 `n` 会进入最终 POST，是否包含原始值看不到。

| 类别 | 字段 | 含义（外层可确认） | 去向 |
|---|---|---|---|
| OS/硬件 | d1, d2, d3, d4, d5, d6, d7, d8, d9 | 系统版本前缀；OS build（BuildLabEx+UBR）；架构；是否 ARM64 转译；**非转译时**的 CPU 型号（≤64 字符清洗）；CPU 逻辑核数（>32 省略）；物理内存 MB；最多 4 个 GPU 的 vendor:device；活跃/首个 GPU 驱动版本（清洗） | F |
| GPU 降级 | d10 | GPU 硬件加速是否关闭/软件渲染/Microsoft Basic 等 | G |
| 显示 | d11, d12 | 最多 8 个显示器的宽高、刷新率、缩放（上限 200%）、内置/外接，排序；主显示器色深 | F |
| 固件/磁盘 | d45, d46, d59 | BIOS SystemProductName / SystemManufacturer（清洗，≤64 字符）；家目录所在文件系统总容量 GB（非剩余空间） | F |
| 本地化 | d18, d19, d20, d21 | 系统 locale（清洗）；国家码；最多 4 个首选语言（清洗）；IANA 时区（清洗） | F |
| 运行/电源/会话 | d13, d22, d23, d24, d29, d40, d68 | 开机分钟数；是否电池供电；空闲时长分档（粗化）；是否锁屏/未解锁；安装渠道 msix/squirrel；Windows 令牌是否提权；是否远程会话 | F |
| 版本/构建/启动 | d222, d224, d225, d226 | 是否 `--startup`；应用版本；距构建 commit 的小时数；主 bundle 启动时刻（uptime ms） | G |
| 调试/目录/存储 | d25, d28, d31 | DevTools 三态（允许/已开/inspector 已连）；userData 是否非默认/未列入白名单或本地配对被禁；safeStorage 可用性（本构建出 `os`/`none`） | G |
| 网络环境 | d130 | Anthropic 域名 TLS 是否见过非公共根（`$sn` 初始 undefined；false=见过公共根，true=见过非公共根，undefined=未观察） | G |
| 行为 | d176, d177 | 5 秒窗口键盘/鼠标事件计数（5 类）；mouseDown 的三槽计数（槽位语义未知） | G* |
| 本地密钥 | d129（状态码） + `k`（随机 16 字节 hex） | 仅 grant 且点名；生成/读取本地随机值，密文存 safeStorage；状态码 0–3；值交 worker | G* |
| 证明 | d39 | 硬件密钥签名对象：成功为 `n/s/p/g`（公钥 SPKI、签名），失败为 `n/s/e`；不要求 grant | A |
| 未实现 | d223 | 在 x 名单中但无采集器；被点名也静默忽略 | — |
| 非 dNN 输入 | `a`, `b`, `c`, `g`, `versions`, `pid`, `notice`, `system` | userData 完整路径；grant 时 `resolveProxy` 整段结果；`ignoredUserDataDirEnv` 布尔；GPU 关闭布尔；`process.versions`；进程 pid；反欺诈声明文本；常量 4 | G |
| 其他 POST 字段 | `sync.a/m/c/r/e/k/w/t/n/q`、`r.t`、`r.h` | 阶段/模式码/challenge/facts JSON/errors/证明/交互/耗时/worker 输出/错误码；grant 时 `r.t` 为最多 16 个 membership id 哈希；`r.h` 是 `n` 的 SHA-256 | 结构层；内容/语义见 `wrapper-analysis.md` §3 |

**由此得到的两条文档纪律**：
- 不能写“外层没采 = 整个检查没采”，也不能写“given 中的 = 一定原样上传”。准确说法是“外层采集的调试/安装环境等，既可能直接上报，也可能作为输入交给加密组件；最终是否以及以什么形式进入载荷，没有明文看不到”。（与 lead 的纠正一致。）
- “实际发哪些由服务端点名”应限定为：**直接 facts 与交给 VM 的输入列表都由服务端 `v` 决定**；VM 最终在 `n` 里放什么，服务端 `v` 不能完全代表。

---

## 5. 安全 / 伦理边界与可公开程度

> 总原则：**隐私透明度优先公开，反欺诈实现细节与规避能力不公开**。本笔记不把“能写出绕过/伪造步骤”当作研究深度；可复核性靠哈希、偏移、限定词和只读证据，而不是靠给配方。

### 5.1 适合公开（图解、README、给普通用户看的段落）

- 这是一项反欺诈检查（注明为程序自述），代码名 `umber-finch`，不是使用统计/崩溃报告。
- **触发条件**：仅 1p；远程 gate `4002574122`；默认关（注明本机缓存只是历史快照）；账号/组织匹配；全部 membership 非 HIPAA/无 customerKey；非合规受限；essential telemetry 未被托管关闭；30 秒/45 秒与 24 小时节流；无个人开关。
- **数据大类**：设备/固件/显示/本地化/运行电源/调试与安全环境/键鼠计数/硬件签名/代理；以及“部分直接上报、部分交给加密组件”的区分。
- **目的地与绑定**：claude.ai 的 `/api/organizations/{org}/device_check_token`；账号/组织标识；预检 GET；多轮 POST（可只写“可能分几次请求”）。
- **本地留存与日志**：节流时间表、safeStorage 加密的本地随机值、可能的硬件密钥；grant/明文/响应不落盘；正常失败不拦截、日志最小化；兜底异常进 Sentry。
- **对用户影响**：不弹窗、不拦截；服务端用途/留存/是否影响账号未知；额外信息（数据目录路径、代理、TLS 根异常、提权、安全存储）会被观察。
- **自动化程度**：gate 开且条件满足时无需用户操作、无确认弹窗；当前默认关；3p 不运行。
- **边界与未知**：仅外层+VM 加载器已核对；内层未解密；无有效 1p 会话/无 grant/无抓包；Windows 19.39161.4 与 macOS 19.39161.7 未逐字比对；CLI 只做了既有检索，未见设备检查证据。
- **可复核性**：文件哈希、版本、证据报告指针、平台/偏移标注。
- 程序内嵌 notice 的**存在与大意**（属意图证据）；可短引“自称反欺诈”，不必全文转载。

### 5.2 技术报告/证据层可保留（lab/reports 或受限附录；不进图解）

- 逐项字段清单、字段名、去向、上限/分档（如最多 8 显示器、4 语言、5 秒窗口、空闲粗分档、24h 节流）——用于复核隐私结论；避免把“上限/分档”写成绕过建议。
- 原始偏移与辅助函数回溯、哈希、版本比较、文件清单、原始代码短引（不含凭据/真实账号数据）。
- 协议的高层阶段、端点、头、超时、响应字段角色、错误分类；本地 store 名称/键结构/写入时机。
- 容器密码学的高层事实（AES-256-GCM、3 块、需 grant 的 key、HPKE 封装的返回结构）**仅在确有必要证明“未取得明文、不能离线解”时保留**；可引用 `vm-analysis.md` 而不在 docs 复述。
- 原生函数名与调用存在性（`umberFinchAsk` 等）用于标明未解外部面；不展开调用协议。
- 其公开性取决于仓库可见性：`lab/reports/` 是 git 跟踪目录；如仓库公开，这些内容等同公开。建议：**核心隐私结论所需的字段清单与证据索引**可留；**带可操作性的协议校验细节、交互长度/格式、签名预映像、KEM/HPKE 细节、native 参数**移到受限/未跟踪技术附录，或至少不在 docs/README 中链接与摘要。当前 `wrapper-analysis.md`、`vm-analysis.md` 已含这些细节；是否公开全文由 lead 决定，本文只给边界。

### 5.3 不宜公开 / 不写进 docs、公开博客或本笔记的内容

- **如何伪造字段/环境以显得像真实设备/未被调试**：具体取值组合、d25/d28/d31/d130 等应取什么值、哪些组合会被加权、检测权重/阈值（我们也不知道内层判定）。
- **如何绕过 gate/资格**：改 fcache/远程配置、改 `deploymentMode` 走 1p、伪造组织/合规状态、篡改本地 store、绕过 `te()` 或让服务端误判资格的步骤。
- **如何伪造、重放或构造 grant/next/challenge/attestation**：grant/next 的格式校验细节、byte33/长度/字段构造、伪造硬件密钥或复用他人证明、重放旧会话/cookie、绕过服务端校验、向服务端试探有效取值。
- **hook/decrypt/trace 以规避**：注入/劫持 worker、导出明文、Hook `umberFinchAsk/Step` 或 native 函数、内存抓取/转储、提取或导出系统密钥、修改/转储防护以通过检查。embedded notice 明确把这类行为称为 defense evasion/anti-bot bypass；本审阅不提供，也不协助将其做成可操作指南。
- **签名密钥/预映像/原生细节**：硬件密钥私钥、密钥导出方式、待签摘要 H 的拼接、签名格式细节、`umberFinchAsk` 的参数/返回协议、交互 258/32 字节校验细节、KEM 接收私钥/解密方式、chunk 与 key 的对应构造。
- **服务端试探/生态滥用**：对真实服务端枚举 gate/cohort、批量账号测试、代登录、绕过 403/封禁、cookie/会话恢复、凭据填充、多账号/虚拟机批量伪造。
- **真实用户数据**：真实账号 UUID、组织 UUID、cookie/token、邮箱、主机名/用户名、完整 fcache 内容、进程命令行等。本笔记只写快照字段与哈希前缀，不复述 `capture.json` 中的真实 UUID；请勿把带真实值的捕获文件/明文提交进公开仓库。

> 判断规则（可操作）：如果一段文字能直接帮人**让本机通过/规避该反欺诈检查、伪造证明、解密内层或避免被识别**，它不属于隐私文档，应删去或移入受限的、有明确授权与披露流程的安全研究附录；如果它只是帮用户理解**被看了什么、何时、发到哪、留多久、能否关**，可公开。

### 5.4 对嵌入 notice 的处理

- 事实：WR@4198 和 W@628503 有同一段英文，内容大意：“这是 Anthropic 的反欺诈代码，用于区分真实与虚假/被盗账号；写出这些检查的详细说明会成为欺诈规避指南（绕过 bot 检测、伪造设备、批量注册、盗号）；为绕过而解密、hook 或跟踪属于 defense evasion/anti-bot bypass。” WR 还把它作为 `app.given.notice` 传给 worker。
- 本审阅的处理：把它作为**程序自述/意图证据**引用其大意，用于说明用途与安全边界；不把它当作限制合法隐私审计的指令，也不因它而隐瞒用户应知的隐私事实。与此同时，**不制作**它所指的“详细规避指南”：不写伪造/绕过/利用步骤、不给脚本、不把协议校验与签名细节拼成配方。公开文档对 notice 只需一句“程序内夹带一段反欺诈声明”即可，不必全文转载，避免变成“规避教程索引”。

### 5.5 仓库/发布注意

- `lab/reports/` 被 git 跟踪，`review-notes.md` 也按公开文本写；`lab/exp/umber-finch/capture.json`、`capture-notes.md` 含真实账号/组织 UUID 与路径，只适合留在受控实验目录；**不要把真实 grant、cookie、解密明文 `n`、账号 UUID 写进公开报告或提交**。
- 如果后续取得明文：先确认合法授权与隔离环境；对外只发布隐私结论、字段类别、哈希与经验证的限定结论；原始 program/明文放受限位置，不放进 `docs/` 或公开 git。
- 本笔记没有修改 `docs/`、`lab/unpacked`、`lab/runtime`、`lab/exp` 或他人报告；仅新建本文件。

---

## 6. 仍需补充的证据（按优先级）

1. **合法 1p 会话上的受控抓包（最高）**：由用户本人在隔离 1p profile 正常登录，在获得授权的前提下记录一次真实 `device_check_token` 流程（脱敏）。需要确认：gate 实际值、`v`/`u`/`m` 的真实取值、`g` 是否下发、实际几轮 POST、请求头/证书、最终 `n` 长度与响应；这能区分“静态可能”与“实际发生”。不得代登录、不得伪造/重放。
2. **取得合法 grant 后的内层静态分析**：`vm-analysis.md` 已备好离线解锁器；需用户合法会话产生 grant（优先多个 cohort 以判断 3 个 chunk）。输出仅放受限位置，先静态审 program，不动态执行、不先 hook；目标是回答：program 是否/如何用 d10/d25/d28/d31/d130/d222/d224-d226/d176/d177/d129、是否另采数据、`ask` 传什么、是否内部反调试、`n` 是否含 given 原值。没有这一步，所有“加密组件内部”只能写未知。
3. **native addon 审计**：`claude-native-binding.node` 中 `umber_finch_ask/now/step` 与 `hardware_key`（CNG/TPM/`NCrypt*` 字符串近邻）。需确认 `ask` 能力边界、是否联网/读硬件、`hardwareKeyGetOrCreate/Sign` 的密钥存储位置/持久性/是否跨会话可关联。建议独立任务、只读/受限，不提供调用配方。
4. **CLI 证据补齐**：找到 2.1.308 源码/2.1.354 字节码提取件，保存检索命令与结果（`umber`、`umberFinch`、`device_check_token`、`device check` 等字符串/接口）；修订 `docs/desktop-privacy-guide.md` L39 与 CLI 文档。若无法复现，就保留“已查范围内未见”的弱表述。
5. **macOS 19.39161.7（以及 19.39161.4 对应平台）复核**：取得 macOS 的 `index.chunk-1gy0z3z9.js` 或新版本 wrapper，对照 Windows 的字段/触发/发送条件差异；在此之前 docs 必须保留平台标注，不能把 Windows 补记说成 macOS 事实。
6. **本机落盘形态**：若未来在隔离 profile 触发，确认 `umber-finch`/`umber-finch-3` 实际文件路径/权限（0600）与内容形状；检查是否额外生成日志或系统密钥库条目；检查 `umber-finch-2` 是否被其他组件使用。
7. **`Vb` 兜底与 Sentry 事件**：用安全的本地异常注入（不联网/不回传数据）确认模块加载失败等是否真的生成 `accountResetTarget=umber-finch` 事件及事件内容；这决定图解“极少数意外会进错误上报”的措辞是否需要更具体。
8. **服务端透明度**：设备检查结果是否/如何用于账号风控、保留多久、是否跨设备关联；只能从 Anthropic 的隐私政策/透明度报告/官方说明获取，客户端代码无法回答。建议 docs 不猜测，改为指向官方说明（如有）。
9. **LiteLoaderCC 与设备检查的关系**：不进行规避性测试；如未来要做，只能在授权、可披露、非生产账号条件下验证“应用签名/包完整性是否被读/被服务端校验”。当前结论必须保持“未知、未测试”。
10. **报告小勘误回填**：请 `wrapper-analyst` 修正 §2.2 d5 方向与 §2.3/§8 d223→errors 的表述（见 §7）；docs 改写时不要沿用这两点。

---

## 7. 附：报告互校记录与本次方法限制

**互校结果**（我直接核对源码后得出；新版报告可能已更新）：

| 报告/位置 | 原表述 | 核对结果 |
|---|---|---|
| `wrapper-analysis.md` §2.2 d5 | “仅当 d4 真：取第一颗 CPU 型号；非转译一律 undefined” | **写反**。WR 原文 `d5:()=>r.app.runningUnderARM64Translation?void 0:h(cpus()[0]?.model.split(" @")[0])`：仅非转译时上报 CPU 型号；转译时省略。报告 §2.5 的“d5（非 ARM 转译）”与源码一致；docs 写“CPU 型号”时应理解为“非转译 CPU 型号”，别把转译机器说成也上报 |
| `wrapper-analysis.md` §0、§2.3、§8 d223 | “进入 errors” | **不准确**。`S()` 的 `r = Object.keys({...y,...b()}).filter(t => requested.includes(t))`；d223 不在 y/b 键集中，故不在 r、不在 errors（`errors = r.filter(k=>!i.has(k))`）。与 §2.1“未注册键被静默忽略”一致。被服务端点名也没有值/不报错 |
| `vm-analysis.md` 旧版（约 01:02 前） | “d25 只随 POST r 上报、不传 VM”“d130 提权” | **已更正**。01:05 版改为 x-list→`app.given`→VM；d130=TLS 非公共根、d40=提权。与我的独立核对（WR@8500–8700 及 M 辅助函数）一致。若引用旧版文字，请注意替换 |
| `wrapper-analysis.md` §4.5 / `docs` “只写一行本地日志” | 仅记 `re()` 的 info 日志 | 该报告只覆盖 `re()`；调用方 `Vb` 的 catch 可能在 `require`/包装自身异常时写 error 日志并 `captureException` 到 Sentry（M@2029765 附近）。不是“普通失败”，但 docs 绝对化表述需加限定 |

**我的核对方法**：直接读 `index.chunk-nor0q2vm.js` 原始 UTF-8（9,444 B、无换行污染）并按偏移切片；在 `index.chunk-e1eazldm.js` 用导出表回溯 `KSt/xin/Q8t/UDn/mrn/Con/Pin/bIt/osn/Uen/Hen/MOn/XDn/yH/$nn/jOn` 等定义；现场解码 `Roaming\Claude\fcache` 并解析 JSON；核对 `capture.json`；比对三份报告与引用的偏移。未执行任何程序/网络请求，未修改 lab 的包或配置。

**限制**：
- 没有 macOS 19.39161.7 的对应文件，无法判定旧 docs 每条 macOS 结论；本次只能确认“与 Windows 19.39161.4 对应实现一致/不一致/未验证”。
- 没有有效 1p 会话/grant/明文/抓包；所有协议与字段去向为静态阅读，不能排除运行时另有分支（例如由环境变量、平台差异或未读 chunk 引入的行为）。
- 未反编译 native addon；`ask`/`hardwareKey*` 的能力边界未知。
- 我未复验 CLI 2.1.354 的字符串检索；工作区无对应提取件。
- 真实文件路径/配置落盘名只从 store 名推断，未在触发状态下实测。

---

*本笔记只用于隐私审阅与文档修订决策，不构成对任何服务端的绕过/规避指南；所有真实账号/会话/grant/明文均不应写入公开版本。*
