# umber-finch 包装层静态分析（Claude Desktop Windows 19.39161.4）

- **分析对象**
  - 包装 chunk：`lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js`，9,444 字节，SHA-256 `7764018150831b875d50b7797df2625e2037d569784df2925031ac35262d514c`（文中记作 **W@**，后接该文件的字符偏移，从 0 开始；该文件只有 3 个物理行，实际是一个压缩后的 IIFE）。
  - 主 bundle（调用方与所有辅助函数）：`lab/unpacked/app/.vite/build/index.chunk-e1eazldm.js`，9,073,955 字节，SHA-256 `c36cb8c684a52e10c15bf895dec95af78d8d188cdcb9b38e351d7610c006a78f`（记作 **M@**，字符偏移）。
  - 加密载荷：`lab/unpacked/app/resources/umber-finch.bin`（191,337 字节）；其内部由 `vm-analysis` 任务负责，本文只写包装层与 worker 的接口契约。
- **方法**：以未改动的原始 chunk 为准逐字符读取，用偏移定位；`wrapper-tmp/lead-wrapper-pretty.tmp.js` 是早先的暴力换行稿，会在正则、模板字符串和跨行表达式处产生假象，**本文未以它为证据**。调用方及辅助函数按 `exports.<name>` → 本地标识符 → 定义体的方式在 M 中回溯（见 §7）。
- **边界**：本文是隐私透明度与安全审计，只描述数据类别、触发条件、协议结构与本地持久化。**不包含**伪造设备字段、绕过 gate、伪造/重放 grant、规避服务端校验的步骤；对挑战摘要/签名只做审计级描述，不展开拼接格式。W 中显式包含 Anthropic 的反欺诈声明常量 `D`（W@4198），本文记录它作为 `app.given.notice` 被送入 worker 这一事实，不将其作为规避指南。
- **外部实测**（来自 `capture-notes.md` 与 lead 2026-12-25 补充，不是静态事实）：本机当前只有 3p 登录态；唯一 1p 账号在 2026-12-24 已被 `/api/account` 以 403 拒绝并登出；`Roaming\Claude\fcache` 中缓存的 1p 远程配置 `4002574122 = {value:false,on:false,off:true,source:'defaultValue'}`；profile 中未发现 `umber-finch*` 存储文件。因此包装层在本机没有进入过实际发送路径，下面的协议是**静态可读但未经真实抓包验证**的实现。

## 0. 结论摘要

1. 入口是 `Uku(e,t)`（M@8735792，`afterSignInReport`）：账号登录态变化后注册 30 秒定时器（`Hku=3e4`，`.unref()`），定时器到点时先检查远程 gate `4002574122`，再懒加载 W 并调用 `sendUmberFinch`。除 30 秒的 `launch`/`sign_in` 路径外，OAuth 回调里 `jhn(orgId, signInId)` 会以 45 秒窗口批量攒 `{org,id}`，窗口结束后回调同一个函数，模式变为 `grant`。
2. 只有 **1p** 部署、当前账号/组织匹配、`4002574122` 打开、若干合规门（非托管、无 managedKeys、非 HIPAA-restricted、无 org policy crash-report latch）、`telemetry.disableEssential` 未关闭、当前组织 membership 的 HIPAA 结果为 `not_regulated` 且无 `customerKey` 时才会 POST。3p 一定不发。
3. 服务器通过第一次 POST 的响应 `v`（dNN 字符串数组）决定请求哪些字段；`g` 是 grant，`k` 是 next token，`c` 是 challenge，`u` 是控制标志（本版本只用到 1 和 5），`m` 是模式码（2/4/5）。**发送哪些 dNN 由服务端决定，客户端只有一份实现白名单**；`d223` 在白名单里但没有采集器，会被静默忽略（不产出，也不进 `errors`）。
4. 包装层共实现 38 个 dNN：34 个常规字段（S 的注册表）、`d39`（硬件密钥证明）、`d129`（随机 16 字节密钥及状态）、`d176`/`d177`（5 秒输入事件计数）。另有 `d223` 被声明为 given 但未实现。字段去向分三类：`facts`（进入最终 `r` JSON）、`given`（作为 `app.given` 传给本地 worker；worker 输出 `n` 随后原样进入最终 POST）、`d39` 的 `k` 证明数组。
5. 本地会写两类配置 store：`umber-finch` 保存 `{ sha256(accountUuid): sentAtMs }`，只对 `launch` 做 24 小时每账号节流；`umber-finch-3` 保存 `a` = safeStorage 加密后的 16 字节 d129 密钥（仅最终 POST 成功且 worker 返回结果后落盘）。grant、next、challenge、worker 返回的 `n` 均不落盘。
6. 异常只在 `re()` 中记录一条 info 日志：`[umber-finch] not sent (<错误码或错误类名>)`。普通 gate 不满足、第一次 POST 非 200、最终 POST 非 OK 都是静默返回，不写 warn/error。
7. 包装层能确定的数据收集范围很广但边界清晰（设备/GPU/显示/电源/空闲/调试/重定向/TLS 根/固件/输入计数等）；**加密 worker 如何利用 `given`、产生什么 `n`、是否访问其他本机状态，不在包装层可证范围内**，见 §5。

---

## 1. 触发入口与发送前置条件

### 1.1 调用链

```
account state watcher (M@2031244 附近)
  → Ob.get().afterSignInReport(accountUuid, <signIn 启发式布尔>)
  → Jku.afterSignInReport === Uku (M@8738951)
  → Uku(e,t): 注册 30s setTimeout；Ahn(e,n) 注册 grant 回调
  → n([memberships]) / n() 内: Y("4002574122") && 懒加载 W → sendUmberFinch(e, r, n)
  → W 的 re(e,n,r) → ne(e,n,i).catch(log).finally(release)   (W@9216)
```

- `Uku(e,t)`（M@8735792–8736200 左右）：
  ```js
  let n = n => {
    let r = n ? "grant" : t ? "sign_in" : "launch";
    Y("4002574122") && Vb("umber-finch", () => require("./index.chunk-nor0q2vm.js")
      .then(x => x.sendUmberFinch(e, r, n)))
  };
  setTimeout(() => n(), 30000).unref();
  Ahn(e, n);
  ```
  - 第二参数 `t` 是账号 watcher 算出的“是否像新登录”的布尔；它不是模式字符串本身。精确表达式为 `i && !o || c || s && (ETn() || Bb())`（M@2031244 附近），其中 `r` 是登录态翻转、`i` 是账号 UUID 变化、`n` 是首次观测，`c` 是从无缓存账号到已登录，`s` 是同一 UUID 重新登录且满足额外条件。**该表达式为真 = `sign_in`，否则定时器路径 = `launch`。**
  - `Ahn`（M@1913399）只是保存当前回调 `khn=t`；`jhn(org,id)`（M@1913476）在 OAuth 成功且拿到 `signInId` 时被调用（M@1955002），把 `{org,id}` 入队并在 45 秒（`Thn=45e3`）后回调 `khn(Ehn)`。回调参数是数组，故为 `grant`，同时该数组作为 `ne` 的第三个参数 `i`（用于算 `s`）。
  - `jhn` 的调用点在 OAuth 逻辑中：`jhn(t.orgId, s.signInId)`；`Ahn` 在账号变化时清掉旧的 pending 条目与定时器并重绑回调，同一账号则只替换回调函数。
  - `sendUmberFinch` 被调用时才会 `require` W；W 顶层会实例化 `umber-finch-2` store 并定义所有 schema（W@739、W@1583 等）。

### 1.2 三种模式

| 模式 | 来源 | 传给 `ne` 的第三参数 `i` | 第一 POST 的 `m` |
| --- | --- | --- | --- |
| `launch` | 30 秒定时器 `n()`，`t` 为假 | `undefined` | 不发送 `m` |
| `sign_in` | 30 秒定时器 `n()`，`t` 为真 | `undefined` | 不发送 `m` |
| `grant` | `Ahn` 回调在 45 秒后收到 `Ehn` 数组 | `[{org, id}, ...]` | 发送 `m:5` |

`grant` 的 `i` 决定 `s` 是否存在：`s = i?.filter(x => x.org.toLowerCase() === o?.toLowerCase()).slice(0,16).map(x => sha256("s3:"+x.id))`。这就是 `r.t` 中最多 16 个“membership id 的域分离 SHA-256”的来源；非 grant 路径没有 `s`、`r.t` 也不出现。`s` 为空数组（grant 但没匹配当前 org）会在前置门直接 return。

### 1.3 `c()` 发送门（W@7576–7770）

每次发送前、以及多个 await 之后都会重新调用：

```js
c = () => t.Uen() === e && t.Hen() === o
       && t.MOn().type === "1p"
       && t.Con("4002574122")
       && t.Pin()
       && !t.bIt()
       && !t.osn().telemetry.disableEssential;
```

逐项审计含义（辅助函数回溯见 §7）：

| 条件 | 含义 | 不满足时 |
| --- | --- | --- |
| `Uen() === e` | 当前账号 UUID 等于调用者传入的 `e`（`Uen` 返回已登录账号 UUID；未初始化时可能为 `undefined`，已登出为 `null`；定义 M@2028796） | 静默 await 处 return |
| `Hen() === o` | 当前活动组织 UUID 等于调用开始时捕获的 `o`（来自 `lastActiveOrg` cookie/内存覆盖；M@2024563） | 同上 |
| `MOn().type === "1p"` | 当前部署模式 `type` 严格等于 `"1p"`；`"3p"`/custom-3p 均不发送 | 直接 return；**这是 3p 不触发的根门** |
| `Con("4002574122")` | 远程 gate `4002574122` 当前为开（传入 `Y`，M@1768332）；调用方 `Uku` 在 30s 到点时也先查同一个 gate（M@8735869） | 不加载 W 或 return |
| `Pin()` | `Qan()`（M@1835117）：`!o4t() && Vh().length===0 && !L_() && !op()`：①不是 managed 部署/`managedUnusable`；② `ph().managedKeys` 为空；③ session text 未受限（`Yan.__sessionTextRestricted !== true`）；④不在 HIPAA-restricted cowork 模式（`op()`：`ap()==="restricted"`，由 `coworkHipaaRestricted` 远程配置或 latch 决定） | return |
| `!bIt()` | `bIt = pA`（M@2788568）返回 `fA`：org policy 触发“crash reports are off for the rest of this run”的合规 latch（`BKr`，M@2788362 附近）；`fA` 只会置真、本进程不重置；3p 不走该 latch | return |
| `!osn().telemetry.disableEssential` | 生效配置（`J()`，M@1736409）的 `telemetry.disableEssential` 为假；即 essential telemetry 未被配置/策略关闭 | return |

> 说明：`c()` 包含远程 gate 与配置标志，所以即使 `Uku` 入口 gate 通过，发送阶段仍可能被再次挡住。本机只读 fcache 中 `4002574122` 是 `defaultValue` 的 off，且当前是 3p；两者任一项都足以使本机不发送。

### 1.4 `te(e,o)`：org / account / HIPAA / customerKey 门（W@7121–7398）

```js
async function te(e,o) {
  let r = await t.hH(e);                      // GET {base}/api/account（带 X-Expected-Account）
  let ids = J.safeParse("unread" in r || r.membershipsIncomplete || r.memberships)
             .data?.map(({organization:x}) => x.uuid) ?? [];
  let info = await Promise.all(ids.map(id => t.Aen(id))); // GET {base}/api/organizations/{uuid}
  return ids.includes(o.toLowerCase())
      && info.every(x => x.hipaa === "not_regulated" && !x.customerKey);
}
```

- `hH(e)`（M@6295852）：`GET {base}/api/account`，`cache:"no-store"`、`redirect:"error"`、`credentials:"include"`、15s 超时；响应账号 UUID 必须等于传入 `e`（大小写不敏感），并返回 `settings`、`memberships`、`membershipsIncomplete`、`email`。若 `unread` / UUID 不符 / 非 2xx / JSON 不合法，`J.safeParse(...)` 失败 → `ids=[]` → `te` 为假。
- 当前 `o` 必须出现在 membership 的 `organization.uuid` 列表中（比较时 `o` 转小写）。
- 对**每一个** membership 组织都调用 `Aen`（`pEn`，M@2035385），后者在部署模式 `hasOrgPolicyBackend()` 为真时才会读组织信息（`mxn`，10s 超时）；否则 `hipaa:"not_known"`。
- 返回值必须全部满足：`hipaa === "not_regulated"` **且** `!customerKey`。`pEn` 中 `customerKey` 可能是布尔/`"not_known"`（真值），HIPAA 结果可能是 `"regulated"` / `"not_known"` / `"not_regulated"`；任何非精确 `"not_regulated"` 或真值 `customerKey` 都让 `te` 为假。
- 因此实际影响：**只要当前账号的任一 membership 组织是 HIPAA/其他受监管、带 customerKey、状态未知，或没有 org policy backend，就不发送**；不是只检查当前组织。

### 1.5 直接 return / 放弃发送的条件（按发生顺序）

以下任一条件成立都不会发出下一次 POST（多数不写日志）：

| 阶段 | 条件 | 结果 |
| --- | --- | --- |
| 调用方 | `Uku` 定时器到点时 `Y("4002574122")` 为假 | 不加载 W，不调用 |
| `ne` 入口 | 无当前组织 `!o` | `return` |
| 入口 | grant 模式（`i` 有值）但 `s` 为空数组（`s?.length===0`） | `return` |
| 入口 | `!c()`（§1.3 任一项） | `return` |
| 入口 | `n==="launch"` 且 24h 节流表中已有 `sha256(e)` 的同账号记录 | `return` |
| 入口 | `!await te(e,o)` | `return`（此前会发 `/api/account` 与 org GET） |
| 入口后 | 再次 `!c()`（等待期间账号/组织等可能变化） | `return` |
| 第一次 POST 后 | `p.status !== 200` 或 `!c()` | `return` |
| 第一次 POST 后 | `s` 存在（grant）且响应 `m !== R[n]`（5） | `return` |
| 输入采集后 | `!c()` | `return` |
| 数据采集后 | `!c()` | `return` |
| 最终 POST 前 | `!c()` | 不发送 `a:2` |
| `$()` 内部 | `m.g` 缺失/空 | 不调 worker，返回 `{q:1}`；流程继续 |
| `A()` 内部 | 主 view `t.lxn?.webContents` 不存在/已销毁，或 d176/d177 都未请求 | 返回 `{}`，不等待 5s |
| `Q()` 内部 | 无 native binding | 返回 `{n:"d39",s:2,e:3}`，不 throw |
| `E()` 内部 | safeStorage 不可用 | 返回 `[0]`（d129=0，无密钥） |
| 异常 | fetch/JSON/schema/`A`/resolveProxy 等抛出 | 不发送或中止；由 `re` 记录一条 info 日志 |

补充：
- 第一次 POST 若返回 200 但 JSON/schema 不合法，`K.parse` 抛错 → `re` 捕获 → info 日志，不会继续。
- 第一次 POST 非 200 **静默**返回；最终 POST 非 2xx 只是不保存 d129 新密钥（`.ok` 为假），不记录日志、不重试。
- `$()`、`Q()`、`ee()` 内部各自吞掉 worker/原生调用错误并编码成 `q`/`e`/数组，不一定会让 `ne` reject。

### 1.6 触发时点小结

- 只在账号登录态 watcher 认定“登录/切换/首次观测”并调用 `afterSignInReport` 时启动；不是周期任务。
- `launch`/`sign_in`：**30 秒后**只尝试一次（`setTimeout`）；`unref()` 不阻止退出。
- `grant`：OAuth 成功且拿到 `signInId` 后，45 秒批窗口结束时尝试一次；同一账号下多个 `{org,id}` 会合并到一次数组。
- 每账号 `launch` 24h 节流；`sign_in` 不受 24h 阻止但会刷新节流时间戳；`grant` 不读写节流表。
- 远程 gate 在入口与 `c()` 中多次检查；定时器期间 gate 关闭也会被 `c()` 挡住。

---

## 2. 完整数据项清单

### 2.1 `y`/`b` 注册表与 `S()` 的语义（W@1583–3828）

```js
y = { d1: ..., d2: ..., ..., d226: ... };
function b(){ return { d45:..., d46:..., d68:... }; }

async function S(requested) {
  let n = {...y, ...b()};
  let keys = Object.keys(n).filter(t => requested.includes(t));
  let i = new Map, a = [];
  for (let k of keys) {
    await setImmediate();
    a.push((async () => i.set(k, await n[k]()) )().catch(() => void 0));
  }
  await t.bwn(Promise.all(a), 8000, void 0);
  let pick = want => Object.fromEntries([...i].filter(([k]) => x.includes(k) === want));
  return { facts: pick(false), given: pick(true), errors: keys.filter(k => !i.has(k)) };
}
```

- 只采集 `requested`（即服务端 `v`）∩ 已注册键；**未知键被静默忽略**，不会出现在 `errors`。
- 每个采集器独立执行、独立 catch；抛错或 8 秒内未完成 → 该键进入 `errors`，不发值。超时后底层 promise 不会被取消。
- `given` 与 `facts` 的划分仅由固定数组 `x` 决定：
  ```js
  x = ["d10","d25","d28","d31","d130","d222","d223","d224","d225","d226"]  // W@3388
  ```
  x 中已实现的 `d10/d25/d28/d31/d130/d222/d224/d225/d226` 采到后进 `given`；其余进 `facts`。`d176/d177/d129(+k)` 不进 S，稍后手工并入 `given`；`d39` 不进 given，走 `k` 证明数组。（`d223` 只在名单里，无采集器。）
- 采集器返回 `undefined` 时 `i` 仍会 `set` 该键，所以**不会被计入 `errors`**；只是该键在 JSON 里因 `undefined` 而被省略（或对 worker 为 undefined）。
- **重要（given 不是“只存本地/不发送”）**：`$` 把 `given` 对象（`{...w, ...y, d129, k, a, b, c, g, notice}`）作为 `app.given` 交给本地加密 worker；worker 返回的 `n` 会被原样放入最终 `a:2` 的 `sync.n`。因此 x 字段（d10/d25/d28/d31/d130/d222/d224/d225/d226 等）**会进入 worker**，不能写成“只在 r 之外/不影响上传”。它们不直接出现在 facts/r，但可能经 `n` 影响提交内容；反之也不能仅凭“在 given 中”就断言原始值一定被原样上传。`d25` 属于 x → **G**，不是只进 r。

### 2.2 常规 dNN（34 个）

记号：**F** = facts（进入 `r` JSON）；**G** = given（只进入本地 worker，可能影响 worker 输出 `n`，`n` 会随最终 POST 发送）；**G*** = 手工补入 given；**A** = d39 证明数组（`k`）；**—** = 不采集。`h()` 是统一的字符串清洗器：把连续空白压成一个空格、trim，只有完整匹配 `/^[\w .()+,:/#-]{1,64}$/` 才返回该串，否则 `undefined`（W@1361）。

| 键 | 采集/来源（W 偏移在 1583–3370 内） | 含义与处理 | 去向 |
| --- | --- | --- | --- |
| d1 | `process.getSystemVersion()` 取开头 `/^[\d.]+/` | 系统版本号前缀（Windows 为 `10.0.x` 形式）；仅数字/点，无额外长度上限 | F |
| d2 | `[X9t(), Z9t()].filter(Boolean).join("+")` | `X9t`=BuildLabEx（读 `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion`；macOS 为 ProductBuildVersion；失败 `"unknown"`）；`Z9t`=UBR（同键，整数）。如 `"26100.1.amd64fre... + 4061"`；无清洗/截断 | F |
| d3 | `process.arch` | CPU 架构（`x64`/`arm64` 等） | F |
| d4 | `app.runningUnderARM64Translation ?? false` | 是否在 ARM64 转译环境 | F |
| d5 | 仅当 d4 为假（非 ARM64 转译）：取第一颗 CPU `model.split(" @")[0]`，再 `h()` | 非转译环境下的 CPU 型号（清洗，≤64 字符）；ARM64 转译下省略 | F |
| d6 | `os.cpus().length`，>32 返回 undefined | 逻辑 CPU 数；**超过 32 时省略** | F |
| d7 | `Math.round(os.totalmem()/2**20)` | 物理内存 MB | F |
| d8 | 若 `GSt()` 为假，`app.getGPUInfo("basic")` 的 `gpuDevice` 数组前 4 个 | 每项 `vendorId.toString(16):deviceId.toString(16)`（无 `0x`、无补零），以数组返回；GPU 加速被关时取不到 → `undefined`；schema 校验 | F |
| d9 | 同 `d()` 结果中 `active` 优先、否则第一个的 `driverVersion`，过 `h()` | GPU 驱动版本（≤64 允许字符）；无 GPU/无 driverVersion 则 `undefined` | F |
| d10 | `t.KSt` = `XF()`（M@3222358） | 布尔“GPU 硬件加速关闭/软件渲染”：`pwi()`（用户/自动关闭）或 `gpu_compositing` 为 `software`/`disabled` 或 GPU vendor 为 `microsoft_basic` | **G** |
| d11 | `screen.getAllDisplays().slice(0,8).map(...).sort()` | 最多 8 个显示器的 `宽x高:刷新率四舍五入:min(round(scaleFactor*100),200):i/e`（内部/外部）；比例上限 200；排序；无清洗 | F |
| d12 | `screen.getPrimaryDisplay().colorDepth` | 主显示器色深 | F |
| d13 | `Math.floor(os.uptime()/60)` | 系统运行时间（分钟） | F |
| d18 | `h(app.getSystemLocale())` | 系统 locale（清洗，≤64 字符） | F |
| d19 | `app.getLocaleCountryCode()` | 国家/地区码（如 `US`）；无清洗 | F |
| d20 | `app.getPreferredSystemLanguages().filter(h).slice(0,4)` | 首选语言数组，仅保留过清洗的，最多 4 个 | F |
| d21 | `h(Intl.DateTimeFormat().resolvedOptions().timeZone)` | 时区 ID（清洗，≤64 字符） | F |
| d22 | `powerMonitor.isOnBatteryPower()` | 当前是否电池供电 | F |
| d23 | `[60,600,3600].find(n => idleSec < n) ?? 86400` | 系统空闲秒数分桶：取**严格大于**当前空闲秒数的第一个阈值，否则 86400。输出只会是 60/600/3600/86400；`idleSec` 来自 `powerMonitor.getSystemIdleTime()` 经 `C7t.read` 平滑（`f_`，M@1784810） | F |
| d24 | `p_()`（M@1784941） | 屏幕是否锁定/未解锁：`powerMonitor.getSystemIdleState(1)==="locked"`，或 lock-screen 事件 latch 尚未被 unlock 清除；返回布尔 | F |
| d25 | `[Q8t().allowDevTools, anyWebContents.isDevToolsOpened(), inspector.url()].map(x=>+!!x).join("")` | 3 位 `0/1` 字符串：开发者设置是否允许 DevTools、主进程可见的任一 webContents 是否打开 DevTools、Node inspector 是否已连接 | **G** |
| d28 | `m()`（W@1201 附近） | `UDn() !== undefined`（`globalThis.localPairingDisabledReason` 已设置）**或**（`dirname(userData)` 不是 `appData` 且 userData 不在 `[_En(), ...vEn()]` 白名单中）。即 userData 被重定向到非标准/未列入白名单的位置，或本地配对被禁；值为布尔 | **G** |
| d29 | `XDn()`（M@164606） | 安装渠道：Windows 包检测为 MSIX/Store 时 `"msix"`，否则 `"squirrel"` | F |
| d31 | `p()`（W@1034 附近） | 按 `mrn()` 返回：`backend` 未定义或为 `kwallet_no_wallet` 时，safeStorage 可用 → `"os"`，否则 `"none"`；其他 backend 会 `replace(/\d$/,"")`。**本构建 `mrn()`（M@1898194）只返回 `{available}`，没有 `backend`，所以实际只会是 `"os"`/`"none"`** | **G** |
| d40 | `zSn()?.isWindowsTokenElevated()` | Windows 进程令牌是否已提升（native，布尔或 undefined） | F |
| d45 | `g("SystemProductName")` | BIOS `SystemProductName` 经 `h()` 清洗（≤64 允许字符；无值/不合法 → undefined） | F |
| d46 | `g("SystemManufacturer")` | BIOS `SystemManufacturer`，同上 | F |
| d59 | `statfs(os.homedir())` → `Math.round(blocks*bsize/1e9)` | 家目录所在文件系统的**总容量**（GB，四舍五入；不是剩余空间）；statfs 失败会进 `errors` | F |
| d68 | `zSn()?.cuIsRemoteSession()` | 是否远程会话（native，布尔或 undefined） | F |
| d130 | `t.xin` = `acn()`（M@1858559） | TLS 证书链标志 `$sn`：初始 `undefined`；在 `session.setCertificateVerifyProc` 的校验回调 `ncn()`（M@1858365 附近）中，仅当 errorCode 为 0 且 host 属于 `anthropic.com` / `claude.ai` / `claude.com` 时 `$sn ||= !isIssuedByKnownRoot`。因此 `false`=曾见公共根，`true`=曾见非公共/未知根（可能的企业代理、MITM、AV），`undefined`=尚未观察到 | **G** |
| d222 | `process.argv.includes("--startup")` | 启动参数是否含 `--startup` | **G** |
| d224 | `app.getVersion()` | 应用版本（如 19.39161.4） | **G** |
| d225 | `Math.floor((Date.now()-Date.parse(xOn().commitTimestamp))/36e5)` | 距构建 commit 时间戳的小时数；commitTimestamp 来自 build-stamp；若解析失败 `NaN`（JSON 中会变 null） | **G** |
| d226 | `Vcn("__claudeMainBundleStartMs")` = `globalThis.__claudeMainBundleStartMs` | 主 bundle 启动时的 `process.uptime()*1000` 取整（毫秒时间；启动时写入）；未设置则 undefined | **G** |

> d2 的注册表路径是 `SOFTWARE\Microsoft\Windows NT\CurrentVersion`（`BuildLabEx`、`UBR`），不是 BIOS 路径；d45/d46 才是 `HKLM\HARDWARE\DESCRIPTION\System\BIOS` 的 `SystemProductName`/`SystemManufacturer`。

### 2.3 特殊采集项 d39 / d129 / d176 / d177 / d223

#### d39 — 硬件密钥证明（W@5906–6165，`Q(H)`）

- 只在 `u` 包含 `1` 且 `v` 包含 `"d39"` 时尝试（`B = u.includes(1) && v.includes("d39")`）；还需要 `c()`。**不要求** `m.g` 存在。
- 调用 native（`zSn()`，`@ant/claude-native`）：
  - `hardwareKeyGetOrCreate("umber-finch")` → `publicKeySpki`
  - `hardwareKeySign("umber-finch", H)` → 签名
- 结果对象字段：
  - `{n:"d39", s:2, p:<SPKI base64>, g:<签名 base64>}`（成功；`s` 恒为 2）
  - 失败时 `{n:"d39", s:2, e:<code>}`，`e` 映射：`0`=其他错误，`1`=调用超时/默认（`bwn` 10 秒 fallback），`2`=`hardwareKeyUnavailable:` 或 `SecKeyCreateRandomKey...-4`，`3`=没有 native binding，`4`=错误信息含 `-25308`。
- 该对象装入数组 `U`，最终作为 `sync.k` 发送；不进入 worker given/facts。
- `H` 是对账号、模式、challenge、事实摘要等做的域分离 SHA-256 摘要，并作为待签消息传给 `hardwareKeySign`；拼接细节属于反欺诈实现，本文不展开。
- 该路径额外耗时：native 调用每 10 秒超时上限（`P=1e4`）。

#### d129 — 随机密钥及状态（W@3891–4185，`T()`/`E()`）

- 只在 `m.g` 存在且 `v` 包含 `"d129"` 时调用 `E()`；返回三元组 `[D, O, k]`：
  - `D` 写入 `given.d129`（状态码）
  - `O` 写入 `given.k`（明文 16 字节随机数的 32 位 hex 字符串）
  - `k` 是保存闭包（见 §4.2）
- `E()` 只检查 `t.mrn().available`（safeStorage 可用且后端非 `basic_text`）：
  - 已有 `w.store.a` 且 `T(a)` 成功（base64 解码 + `safeStorage.decryptString`）→ `[2, 旧hex]`，不保存
  - 否则生成 `randomBytes(16).toString("hex")`，`safeStorage.encryptString(hex).toString("base64")` 存入 `w.store.a`（仅当最终 OK 时写入）→ `[旧 a 存在 ? 3 : 1, 新hex, save]`
  - safeStorage 不可用/异常 → `[0]`；`given.d129=0`，`k=undefined`
- **`d129` 的值是状态码，不是密钥本身**；密钥经 `given.k` 传给 worker。持久化格式见 §4.2。
- 该密钥是包装层生成、用于 worker 的本地随机秘密；是否用于加密上传载荷/会话，由 worker 决定（见 §5）。

#### d176 / d177 — 5 秒输入事件计数（W@4629–5070，`A()`）

- 仅当 `m.g` 为真且 `v` 含 `d176` 或 `d177`、`t.lxn?.webContents` 存在且未销毁时启动；否则返回 `{}`。
- 对主视图 webContents 监听 Electron `input-event` 共 5000 ms（`O=5e3`），之后移除监听。
- 事件映射：`rawKeyDown→0`、`keyDown→0`、`mouseDown→1`、`mouseMove→2`、`mouseWheel→3`。
- **d176**：`r=[0,0,0,0]`，每次事件按映射索引 `++r[a]` → 返回 `r.join()`，即 `"rawKeyDown+keyDown,mouseDown,mouseMove,mouseWheel"` 四段计数。
- **d177**：`i=[0,0,0]`，**只有**映射索引为 1（`mouseDown`）的事件才执行 `i[t.zSn()?.umberFinchNow() ?? 0]++` → 返回 `i.join()`，三个槽位的鼠标按下计数。`umberFinchNow` 是 native Rust（`umber_finch_now`）提供的索引；JS 层不校验范围，若返回值 >2 会扩出稀疏数组。其具体语义（哪个槽位）不在包装层内，未解。
- 两键都进 `y`，随后被手工并入 worker `given`；不进入 facts，也不进 `errors`（它们不在 S 的注册表）。
- 任何一次请求含 d176/d177 都会额外增加约 5 秒等待（在 S 采集之前）。

#### d223 — 白名单中的空位

- `x` 含 `"d223"`，但 `y`/`b` 中没有采集器，S 之外也没有其他处理。
- `S` 先取已注册的 `y`/`b()` 键，再与 requested 求交集；`d223` 不在注册表中，所以请求它也不会产生 `keys`、不会 `i.set`、也不会进 `errors`（未注册键被静默忽略，与 §2.1 一致）。
- 若 `m.g` 不存在，S 的入参先 `v.filter(e => m.g || e !== "d223")`，同样不会处理它。
- 结论：**当前包装层无法提供 d223，也不报错**；服务端为何仍将其列入 given 白名单未知。

### 2.4 非 dNN 的 `given` 与 worker 参数

`$(m, o)`（W@6743）把以下对象传给 `Z1.request("umberFinch", ...)`：

```js
{
  file: await fs.readFile(join(van(), "umber-finch.bin")),   // 每次 worker 调用都重新读
  grant: m.g,
  next: m.k,
  challenge: m.c,
  app: {
    system: 4,                   // 常量 L，同时用于 H
    pid: process.pid,
    given: {
      ...w, ...y,                // w=x 中采到的字段；y={d176?,d177?}
      d129: D, k: O,             // 仅当 m.g && v 含 d129；否则 d129/k 为 undefined
      a: app.getPath("userData"),
      b: m.g && await session.defaultSession.resolveProxy(jOn()), // 仅 grant 时求值；否则 undefined
      c: Ide() !== undefined,    // 是否设置过 ignoredUserDataDirEnv（全局字符串）
      g: GSt(),                  // GPU 硬件加速是否关闭（与 d10 同 underlying 状态）
      notice: D_ANTIFRAUD_STRING // 反欺诈声明常量；D 在 W@4198
    }
  }
}
```

非 dNN 字段：
- `a`：当前 `userData` 路径（本地路径发给 worker）。
- `b`：grant 存在时对 `jOn()`（部署主 URL）调用 `session.defaultSession.resolveProxy` 的结果；可能包含代理规则/PAC 结果。非 grant 时 `undefined`，不会求值。
- `c`：`Ide()`（`globalThis.ignoredUserDataDirEnv`）是否已设置，布尔；反映启动时忽略自定义 userData 环境变量的情况。
- `g`：`GSt()`，GPU 硬件加速是否关闭（与 d10 相关但不同：d10 还包含 compositing/vendor 因素）。
- `notice`：W 的 `D` 反欺诈声明原文（W@4198–4616）。其开头为 “Anti-fraud code that belongs to Anthropic. It helps tell fake and stolen Claude accounts from real ones. A write-up of these checks works as a fraud evasion guide...”。包装层只把它作为 worker given 的一个字符串字段传递，本文不把其内容用作指导。
- `system:4`：常量 `L=4`，同时出现在包装层与 d39/交互摘要中；语义未在 JS 层解释。
- `pid`：`process.pid`。
- 注意：`given` 是**发给本地加密 worker** 的，不等于直接上线；但 worker 的返回值 `n` 会被原样放进最终 POST，所以不能仅凭“在 given 里”就断定这些值不会影响上传内容。

### 2.5 采样、截断、校验与省略一览

- **上限/截断**：d8 最多 4 个 GPU；d11 最多 8 个显示器，scaleFactor 上限 200%；d20 最多 4 个语言；d6 超过 32 核直接省略；d176 统计窗口 5 秒。
- **字符清洗 `h()`**：d5、d9、d18、d20、d21、d45、d46 使用；把空白压成单空格、trim，只有 1–64 个 `\w .()+,:/#-` 字符才保留，否则省略。d1 只取数字点前缀；d3/d19/d29/d31 等为枚举/固定值，无清洗。
- **校验**：d8 的 GPU 信息经 `u.parse`（与 d10 无关的 schema 解析）；d2 的 X9t/Z9t 是注册表读取结果（失败给 undefined/`"unknown"`）；d176/d177 无范围校验；d39 的 SPKI/签名由 native 生成。
- **省略值**：多数可空字段返回 `undefined` 时键仍被 `i.set`，因此不进入 `errors`，但 JSON 序列化会丢键（本地 worker given 也会呈 undefined）。典型：d5（非 ARM 转译）、d6（>32 核）、d8/d9（无 GPU/加速关闭）、d18/d20/d21/d45/d46（清洗失败）、d130（TLS 尚未观察）、d225（时间戳非法变 NaN→null）、d226（未设全局）。
- **errors 语义**：仅包含“请求了、在注册表中、但采集器抛错或 8 秒内未完成”的键；未知键不报错、不采集。`d223` 是唯一“已声明却无采集器”的已知键。
- **8 秒总超时**：`S` 用 `bwn(Promise.all(...), 8000, void 0)` 等所有采集；超时返回后 `i` 可能尚未写入 → 这些键进入 errors，但底层任务仍可能继续运行（未取消）。

---

## 3. 多轮 HTTP 协议（仅审计结构；不提供伪造/绕过方法）

### 3.1 共同属性

- 基址：`t.jOn()` = `Qn()`（M@137473）= 当前部署模式对象的 `getMainWindowUrl()`。对 1p 是 Claude 网页源（本机 fcache 中为 `https://claude.ai`）；对 3p 是自定义源，但 3p 被 `c()` 挡住。
- 设备检查端点：`POST {base}/api/organizations/{encodeURIComponent(orgUuid)}/device_check_token`（W@7930–8222）。
- 请求头（四次 POST 相同）：
  - `content-type: application/json`
  - `X-Expected-Account: <accountUuid>`，来自 `yH(e)`（`uYs`，M@6295489）：`{"X-Expected-Account": e}`（e 真值时才加）
  - 可选 `anthropic-device-id: <sanitized cookie>`：仅当 `t.$nn()`（`ahn`，从 `Qn()` URL 的 cookie 中读 `anthropic-device-id`）有值；值经 `fWe` 清洗：去除非 `\x20-\x7E`、trim，空串变 `"invalid"`（M@789320 / M@1908889）。
  - 未显式设置 `Authorization`、`credentials` 或 Cookie 头（GET `/api/account` 另外设置了 `credentials:"include"`）。
- 共同 fetch 选项：`method:"POST"`、`redirect:"error"`、`signal: AbortSignal.timeout(15000)`（`N=15e3`）。
- 请求体：`JSON.stringify({sync:{p:4, f:3009, ...stageFields}})`。
  - `p`：固定 `4`。
  - `f`：固定 `3009`；**grant 模式的第一次 POST 因 `{m:5, f:void 0}` 的展开覆盖，`f` 被删掉**（JSON 忽略 undefined），其余 POST 保留。
  - `a`：阶段码 1/2/3；`m`：模式码（仅 a:1 的 grant 和 a:2 携带）；`c`：challenge；`r`/`e`/`k`/`w`/`t` 见下。
  - `p` 与 `f` 的服务器语义在包装层中不被读取/解释，只能确定是常量；`a` 与 `m` 的含义可从代码确定（见下）。两者若需定名，建议报告为“协议/流程常量”，不要臆测。

### 3.2 先导 GET（不进入 `sync` 协议，但属于同一发送流程）

在通过入口门与节流检查后、第一次 POST 之前：

1. `GET {base}/api/account`
   - 头：`X-Expected-Account: e`（可选 `anthropic-client-feature`，本调用不传）
   - 选项：`cache:"no-store"`, `redirect:"error"`, `credentials:"include"`, 15s 超时
   - 用于 `te()` 的 memberships；响应必须匹配 `e`。
2. 对每个 membership 组织 UUID：`GET {base}/api/organizations/{uuid}`
   - 无自定义头；`cache:"no-store"`，10s 超时（`lxn=1e4`）。
   - 返回 `capabilities`、`data_retention`、`settings`、`is_workbench_cmek_blocked`、`is_internal_org` 等，用于算 `hipaa`/`customerKey`。

只有在这些 GET 成功且 `te` 为真、`c()` 仍为真时才进入 POST。`launch` 被 24h 节流时直接 return，不会发这些 GET。

### 3.3 第一次 POST：`a:1`（W@8223）

- 触发：首次通过全部前置门；无节流阻止。
- Body：
  - 非 grant：`{"sync":{"p":4,"f":3009,"a":1}}`
  - grant：`{"sync":{"p":4,"a":1,"m":5}}`（`f` 被 undefined 覆盖；`m`=5）
- 响应：
  - 要求 HTTP **200**；否则静默 return。
  - 解析为 `K`（见 §3.4）；解析失败抛错 → 日志 not sent。
  - 用 `c/v/u/m/g/k` 驱动后续。
  - `s` 存在时，若响应 `m !== 5` → return（只校验 grant 路径）。

### 3.4 第一次响应 `K` 的字段（W@5221–5552）

`K = fkn({ c, v, u, m, g, k })` 外加 transform：

| 字段 | 类型/约束 | 用途 |
| --- | --- | --- |
| `c` | string，`/^[\w-]{1,128}$/`，必需 | challenge；作为 `challenge` 交给 worker，出现在 a:3/a:2 的 `sync.c`，并参与摘要 H |
| `v` | 数组，元素 string，最多 512 项 | dNN 请求列表；驱动 `S`/`A`/`E`/`d39` |
| `u` | 数组，元素 number，默认 `[]` | 控制标志。本版本：含 `1` 才尝试 d39；含 `5` 且同时满足 d39/交互条件才走 `ee` 交互流程；其他数字忽略 |
| `m` | number，可选 | 模式码（2/4/5）。仅 grant 路径检查 `m === 5`；最终 a:2 使用的是客户端自己算的 `R[n]`，不是此字段 |
| `g` | string，可选；长度 131–4096；解析失败 catch 为 undefined | grant。`m.g` 真值时才调 worker、采 d176/177/d129、做交互等；缺省时 `$` 返回 `{q:1}` |
| `k` | string，可选；catch `""` | “next” token，传给 worker 的 `next` |

**`g`/`k` 的附加形状校验**（transform）：
- 若 `k === undefined`：`Buffer.from(g ?? "", "base64url")[33] === 4` 才保留 `g`，否则 `g=undefined`。
- 若 `k !== undefined`：`k` 必须完整匹配 `/^[\w-]{1623}$/`（恰好 1623 个词字符/连字符）才保留 `g`；否则 `g=undefined`。
- 若 `k` 是字符串但格式不符，`k` 仍保留在对象中；若 `k` 类型解析失败，`.catch("")` 会把它变成空串（仍算 defined），从而同样走 `G.test` 失败分支。无论哪种情况，`g` 被清空后 `$` 会直接返回 `{q:1}`，不会把该 grant 送进 worker。
- 另有一个 `W=33` 常量用于 byte 33 检查；`g` 最小 131/最大 4096 对应 base64url 解码约 98–3072 字节（`vm-tmp/container-facts.json` 的独立测量与此一致）；`k` 的 1623 字符约 1217 字节（同上，仅背景）。

> `g` 是服务端下发的 grant，客户端不生成；`k` 是服务端下发的下一段 token。包装层只做上述长度/格式过滤，并把 `grant`/`next` 传给 worker。**本文不讨论如何产生或伪造它们。**
>
> **关于 next 的“切换”**：包装层没有跨请求保存/轮换 `next` 的状态机（没有第二次 `a:1` 或持久 next）；每次 `send` 只读本次响应的 `g`/`k`，`k` 原样作为 `next` 交给 worker，`g`/`k` 都不落盘、也不直接出现在任何请求 body 中。worker 内部是否用 `next` 做密钥轮换或链式校验，属于 VM 分析，不能从包装层推出。

### 3.5 第一次响应后的本地工作（不是 HTTP）

1. `y = await A(m.g ? v : [])`：若 grant 且请求 d176/d177，监听 5 秒输入（§2.3）。
2. `S(v.filter(e => m.g || e !== "d223"))`：采集 dNN（最多 8 秒）。
3. 若 `m.g && v.includes("d129")`：`E()` 取得 d129 状态/密钥/保存闭包。
4. `P = await $(m, {...})`：调用本地 heavy-work worker `"umberFinch"`（`Z1`；`rpcTimeoutMs:30000`，`quietStdio:true`；M@4856345）。
   - `$` 每次读取 `umber-finch.bin`，传 `file/grant/next/challenge/app{system:4,pid,given}`；成功返回 `{n: <worker 输出字符串>}`。
   - `$` 捕获错误，返回 `{q: <错误码>}`（见 §3.9）。
5. 生成 `r`/`h`/`H` 等（§3.7），再进入 d39/交互/最终 POST。

### 3.6 交互分支：`a:3`（最多两次，W@6168–6738、W@8923–9110）

触发条件：`B && m.g && u.includes(5) && c()`，其中 `B = u.includes(1) && v.includes("d39")`。即**必须同时**请求 d39、`u` 含 1 和 5、有 grant、且门仍为真。若任一不成立，不会调用 `ee`，`W` 保持 undefined。

`ee(H, callback)` 的流程（`H` 见 §3.7）：

1. `r()` = `t.RSn().umberFinchStep("umber-finch", Buffer.concat([]), H)`（native），返回字节 → base64 成 `e`。
2. 调 `i(258, e)` → `callback([e])`：
   - `callback` 调 `G([e])` → 用 `x` 参数再调一次 worker，得到 `t`；
   - 若 `t` 为真、`W` 仍空且 `c()`：`POST a:3`，body `{p:4,f:3009,a:3,c:<challenge>,w:t}`；
   - 响应要求 **200** 且 JSON 为 `{w: string ≤512}`；`base64` 解码后的 `w` 必须**恰好 258 字节**，作为本次 native step 的输入。
3. 再调 native `umberFinchStep` 得输出 `t2`；取前 8 字节 `n`，其余 base64 为 `a`。
4. 调 `i(32, e, a)` → `callback([e,a])`：
   - 再次 `G([e,a])` → worker 输出 → `POST a:3`（同形，`w` 为本次 worker 输出）；
   - 响应 `w` 解码必须**恰好 32 字节**。
5. 第三次 native `umberFinchStep(n, o)` 是本地调用，不再 POST；返回 `[e, a, base64(第三步输出)]`。
6. 整个 `ee` 包在 40 秒超时（`bwn(..., 40000, [1])`）内；任何失败被转成 `[错误码]`（如 `[6]` 表示长度校验失败，超时 `[1]`，其他 `[0]`/`[2]`）。
7. 回到外层：`W = await G(await ee(...))`，即把 `[e,a,third]` 或 `[错误码]` 作为 `x`（按 2000 字符分块）再调 worker，取 `.n` 作为最终 `w`。所以交互路径总计可能调用 worker 4 次（主 `$` + 3 次 `G`），HTTP 中多出最多 2 次 `a:3`。

`a:3` 的 body 只含 `p,f,a,c,w`；响应只用到 `w`（以及 HTTP 200）。`w` 是 base64 字符串（worker 输出），不是明文字节。

### 3.7 最终 POST：`a:2`（W@9135–9214）

只有 `c()` 为真才发送：

```js
{ sync: {
    p: 4, f: 3009, a: 2,
    m: R[n],                    // 客户端算的 2/4/5，不是响应 m
    c: h,                       // 第一次响应的 challenge
    r: V,                       // facts 的 JSON 字符串（见下）
    ...P,                       // {n: worker输出} 或 {q: 错误码}
    e: T,                       // errors 数组（采集失败/超时的 dNN）
    k: U,                       // d39 证明对象数组；未请求为 []
    w: W,                       // 交互最终 worker 输出；未走交互为 undefined（JSON 丢键）
    t: [I-b, Date.now()-I]      // 两个耗时（ms）
} }
```

**`r`（字符串 `V`）的内容**：

```js
V = JSON.stringify({ ...facts, t: s, h: z, b: undefined });
```

- `...facts`：非 x 的已采集 dNN（25 个）。不直接包含 given 字段、d176/d177、d129/k、d39；这些值只交给 worker，随 worker 输出 `n` 间接进入最终 POST（见 §2.1 重要说明）。
- `t: s`：grant 回调带入的 membership hash 列表（`sha256("s3:"+id)`，最多 16 个、仅当前 org）；非 grant 时 `s` 为 undefined，JSON 中省略。注意这里的 `t` 是 `r` 对象里的字段，**不是** `sync.t` 耗时数组。
- `h: z`：`z = P.n && sha256(P.n).hex`；worker 返回 `n` 时是其 SHA-256 十六进制（`P.n` 为假的错误路径可能是 undefined/false，JSON 会丢键或写 false——通常为 undefined）。`r.h` 不是 challenge；challenge 是 `sync.c`。
- `b`：显式写 `void 0`，不发送（可能是遗留字段）。
- `V` 不包含：`given` 中的 d10/d25/d28/d31/d130/d222/d224/d225/d226、d176/d177、d129/k；也不含 `a`/`b`/`c`/`g` 等 app.given 非 dNN。
- **`h` / `r.h` 与 `H` 区分**：`h`/`z` 是 worker 输出 `n` 的 SHA-256（放进 r）；`H` 是另一个域分离摘要（账号、模式、challenge、V 的摘要等），用作 d39 待签消息/交互初始 challenge。`H` 的拼接格式按审计边界省略。`H` 也不直接等于 `sync.c`；`sync.c` 始终是第一次响应的 challenge。

**`t`（耗时）**：
- `b = Date.now()` 在 `A`（5 秒输入采样）结束后、`S` 开始前。
- `I = Date.now()` 在 `P = await $(...)`（主 worker 返回）之后。
- 所以 `t[0] = I-b`：数据采集（最多 8s）+ d129 `E()` + 主 worker 的耗时；**不含**前面的 5s 输入采样和 GET。
- `t[1] = Date.now()-I`：主 worker 返回后，到最终 POST 体构造完成（含 d39/交互 `ee` 及其 a:3、再次 worker 等）的耗时。
- 两者均为毫秒整数。

**最终响应**：只检查 `Response.ok`（2xx）以及 `P.n` 真值，用于决定是否执行 d129 保存闭包；**响应体不解析**。非 2xx 不重试、不记录 info。fetch 抛错才由 `re` 记录 info。

### 3.8 四轮 POST 一览（按时间顺序）

| 轮次 | `a` | 何时出现 | Body 关键字段 | 响应用途 |
| --- | --- | --- | --- | --- |
| 第 1 次 | 1 | 总是（通过前置门） | `p:4,f:3009`；grant 时 `m:5` 且无 `f` | 200 → 解析 `c/v/u/m/g/k`；非 200 静默停 |
| 第 2 次 | 3 | 仅 `B && m.g && u∋5 && c()` | `p:4,f:3009,a:3,c:<challenge>,w:<worker step1 输出>` | 200 且 `{w}` → base64 解码必须 258 字节 |
| 第 3 次 | 3 | 同上，第 2 次成功后 | `p:4,f:3009,a:3,c:<challenge>,w:<worker step2 输出>` | 200 且 `{w}` → base64 解码必须 32 字节 |
| 第 4 次 | 2 | 总在最后（若仍 `c()`）；非交互时是第 2 个 POST | `p:4,f:3009,a:2,m:R[n],c:challenge,r:V,e:errors,k:[d39],w:W,t:[ms,ms],...P` | 只检查 `.ok`；成功且 `P.n` 才保存 d129 新密钥；body 忽略 |

> 源码中 `a:2` 的调用写在 `ee` 之后（W@9135），因此拓扑顺序是 `a:1 → (a:3 → a:3) → a:2`；把 `a:2` 称为“第 2 次”只在非交互分支成立。上表按实际时间顺序编号。交互分支成功时 `ee` 有两轮 `a:3`；若第一步失败只有 0/1 次 `a:3`。

### 3.9 错误码与超时

| 位置 | 值 | 含义 |
| --- | --- | --- |
| `$` worker 失败 `q` | `1` | 无 grant（`if(!e) return {q:1}`），**或** handler_error 且 `T1(e)==="locked"` |
| | `2` | handler_error 且 code 不是 locked/memory |
| | `4` | handler_error 且 code === `"memory"` |
| | `5` | `w1(e) === "worker_timeout"` |
| | `0` | 其他错误（非 HeavyWorkError/未知 category） |
| `d39` 证明 `s:2,e` | `0`/`1`/`2`/`3`/`4` | 其他 / 超时默认 / hardwareKeyUnavailable 或 -4 / 无 native / -25308 |
| `ee` 失败（转数组） | `6` | `w` 缺失、解码后长度不等于 258/32，或响应非 200 |
| | `1` | `ee` 整体 40s 超时（`bwn` fallback `[1]`） |
| | `2` | `Number(e.message)` 不能转成非零数字，且 `Z(e)===V`（hardwareKey 类错误） |
| | `0` | 其他（Error 的 message 不能转数字且 Z 非 2） |

**超时/上限汇总**：

| 阶段 | 超时/上限 | 证据 |
| --- | --- | --- |
| GET `/api/account` | 15,000 ms | M@6295852 附近 `mYs=15e3` |
| GET `/api/organizations/{uuid}` | 10,000 ms | `lxn=1e4`，M@1970064 附近、M@1970814 调用 |
| 第一次 POST / 所有 POST | 15,000 ms | W@5102 `N=15e3`；W@8191 |
| 输入事件窗口 | 5,000 ms | W@4629 `O=5e3` |
| 常规 dNN 采集 | 8,000 ms（不取消底层） | W@788 `l=8e3`；W@3480 附近 |
| d39 native 调用 | 10,000 ms | W@5109 `P=1e4`；W@5906 |
| worker `umberFinch` RPC | 30,000 ms（heavy-work client 配置） | M@4856345 `rpcTimeoutMs:3e4` |
| `ee` 交互整体 | 40,000 ms | W@6757 `4e4` |
| 事件监听移除 | 5 秒 setTimeout 后 `off("input-event")` | W@4699 |

### 3.10 同步字段速查

| 字段 | 方向 | 含义（由 wrapper 代码确定） |
| --- | --- | --- |
| `sync.p` | 请求 | 常量 4；未解释 |
| `sync.f` | 请求 | 常量 3009；grant 的 a:1 中因 undefined 覆盖而缺省；未解释 |
| `sync.a` | 请求 | 阶段：1=初始同步，2=最终提交，3=交互步骤 |
| `sync.m` | 请求（a:1 grant / a:2） | 请求模式码：2=sign_in，4=launch，5=grant；a:2 使用客户端 `R[n]`；a:1 仅 grant 加 5 |
| 响应 `m` | 响应 | 服务端声明的模式码；仅 grant 路径校验 `===5` |
| `sync.c` | 请求 a:3/a:2 | 第一次响应 challenge |
| `sync.r` | 请求 a:2 | facts JSON 字符串（含 `t` 哈希列表与 `h`） |
| `sync.e` | 请求 a:2 | errors 数组（采集失败/超时的 dNN） |
| `sync.k` | 请求 a:2 | d39 证明对象数组（不是 next token） |
| `sync.w` | 请求 a:3 / a:2 | 交互步骤的 worker 输出 / 交互最终 worker 输出 |
| `sync.t` | 请求 a:2 | 两个耗时（ms） |
| `sync.n` / `sync.q` | 请求 a:2（由 `...P` 展开） | worker 成功输出 / worker 错误码；不会同时存在 |
| 响应 `g` | 响应 | grant（base64url 字符串） |
| 响应 `k` | 响应 | next token（1623 字符） |
| 响应 `v` | 响应 | 请求的 dNN 列表 |
| 响应 `u` | 响应 | 数值控制标志（1=d39，5=交互） |
| 响应 `w` | 响应 a:3 | 交互 step 数据（base64；解码长度 258 或 32） |

---

## 4. 本地持久化、日志与异常

### 4.1 `umber-finch` store（节流表，W@5644）

- 创建：`Y = t.TEt({name:"umber-finch", configFileMode:384})`（`TEt` = `Fii`，M@3020197，定制 electron-store；`384` 为八进制 `0600` 的文件模式参数）。
- 内容：`Y.store` 是一个对象，规范形状 `{ "<sha256(accountUuid) hex>": <发送开始时间戳 ms> }`。
- 写入时机（W@7864）：
  ```js
  s || (Y.store = { ...Object.fromEntries(u), [a]: l });
  ```
  其中 `u` 是读取时保留的“未过期且不在未来”的旧条目（`e <= l && l - e < 86400000`）；`a = sha256(e).hex`；`l = Date.now()`（在 te 之前捕获）。
  - `s` 是 grant 路径的 membership hash 数组；**只有非 grant（launch/sign_in）路径会写**。
  - 写入发生在网络请求之前；因此后续 POST 失败也会留下本次时间戳。
- 读取/节流（W@7772–7850）：
  - 仅当 `n === "launch"` 且 `u` 中存在 `a` 时 return；即**每账号 24 小时一次 launch**。
  - `sign_in` 不受该检查阻止（但会覆盖时间戳，从而让后续 launch 在 24h 内被跳过）。
  - `grant` 不读也不写该表。
- 目录/文件名：由 `TEt`/electron-store 决定（store 名 `umber-finch`，通常对应配置目录下 `umber-finch.json`）；本次 `capture-notes` 在 profile 中未发现 `umber-finch*` 文件，与“从未触发”一致。**文件仅保存哈希时间戳，不是 grant/挑战/密文。**
- 过期清理只在写入时进行；过期条目不立即删除。

### 4.2 `umber-finch-3` store：d129 密钥（W@3840–4185）

- 创建：`w = t.TEt({name:"umber-finch-3", configFileMode:384})`；只使用 `w.store.a`。
- 写入值 `a`：`r.safeStorage.encryptString(hexKey).toString("base64")`；`hexKey` 是 `crypto.randomBytes(16).toString("hex")`（32 个 hex 字符）。Electron safeStorage 在 Windows 走 DPAPI/OS 级加密（可用性判定为 `isEncryptionAvailable()` 且选中后端非 `basic_text`；见 `Cv`/`Vpn`，M@1898194 附近）。
- 读取/解密：`T(e)`（W@3891）= `t.hrn(Buffer.from(e,"base64"))`；`hrn`=`Tv`（M@1898086）先检查 `Cv()`，再 `safeStorage.decryptString(Buffer)`。失败返回 undefined。
- 状态机（W@3964）：
  - `mrn().available` 为假 → `[0]`，d129=0，无 k、无保存闭包。
  - 已有 `a` 且解密成功 → `[2, 旧hex]`；不写盘。
  - 否则生成新 hex，加密后得到 `a`；若旧 `a` 为真值（存在但解不开）→ 状态 3，否则 1；返回 `[status, 新hex, 保存闭包]`。
  - 保存闭包仅在最终 POST `.ok && P.n` 时执行：`w.store = {a}`（整对象替换）。
  - 因此：**失败/非 2xx/无 worker 输出时不保存新密钥**；若原本有旧密文，旧的继续保留。
- 只保存随机密钥的 safeStorage 密文，不保存 grant/next/challenge/`n`/明文结果。
- 注意 `d129` 发给 worker 的 `given.k` 是新/旧 hex **明文**；只有在磁盘上才是 safeStorage 密文。这是本地 IPC 传参，不是直接 POST 字段。

### 4.3 `umber-finch-2` store

- 顶层 `t.TEt({name:"umber-finch-2", configFileMode:384})`（W@739）实例化后返回值未赋给任何变量，后续代码未引用 `umber-finch-2`。可能是历史 store 初始化/兼容，包装层不读写它。若审计要求完整，应把“实例化了名为 umber-finch-2 的 store”记为事实；其实际用途未解。

### 4.4 内存态与不持久化的数据

- `grant`（`m.g`）、`next`（`m.k`）、`challenge`（`m.c`）、`v/u/m`、worker 返回的 `n`、交互 `W`、d39 `p/g`、d129 明文、d176/d177、所有 facts/given：只在内存与本地 IPC 中存在。
- 不写日志、不写 store、不写文件（除 d129 的 safeStorage 密文与节流表）。
- `umber-finch.bin` 只读，每次 worker 调用 `fs.readFile`；不修改。
- 本地 native key（d39）由 OS/`@ant/claude-native` 管理，可能持久化于系统密钥库；包装层只调用 `hardwareKeyGetOrCreate("umber-finch")`/`hardwareKeySign`，不落入应用配置。具体存储介质待 native 审计。

### 4.5 日志与异常（W@9216–9343）

唯一日志点：

```js
function re(e,n,r) {
  return ne(e,n,r).catch(e => {
    t.jwn.info(`[umber-finch] not sent (${t.qTn(e)})`)
  }).finally(() => t.Z1.release())
}
exports.sendUmberFinch = re;
```

- 级别：**info**；记录器 `jwn` = 主进程 logger `R`（M@366738，全局 main logger 之一）。
- 内容：`[umber-finch] not sent (<qTn(e)>)`。`qTn`=`L`（M@202702）沿 `cause` 链最多 5 层取第一个字符串 `code`，否则取错误 `name`（如 `TimeoutError`/`ZodError`/`Error`），最后 `"unknown"`。不包含字段值、grant、challenge、账号、URL、设备数据。
- 只有 `ne` 抛出的 reject 才会触发；以下情况**不记日志**：gate 不满足、24h 节流、`te` 否定、第一次 POST 非 200、grant 模式响应 `m` 不匹配、`m.g` 缺失导致 `q:1`、最终 POST 非 2xx、d39/`ee` 内部被吞掉的错误、S 采集错误（写入 `errors` 而非日志）。
- `.finally(() => t.Z1.release())` 无论成功/失败都释放 heavy-work worker 引用。
- 本机 capture 在 1p/3p/Roaming 日志中未发现 umber/device_check 命中；因未触发，符合预期。

---

## 5. 包装层确定的 vs 加密程序可能的

### 5.1 包装层（W + 主 bundle 辅助函数）已确定

- 触发入口、30s/45s 定时、三种模式、所有 gate 与 `te` 组织合规门、24h launch 节流。
- 所有 dNN 的采集表达式、清洗/截断、上限、错误处理与去向（facts/given/attestation）。
- 与服务器之间的 GET/POST 顺序、URL、头、body 结构、响应字段用途、所有超时与错误码。
- d39 native 密钥证明的调用方式与结果封装（`n/s/p/g/e`）。
- d129 密钥生成/加密存储/状态机与保存时机。
- 5 秒输入计数（计数而非内容；只监听主视图 webContents）。
- 本地 store 名、键结构、24h 行为、info 日志点与内容。
- 通过 native binding 读取注册表、GPU、显示器、电源、TLS 根状态、远程会话等 OS 数据；通过 cookie 读取 `anthropic-device-id`；通过 `X-Expected-Account` 发送账号 UUID。

### 5.2 包装层**不能**确定、属于加密 worker/`umber-finch.bin` 的

- `umber-finch.bin` 的容器/VM/加密算法及 `grant`/`next` 如何解密（由 VM 分析任务覆盖）。
- worker 收到 `given` 后实际使用了哪些字段、是否对它们再加工、是否把原始 `given` 嵌入 `n`、`n` 的明文/编码内容是什么。
- worker 是否访问 `given` 之外的系统状态（文件、进程、网络、浏览器等）。包装层只看得见 `$` 的入参/出参；**不能把“包装层没采”推断为“整个设备检查没采”**，也不能反过来把 `given` 的字段全部断言为“直接上传”。
- `umberFinchAsk`（worker 内）与 `umberFinchStep`（native）的完整协议/语义；`d177` 中 native `umberFinchNow()` 返回值的含义。
- 服务端如何计算/选择 `v`、`u`、`m`，grant/next 的密码学与有效期；`p`/`f` 的服务器语义。
- 为什么服务端可能请求未实现的 `d223`、为何实例化 `umber-finch-2`。
- 不同平台（macOS/Linux）的 `hardwareKey*` 细节；本文只分析 Windows 19.39161.4 的此份 W。

### 5.3 与 VM 报告的关系

本文的 `given` 键、`file/grant/next/challenge/app.system/app.pid` 入参、返回 `n`/错误码、以及 `ee` 对 native 步骤的调用次序，是 VM/worker 分析的上层契约；`vm-analysis.md` 应据以对齐 `uB`/`Yde`/`lB` 的实际输入输出。两份报告不应互相外推未验证的结论。

---

## 6. 隐私影响与审计提示（包装层范围内）

### 6.1 数据类别（除 dNN 外的标识）

| 类别 | 代表数据 | 备注 |
| --- | --- | --- |
| 账号/组织标识 | 账号 UUID 出现在 `X-Expected-Account`；当前组织 UUID 出现在 URL；`r.t` 为最多 16 个 membership id 的 `sha256("s3:"+id)` | 账号 UUID 是直接明文头部；组织 UUID 在路径中 |
| 设备/固件 | d1,d2,d3,d5,d6,d7,d8,d9,d10,d11,d12,d29,d45,d46 | 显示器拓扑、GPU 型号/驱动、CPU 型号/核数、内存、BIOS 字符串 |
| 软件/构建 | d4,d13,d222,d224,d225,d226,d28,d31 | 启动参数、版本、构建年龄、bundle 启动时刻、userData 重定向、safeStorage 可用性 |
| 本地化 | d18,d19,d20,d21 | 系统 locale、国家码、首选语言、时区 |
| 会话/电源/行为 | d22,d23,d24,d68,d176,d177 | 电池、空闲分桶、锁屏、远程会话、5 秒输入事件聚合计数（不采集键值/文本） |
| 安全/调试/完整性 | d25,d40,d59,d130,d39,d129 | DevTools/inspector、提权、家目录卷总容量、TLS 根异常、硬件密钥证明、随机密钥状态 |
| 网络/路径上下文（given） | userData 路径 `a`、代理解析 `b`、ignored env `c`、GPU 关闭 `g`、pid、system=4 | 只进 worker；可能影响 `n`，故不能断言不上传 |

**未在包装层发现**（仅限本层；不排除 worker）：进程/已安装应用列表、窗口标题、剪贴板、截屏/屏幕内容、键值/文本内容（只统计事件次数）、浏览器历史/页面内容、文件列表/文件名（只有 userData 路径与家目录卷总容量）、硬件序列号、MAC/IP、命令行完整字符串（只检查 `--startup` 是否存在）。若隐私报告要写“不收集”，必须限定“包装层内未发现”，并等待 VM 结论。

### 6.2 隐私/合规要点

- **d39** 是持久硬件密钥对设备的密码学证明（公钥+签名）；对用户而言是跨会话可关联的设备标识（除非系统密钥被重置）。它只在请求 d39 且 `u∋1` 时生成/签名。
- **d129** 是本地随机 16 字节密钥，但可能被 worker 用作载荷加密/绑定；其状态和值只发给 worker，是否出现在 `n` 中由 worker 决定。
- **d130** 会把“是否见过非公共根”告知服务端；企业 MITM/代理/杀软环境可能触发（潜在误报/可关联性）。`d130` 不是凭据，但可以是环境异常信号。
- **d25** 把“允许 DevTools、实际打开 DevTools、inspector 已连接”编码成 3 位串；调试/自动化环境可见。
- **d28** 检测 userData 被重定向/白名单外；影响便携/测试/多环境用户。`c`（ignored env）类似。
- **d176/d177** 是粗粒度行为计数（5 秒窗口、鼠标按下次数分槽），不含内容；`d177` 槽位由 native 返回，含义未定。
- **m.g 为真**才触发 d129/d176/d177 与交互；但这不改变首次 POST 本身已发送的事实；缺 grant 时仍会发送带 facts 与 `q:1` 的 a:2。
- **远程 gate 默认关**（本机 fcache 值）时，整个通道不启动；`telemetry.disableEssential` 也会挡住发送。该通道没有找到独立用户开关（文档已有结论），但配置层开关确实存在。
- **日志最小化**：错误日志仅 `[umber-finch] not sent (<错误名>)`，不含数据；但若进程 logger 配置为落盘，仍会留下该字符串。本机未发现 umber 日志。
- **本地存储最小化**：仅 d129 密文与 24h 哈希时间戳；grant/challenge/`n` 不落盘。`umber-finch` 表的键是账号 UUID 的 sha256，但同机可枚举最近 24h 内使用过的账号哈希（仅发送时间）。

### 6.3 不建议写入对外文档的内容

- 不要写任何“如何构造/伪造 grant”“如何满足 byte33/长度校验”“如何让 gate 通过”“如何伪造 dNN/签名”的步骤或可复制脚本。
- 不要把 `H` 的拼接格式、签名预映像、`umberFinchAsk` 内部协议、伪造设备状态的方法写进隐私说明。可写“使用域分离 SHA-256/硬件密钥签名，细节从略”。
- 不要把“包装层未采”写成“整个设备检查不采”；需与 VM 结论合并后再下最终结论。

---

## 7. 证据索引与辅助函数回溯（便于复核）

### 7.1 W 关键偏移（字符偏移，按 0 起算）

| 内容 | W@ |
| --- | --- |
| `TEt({name:"umber-finch-2",...})` | 739 |
| `h()` 清洗器 / `g()` BIOS 读取 | 1361 / 1400 附近 |
| `y` 采集表 | 1583–3370 |
| `x` given 列表 | 3388 |
| `S()` | 3462 |
| `C=3009`；`w` store | 3829 / 3840 |
| `T()` / `E()` d129 | 3891 / 3964 |
| `D` 反欺诈声明 | 4198 |
| `O=5e3`；输入映射；`A()` | 4629 / 4635 / 4699 |
| `j=16; M=864e5; N=15e3; P=1e4; F="d39"; R={...}; [B,V,H,U]` | 5085–5198 |
| `G` 正则；`K` schema | 5203 / 5221 |
| `q` schema；`J` membership schema；`Y` store | 5553 / 5583 / 5644 |
| `Z()` 错误映射；`Q()` d39 | 5744 / 5906 |
| `ee()` 交互 | 6168 |
| `$()` worker 调用 | 6743 |
| `te()` HIPAA 门 | 7121 |
| `ne()` 主体 | 7404 |
| `c()` 门 | 7576 |
| 节流写 `Y.store`；`$nn()`；fetch 定义 | 7864 / 7910 / 7930 |
| `p=await f({a:1...})` | 8223 |
| `K.parse`；`A()`；`E()`；`$()` 调用 | 8298 / 8372 / 8508 / 8550 |
| `V` / `H` / `U` / `G` / `ee` | 8746 / 8804 / 8842 / 8896 / 8923 / 8985 |
| `await f({a:2...})` | 9135 |
| `re()` / export | 9216 / 9343 |

### 7.2 主 bundle 辅助函数（本地标识符 → M 偏移）

| W 中的引用 | 主 bundle 定义 | 说明 |
| --- | --- | --- |
| `t.Hen` | `jb`，M@2024563 | 当前活动 org UUID（`kb`，来自 `lastActiveOrg`/覆盖） |
| `t.Uen` | `zb`，M@2028796 | 当前账号 UUID；`Pb` 登录态未定时返回 undefined，登出 null |
| `t.MOn` | `P`，getDeploymentMode，M@136942 附近（`hue`/`mue`） | 部署模式对象；`type` 有 1p/3p |
| `t.Con` | `Y`，M@1768332 | 远程 gate 读取；gate `4002574122` |
| `t.Pin` | `Qan`，M@1835117 | `!o4t() && Vh().length===0 && !L_() && !op()` |
| `t.bIt` | `pA`，M@2788568 | `fA` 合规 crash-report latch |
| `t.osn` | `J`，M@1736409 | 生效配置（`telemetry.disableEssential`） |
| `t.jOn` | `Qn`，M@137473 | `P().getMainWindowUrl()` |
| `t.yH` | `uYs`，M@6295489 | `X-Expected-Account` 头 |
| `t.Pbn` | `fWe`，M@789320 | 设备 cookie 值清洗 |
| `t.$nn` | `ahn`，约 M@1908889 | 从 `Qn()` 读 `anthropic-device-id` cookie |
| `t.Z1` | `TDo`，M@4856345 | heavy-work client，`name:"umber-finch"`, `rpcTimeoutMs:3e4`, `quietStdio:true` |
| `t.RSn` | `cs`，M@704436 | 返回 native binding；`umberFinchStep` 在 binding 上 |
| `t.van` | `pen`，M@1793767 | `join(app.getAppPath(),"resources")` |
| `t.T1` / `t.w1` | `xDo` M@4855116 / `jK` M@4854902 | HeavyWorkError 的 code / category |
| `t.qTn` | `L`，M@202702 | 沿 cause 取 code/name（最多 5 层） |
| `t.jwn` | `R`，M@366738 | 主进程 logger（info） |
| `t.HDn` | `Ide`，M@166019 | `globalThis.ignoredUserDataDirEnv` |
| `t.bwn` | `ha`，M@373173 | `Promise.race` 超时，超时 resolve fallback |
| `t.hrn` | `Tv`，M@1898086 | safeStorage.decryptString 包装 |
| `t.lxn` | `W`，定义于 M@762176（`W=void 0`）、M@764590（`new WebContentsView`） | 主视图 WebContentsView；`t.lxn?.webContents` 用于 input-event |
| `t.hH` | `hYs`，M@6295852 | GET `/api/account`（15s，X-Expected-Account，credentials include） |
| `t.Aen` | `pEn`，M@2035385 | org 合规信息：hipaa/customerKey；内部 `mxn` GET org（10s） |
| `t.TEt` | `Fii`，M@3020197 | 定制 electron-store 工厂；`configFileMode`/`name` |
| `t.zSn` | `os`（native binding） | `@ant/claude-native` 对象（`cs()` 的底层同一对象）；`readRegistryValues`、`hardwareKey*`、`cuIsRemoteSession`、`umberFinchNow` 等 |
| `t.KSt` | `XF`，M@3222358 | d10 GPU 加速关闭/软件渲染布尔 |
| `t.X9t` / `t.Z9t` | `IOn` M@2062052 附近 / `ROn` M@2062360 | BuildLabEx / UBR |
| `t.GSt` | `pwi`，M@3222358 附近 | GPU 加速用户/自动关闭 |
| `t.XDn` | `Dde`，M@164606 | `"msix"` / `"squirrel"` |
| `t.mrn` | `Vpn`，M@1898194 | `{available: Cv()}`（注意无 backend） |
| `t.xin` | `acn`，M@1858559 | `$sn` TLS 根状态；设置点 M@1858365 |
| `t._En` / `t.vEn` / `t.UDn` | `ri` / `hhe` / `Pde`，M@198485 附近 / M@198535 / M@165915 | d28 白名单目录、localPairingDisabledReason |
| `t.Aan` / `t.jan` / `t.Q8t` | `f_` M@1784810 / `p_` M@1784941 / `cHn` M@2210632 | 空闲秒、锁屏、DevTools 设置对象 |
| `t.Vcn` / `t.xOn` | `ym` M@1681406 / `sr` M@158600 | 全局启动毫秒 / build 信息（commitTimestamp） |
| `t.Con` 等 | 见上 | `Y` 的 gate 实现：环境强制 on/off 覆盖 + `hg(e)` 有效值 |

### 7.3 调用方证据

| 内容 | 位置 |
| --- | --- |
| `Hku=3e4`、`Uku`、gate 判断、30s timer、`Ahn(e,n)` | M@8735792–8736000 |
| `Jku.afterSignInReport = Uku` | M@8738951 |
| account watcher 调 `afterSignInReport(e.accountUuid, ...)` | M@2031244 附近 |
| `Ahn(e,t)` 与 `jhn(e,t)` 定义 | M@1913399 / M@1913476 |
| `jhn(t.orgId, s.signInId)` 调用 | M@1955002 |
| 远程 gate 字符串 `4002574122`（主 bundle） | M@8735869 附近（仅此一处） |
| 本机外部实测（fcache gate 默认关、1p 403、无 store） | `lab/exp/umber-finch/technical/capture-notes.md` |

### 7.4 原始输入与中间件

- 原始 W：`lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js`。
- 原始 M：`lab/unpacked/app/.vite/build/index.chunk-e1eazldm.js`。
- 偏移读取稿（仅辅助定位，不改变语义）：`lab/exp/umber-finch/technical/wrapper-tmp/raw-offsets.txt`。
- 关键辅助函数定义摘录：`wrapper-tmp/defs-combined-1.txt`、`wrapper-tmp/defs-*.txt`、`wrapper-tmp/cands.txt`、`wrapper-tmp/jhn-calls.txt`、`wrapper-tmp/afterSignInReport.txt`、`wrapper-tmp/idle-defs.txt`、`wrapper-tmp/pen-def.txt`、`wrapper-tmp/store-class.txt`、`wrapper-tmp/configFileMode.txt`。
- 本机实测：`lab/exp/umber-finch/technical/capture-notes.md`。

---

## 8. 仍需验证 / 未解问题

> **2026-12-25 补记**：已与 macOS 19.39161.7 对比，其中 `d223`、`umber-finch-2` 已有答案，`system` 多半是平台编号，见[两个平台的差异](../../../../docs/device-check-umber-finch-conclusions.md#两个平台的差异)。下文保留当时的记录。

1. **协议语义**：`sync.p=4`、`sync.f=3009` 的服务端含义；`app.system=4` 是否与 `p` 同义（平台/协议/版本）。包装层只把其当常量，不解释。
2. **`m` 的完整语义**：除了 2/4/5 映射和 grant 路径的 `===5` 校验外，其他 mode 是否可能被服务端返回；非 grant 路径忽略 `m` 是刻意还是遗留。
3. **`d177` 槽位**：`umberFinchNow()`（native Rust `umber_finch_now`，见 `claude-native-binding.node` 字符串 `umber_finch_now` / `src\umber_finch\win32.rs`）返回的整数代表什么（哪个显示器/输入类别/时间桶）；JS 只把它当 0..2 数组索引且不校验范围。
4. **`d223`**：服务端请求它也不会产出值或报错（不在采集器注册表，被静默忽略）；其原意（保留字段/新版本/其他组件采集）未知。
5. **`umber-finch-2`**：顶层实例化后未引用；是否为了旧 store 迁移/注册/清理，无法从本 chunk 确定。
6. **d31 backend**：当前 `mrn()` 只返回 `{available}`，使 `backend` 分支成为死代码；是否有其他构建/平台会提供 `backend`，本版本未解。
7. **`te` 的 HIPAA/customerKey 计算**：本报告只确认最终判定（`hipaa==="not_regulated"` 且 `!customerKey`）；`pEn` 对 capabilities/data_retention 的内部分类可以进一步逐项展开，但不影响发送门结论。
8. **实际触发/抓包**：未取得有效 1p 会话与 grant，因此所有 HTTP 结构来自静态分析；没有观察到真实响应样例、`v`/`u` 的典型取值、节流文件与 d129 store 的实际内容。`capture-notes.md` 已记录本机 403/登出/默认 gate off 与无 grant。
9. **加密程序**：worker/VM 如何使用 `given`、`grant`、`next`、`challenge`，如何产出 `n`，是否读写 `given` 之外的本地状态，均由 VM 分析任务进一步确认；不能由本报告外推。
10. **`H` 的精确密码学含义**：本报告按审计边界省略拼接格式；仅确定其用于 d39 签名/交互初始挑战，输入含账号、模式、challenge、`r` 摘要等，且 `r.h` 是另一条 SHA-256（worker 输出 `n` 的摘要），二者不要混淆。
