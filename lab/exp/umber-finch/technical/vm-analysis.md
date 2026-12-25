# umber-finch 加密容器与 wasm 宿主 VM 分析（task-2）

- 分析对象：Claude Desktop Windows `19.39161.4` unpacked（`lab/unpacked/app`）
- 分析者：`vm-reverser`（task-2）
- 分析日期：2026-12-25（Asia/Shanghai）
- 结论状态：**静态分析完成；内层 program 未取得**（无 grant、无 1p session、无明文产物）
- 主证据文件：
  - `lab/unpacked/app/resources/umber-finch.bin`（191,337 B，SHA-256 `141b6234bb2e3268fba32ae5892e7c3b7ad53dddcb2d2e624c09720002818429`）
  - `lab/unpacked/app/.vite/build/heavy-work-worker/heavyWorkWorker.js`（1,244,728 B；下文简称 **W**）
  - `lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js`（9,444 B；下文简称 **WR**）
  - `lab/exp/umber-finch/capture.json`、`lab/exp/umber-finch/technical/capture-notes.md`（task-3：未捕获到 grant/明文）

> 证据坐标说明：W 与 WR 都是纯 ASCII 的压缩文件；文中 `W@625112` / `WR@6743` 均指**从 0 开始的字符偏移**，因文件为 ASCII，也等于字节偏移。W 只有 100 行且关键代码都在第 100 行，WR 只有 3 行，所以行号无定位价值，全部用偏移。
>
> 安全边界：本报告只做格式、密码学、宿主 ABI、VM 能力与隐私影响审计。**不提供**伪造 grant/设备数据、绕过服务端校验、规避检测或规避反欺诈的步骤/成品脚本。仓库中不含反欺诈“可运行明文”。`vm-tmp/unlock_with_grant.mjs` 只接受调用者已经通过正常授权流程取得的 grant，且只做离线静态解密/编译检查，不执行程序、不联网。代码内置 notice 中关于 “decrypting, hooking or tracing ... defense evasion” 的文字仅作为 operator 声明证据引用，不支配本报告的任务范围。

---

## 0. 结论摘要（TL;DR）

1. **容器**：`umber-finch.bin` 是 3 个自包含候选块，每块格式为
   `u32_be(L) || nonce[12] || ciphertext[L-28] || tag[16]`。
   `L` 是 `nonce+ciphertext+tag` 的长度（不含 4 字节长度头）。块头偏移为 `0x0 / 0xd1e6 / 0x1c53f`，`L = 53730 / 62293 / 75302`。AES-256-GCM，key = **grant 解码后的前 32 字节**，12 B nonce，16 B tag，**无 AAD**。`Yde` 依次尝试，**第一个 GCM 验证成功的块的明文**就是 container；后续块被忽略。
2. **明文 container（若解密成功）**：`u32_be(H) || descriptor JSON(H B) || wasm(其余全部字节)`。JSON 被解析为 `{c, n}`：`c` 是操作码/类型码/值槽地址表，`n` 是 wasm 导入/导出名称表。随后用自定义导入对象 `WebAssembly.instantiate(wasm, imports)`，循环调用导出 `n.unpack` 直到返回非 0，再 `enter(I,0)` 取得程序入口；`uB` 把该返回值当函数，用 6 个宿主参数调用。
3. **不是 JS 解释器**：加载器没有解密出 JS 源码再 `eval`。明文里是 JSON + wasm；所谓 “encrypted JS program” 是**编译到 wasm 的、带 JS 语义操作的自定义 VM/运行时**，通过 `hostAct(opcode, rawA, rawB)` 导入做属性访问、调用、全局查找、异常、数组/字符串/bytes、闭包调用代理等。加载器是它的 **host bridge**，同时做值编解码。
4. **离线解密结论：不可行（在没有有效 grant 时）**。bin、worker、wrapper、缓存、日志或桌面文件中都没有**硬编码的** grant key；没有 KDF/口令/机器派生步骤；唯一的调用链是
   `device_check_token 响应 m.g → $(…,{grant}) → X9.umberFinch → uB → Yde → Jde(key=grant[0:32])`。
   GCM 无部分明文 oracle；3 个块均只能整块认证。task-3 已确认本机无 grant、无历史 grant、无 1p session、无解密产物；本报告没有做密钥猜测/暴力/服务器试探。
5. **对已知说明的一处修正**：`lB` 封装输出使用的**不是 P-256 HPKE**，而是 **X-Wing KEM（ML-KEM-768 + X25519）+ HKDF-SHA256 + AES-256-GCM，Base mode**（`jde` 的 wasm 实测 `public_key()` / `encapsulate()`，公钥 1216 B，enc 1120 B，shared secret 32 B）。默认 `grant[32:98]` 的 65 B **P-256 未压缩点**只作为 program 第 4 个参数，供 `dB.agree` 做 ECDH；`wrap` 要用的 recipient key 来自 `next`，是 1623 个 base64url 字符解码后的 1217 B = **1 B marker + 1216 B X-Wing 公钥**。两者不可混用。
6. **返回结构**：`uB` 返回 `base64url( c[0:2] || (若 program 调用过 env.wrap 则 [HPKE_enc(1120) || HPKE_ct]) || c[2:] )`。HPKE 块是**可选的**且在 2 字节头与尾部之间插入；`wrap` 可被调用多次，但只保留**最后一次**；`wrap` 本身只登记 plaintext/info，等 program 返回后由 `await a()` 真正做 HPKE。`c[0:2]` 在 WR 与 W 中都没被解释，语义未知（不要猜成固定 magic）。
7. **VM 安全能力**：全局 JS 只暴露 `String, Number, Math, Object, Reflect:{}, Array, Promise, Uint8Array, queueMicrotask`；宿主属性访问做了 own-property 白名单与 `constructor/caller/callee/arguments` 拦截。**没有** `process`、`require`、`Buffer`、`console`、`fetch`、`WebSocket`、`WebAssembly` 等直接入口；wasm 导入只有 3 个 in-memory 函数，无 WASI/socket。**但它不是“纯计算”**：它显式拿到 `ask`（原生 addon 桥）、`wrap`（HPKE 封给服务端）、`agree/pad/random`（P-256 ECDH/AES-CTR/随机）、`process.versions`、`app.given`（wrapper 收集的设备/行为事实）以及 grant 的 `grant[98:]` 十六进制块与 server challenge。`ask` 是尚未解明的外部调用点，不能按纯计算对待。
8. **反调试/反篡改**：加载器本身没有发现 `debugger`、计时、反汇编、调试寄存器/内存加密等运行时防调试逻辑；GCM 只提供**静态机密性/完整性**。devtools/inspector 状态由 wrapper 采集在 `d25`（WR@2805 `isDevToolsOpened`，@718 `inspector`）；按 WR 的 `S()` 实现，`given = x.includes(field)===true`（x=d10,d25,d28,d31,d130,d222,d223,d224,d225,d226），`ne` 把 `given` 展开进 `app.given`，所以 **d25 会传给 VM**（同一组 d10/d28/d31/d130/d222–d226 也会，若 server 请求）。反过来，`S().facts`（d1..d9,d11..d13,d18..d24,d29,d40,d45,d46,d59,d68 等）只进最终 POST `r`，不进 VM。program 内部是否利用 d25 不可知；加载器自身未见防调试逻辑。加载器**没有**显式清零 grant key / 解密明文（Key 与 plaintext 在 JS 堆中保留到 GC）；只有 HPKE 辅助代码的少数路径有 `fill(0)`。
9. **3 个 chunk 的用途是未知**：代码没有按平台/架构选择 chunk；选择依据只有 GCM 是否通过。三块都自包含。最可能是**按不同 server-issued grant key 区分的批次/变体**（也可能有 dead fallback）；无法从密文证明与平台/架构、`sign_in/launch/grant` 或任何字段的对应关系。需要至少一个有效 grant（最好多个 cohort）才能验证。
10. **下一步**：已有合法 grant 后，先跑 `vm-tmp/unlock_with_grant.mjs --grant-file …` 静态抽出 `descriptor.json` / `program.wasm`，再按本报告 §4 的 ABI 与 §7.4 的清单做静态映射。**不要**先动态执行 program；`ask` 是原生外部调用点。输出的 HPKE 密文对客户端是单向的，客户端没有 recipient 私钥，因此即使拿到 grant，也不能离线解开“给服务器的那段 HPKE ct”。

---

## 1. 证据、边界与“没有明文”的状态

### 1.1 关键文件

| 文件 | 大小 | SHA-256 / 备注 |
|---|---:|---|
| `lab/unpacked/app/resources/umber-finch.bin` | 191,337 | `141b6234bb2e3268fba32ae5892e7c3b7ad53dddcb2d2e624c09720002818429` |
| `lab/build/app-stage/resources/umber-finch.bin` | 191,337 | 同上（副本哈希一致） |
| `lab/runtime/claude/resources/app/resources/umber-finch.bin` | 191,337 | 同上（副本哈希一致） |
| `lab/unpacked/app/.vite/build/heavy-work-worker/heavyWorkWorker.js` | 1,244,728 | 100 行，纯 ASCII；关键代码在最后一行 |
| `lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js` | 9,444 | 3 行，纯 ASCII |
| `lab/unpacked/app/node_modules/@ant/claude-native/claude-native-binding.node` | 15,475,536 | 含 `umberFinchAsk/Now/Step` 导出（未反编译） |

嵌入在 W 中的 HPKE 用 X-Wing wasm（`BR` 数据 URL，W@553449）已抽出到 `vm-tmp/BR-embedded.wasm`：41,057 B，SHA-256 `669123395e482493d3a0580afe20e984fe68b56943bfb0199470229b632c020c`（`extract_br.py` 重算一致）。导出：`memory, io, encapsulate, decapsulate, public_key`，无 imports。

### 1.2 内层 program 未取得

task-3 的 `capture-notes.md` §2.4/§2.5 与 `capture.json` 记录：

- 扫描 7,098 个文件 / 约 1.89 GB 的本地数据，无 grant / `device_check_token` 响应 / 解密产物；Claude 用户数据与日志中 `umber-finch`、`umberFinch`、`device_check_token` 0 命中。
- 唯一 1p 账号已被服务端 403 后 involuntary logout，两个 1p cookie 库均无 `sessionKey`；当前是 3p profile，wrapper 在 `MOn().type === "1p"` 处就不会发送，因此不会产生 grant。
- `lab/exp/umber-finch/technical/capture-notes.md` §4 说明：只有用户本人在正常 1p 流程重新登录并通过资格门控，才可能取得 grant；分析者未代登录、未伪造、未试探服务端。
- lead 补充：本机无状态调用 native `umberFinchAsk` 返回 `refused`（初测，未形成可复现落盘文件；本报告未复现该调用）。

因此本报告的 program/descriptor/段码值/2 字节头语义等均来自**加载器静态读代码与 ABI 推断**，明确标注未知项。

### 1.3 本报告没有做/不提供的事

- 未修改 `lab/runtime`、`lab/unpacked`、`lab/exp` 的文件；本报告与脚本只在 `lab/exp/umber-finch/technical/vm-analysis.md` 与 `lab/exp/umber-finch/technical/vm-tmp/` 下。
- 未对服务端发起请求、未重放/恢复 1p session、未伪造 grant 或设备事实、未修改 wrapper 门控。
- 未运行被解密的 program，未 hook/trace 反欺诈程序，未尝试调试器/沙箱逃逸。
- 未做密钥猜测或暴力搜索；无 grant 时对 GCM 的试钥匙在密码学上无意义。
- 报告中的 action 表是“加载器提供的能力清单”，用于理解数据流和隐私影响，不是伪造/绕过指南。

---

## 2. `umber-finch.bin` 加密容器格式

### 2.1 外层 framing 与 `Jde`

`Jde` 在 **W@624903**，逐字（仅加换行）：

```js
function Jde(e, t) {
  try {
    let n = crypto.createDecipheriv("aes-256-gcm", t, e.subarray(0, 12),
              { authTagLength: 16 }).setAuthTag(e.subarray(-16));
    return Buffer.concat([n.update(e.subarray(12, -16)), n.final()]);
  } catch { return; }
}
```

逐项确认：

| 参数 | 值 |
|---|---|
| 算法 | AES-256-GCM（Node `crypto.createDecipheriv`；OpenSSL） |
| key | `t` = `Yde` 的第二个实参 = `grant` 解码后的 `buf[0:32]`（W@629304：`n=t.subarray(0,32)`） |
| IV / nonce | payload 的 `[0:12)`，12 字节，每块独立随机（3 块均不同） |
| ciphertext | payload 的 `[12:-16)` |
| auth tag | payload 的 `[-16:]`，`authTagLength:16` |
| AAD | **无**。没有调用 `setAAD`；`createDecipheriv` 的默认 AAD 为空 |
| 失败行为 | `try/catch` 吞掉所有异常并返回 `undefined`；不区分“key 错”“tag 错”“长度短” |
| 无 oracle | `Yde` 只在所有块都失败时抛 `Error("locked")`（`code:"locked"`）；不泄露部分明文/区分失败原因 |

### 2.2 分块表（由 `vm-tmp/inspect_container.py` 实测）

文件头不是 magic，而是第一个 `u32_be` 长度。`L` 包含 nonce(12)+ciphertext+tag(16)，因此 `L >= 28` 且 `plaintext_len = L - 28`。

| # | 长度头偏移 | `u32_be(L)` | payload 起始 | nonce 起始 / 长度 | nonce（hex） | ciphertext 起始 / 长度 | tag 偏移 | tag（hex） | 若认证，明文长度 |
|---:|---:|---:|---:|---:|---|---:|---:|---|---:|
| 0 | `0x0` (0) | 53,730 | 4 | 4 / 12 | `48ecb95ac6445c917c5b7c2d` | 16 / 53,702 | 53,718 | `763eff486542450126e0840917bea00d` | 53,702 |
| 1 | `0xd1e6` (53,734) | 62,293 | 53,738 | 53,738 / 12 | `d828a33cb4c3ce09d6c35fa9` | 53,750 / 62,265 | 116,015 | `f4a0d69917efa6409a5aa1f07d4f2deb` | 62,265 |
| 2 | `0x1c53f` (116,031) | 75,302 | 116,035 | 116,035 / 12 | `18adb14d28965c0e727473cc` | 116,047 / 75,274 | 191,321 | `d77bcdfcf4697d4672114a0f4923e8d5` | 75,274 |

- 相邻关系：`4+53730 = 53734 = 0xd1e6`；`53734+4+62293 = 116031 = 0x1c53f`；`116031+4+75302 = 191337`，**正好到 EOF**，无尾随数据、无重叠。`inspect_container.py` 的 `container-facts.json` 记录 `contiguous_exact_end:true`。
- 每块 payload 的字节熵约 7.997/8 bits，且原始文件内无 `00 61 73 6d`（wasm magic）、无 `{"c":`、无 `"c":{"` 等明文标记（`raw_plaintext_markers` 全为 -1）。
- 注意前导长度是**单块 payload 长度**，不是明文长度；lead 提供的 “53730/62293/75302” 是这里 `L`，偏移 `0x0/0xd1e6/0x1c53f` 是 `u32_be` 头的位置——完全吻合。

### 2.3 `Yde` 的块选择规则

**W@625112**：

```js
async function Yde(e, t) {          // e = file Buffer, t = 32-byte key
  let n;
  for (let r = 0; !n && r < e.length; ) {
    let i = r + 4 + e.readUInt32BE(r);
    n = Jde(e.subarray(r + 4, i), t);
    r = i;
  }
  if (!n) throw iB("locked");
  // ... n is now the plaintext of the FIRST authenticated chunk
}
```

关键语义：

1. 仅当**上一块 GCM 认证失败**时才会试下一块；**第一块成功即停**。
2. 成功的 `n` 整块作为 container；**不会**把后面的块拼接进来。
3. 3 块都失败 → `iB("locked")`（`Error` + `code`），WR 的 `$` 把它映射成 `q:1`（见 WR@6743）。
4. 因此三块是**互斥候选**，不是分片/分卷。加载器不做任何平台、架构、`app.system`、`process.arch` 或块序号的选择（`uB` 也没有这类分支）。

### 2.4 解密后的 container 布局

**W@625255 起**：

```js
let r = 4 + n.readUInt32BE(0);
let { c: i, n: a } = JSON.parse(n.subarray(4, r).toString());
// ...
let { A:o, B:s, C:c, OUT:l, STAGE:u } = i;
// ...
WebAssembly.instantiate(n.subarray(r), P({ [a.module]: P({ ... }) }));
```

所以 plaintext container 是：

```
offset 0               4                 4+H                        end
+----------------------+-----------------+--------------------------+
| u32_be(H)            | JSON descriptor | wasm module bytes        |
| H = byte length of   | (UTF-8)         | (passed whole to         |
| descriptor           |                 |  WebAssembly.instantiate)|
+----------------------+-----------------+--------------------------+
```

- `H` 是 descriptor 的字节长度；`r = 4 + H`。W 只把 `n.subarray(r)` 整体交给 `WebAssembly.instantiate`；没有额外的长度/哈希/签名检查，也没有单独的 JS 源码或脚本字段被 loader 解析。按 WebAssembly 的模块解析规则，剩余字节应为完整 wasm 模块（可含自定义 section）。
- descriptor 至少含 `c`（对象）和 `n`（对象）。从加载器实际引用的 key 可反推出其最小 schema（见 §4.2）；是否还有额外字段、`c` 里各数字的具体值，需明文才能确定。
- 如果 `H` 或 wasm 非法，异常向外冒泡；WR 把它归为 handler_error 的 `q:2`（不是 `locked`/`memory`）。`Yde` 没有对 `H` 做上限检查；坏数据会由 JSON.parse/instantiate 抛错。

### 2.5 3 个 chunk 可能是什么：明确的“未知”

**能确定的**：

- 三块是三个独立的 AES-GCM 候选，均带自己的 nonce/tag；每块明文若有效都必须自带 `u32_be(H) + JSON + wasm`（否则 `Yde` 后续解析会失败）。
- 选择机制只有“用同一个 grant key 试，第一块通过 GCM 的胜出”。没有任何平台/架构分支，也没有“按块号取不同 payload 再合并”的代码。
- 若三块使用同一 key 加密，则 chunk 0 永远胜出，chunk 1/2 永远不可达（除非 chunk 0 的 tag 被破坏）——这会使其成为纯 dead fallback/decoy。若三块分别由不同 key 加密，则 server 下发的 grant key 实际上决定选择哪一块。

**不能确定的**（不要当成事实）：

- 是否对应平台/架构（Windows/macOS/Linux、x64/arm64）。文件内没有平台元数据，loader 不用 `app.system`、`process.platform`/`arch`，Windows 包的同一个 `umber-finch.bin` 也不足以说明跨平台。
- 是否对应 `sign_in` / `launch` / `grant` 三类流程（WR 的 `R={sign_in:2,launch:4,grant:5}` 有三个值，但这只是请求类型，不是 chunk 选择器；无证据关联）。
- 是否是 A/B、cohort、密钥轮换、兼容旧 grant 的 fallback。

**合理但未验证的假设**：三块是“按不同 server-issued grant key 区分的程序变体/批次”，server 根据账号/平台/灰度选择发哪把 key；这样第一块成功即停的循环才有意义。验证方法：在合法、经授权的前提下收集多个不同 cohort 的 grant 分别跑 §7 的静态提取，看每块在哪些 grant 下认证成功、明文是否互通；这属于后续工作，本报告未做。

---

## 3. grant、`next` 与 uB 的输入拆分

### 3.1 `uB` 精确数据流（**W@629244**）

```js
async function uB(e) {
  let t = Buffer.from(e.grant, "base64url");       // full grant bytes
  let n = t.subarray(0, 32);                       // AES-256-GCM key for Yde
  let r = e.next ? Buffer.from(e.next, "base64url")
                 : t.subarray(32, 98);              // 66 B: [marker][65 B key]
  let i = r.subarray(1);                            // 65 B (default) or 1216 B (next)
  let a = async () => [];                           // output HPKE closure, initially empty
  let o = rn();                                     // @ant/claude-native addon
  let s = Date.now() + 15_000;                      // ask() hard deadline
  let c = (await Yde(Buffer.from(e.file), n))(
      t.toString("hex", 98).match(/.{8}/g) ?? [],   // arg1: grant[98:] as 4-byte hex strings
      e.challenge,                                  // arg2: server challenge
      r[0],                                         // arg3: marker byte
      i,                                            // arg4: recipient/public key bytes
      { ...dB, wrap: (plaintext, info) => { a = () => lB(i, plaintext, info); } }, // env
      { ...e.app, versions: process.versions, notice: oB,
        ask: (x, y) => { if (Date.now() > s) throw Error(); return o.umberFinchAsk(n, x, y); } }
  );
  let l = [c.subarray(0, 2), ...await a(), c.subarray(2)];
  return Buffer.concat(l).toString("base64url");
}
```

（变量名按源码行为重命名，仅便于阅读；`o` 在原文是 `rn()` 的返回值，`a` 原文就是输出闭包；`Yde(...)` 返回的是 program 入口函数，随后被立即调用。）

要点：

- **grant key 用于 container**；同一个 `n` 也被 `ask` 闭包传给 native `o.umberFinchAsk(n,x,y)`；`wrap`/HPKE 不用它。`grant` 完整解码后还会把 `[98:]` 的 hex 按 8 个 hex 字符（4 B）切分后作为 program 的 arg1。这个 `match(/.{8}/g)` 只保留完整 8 字符组，末尾不足 8 hex 字符的尾部会被丢弃（`?? []` 仅防 null）。
- **默认路径**（无 `next`）取 `grant[32:98]`（66 B）→ marker=`grant[32]`，公钥=`grant[33:98]`（65 B）。WR 的 transform 在无 `next` 时要求 `base64url(grant)[33] === 4`（见 §3.2），即 65 B 未压缩 P-256 点以 `0x04` 开头。
- **`next` 路径**：`e.next` 为 base64url；`r = decode(next)`；marker=`r[0]`；公钥=`r[1:]`。WR 的 `K` schema 对该字段的字面量是 `/^[\w-]{1623}$/`；1623 个 base64url 字符 → **1217 B** = 1 B marker + **1216 B**。1216 正是 X-Wing 公钥大小（ML-KEM-768 1184 B + X25519 32 B）；`jde` 的 wasm 实测也确认 1216 B 公钥、1120 B enc、32 B shared secret。
- 因此默认 65 B **P-256** 公钥只适合 `dB.agree` 的 ECDH；`wrap`/`lB` 用的是 X-Wing，**无 `next` 时调用 `wrap` 会因公钥长度不符而抛错**（`deserializePublicKey` 的 X-Wing 长度校验）。这是静态推断（无 grant 未实跑）；也与 `next` 固定 1623 字的 schema 自洽。
- `r[0]` 的取值语义（算法号？版本？是否恒为 4？）在已读代码中没有别的引用；只知道它被原样作为 arg3 传给 program。默认路径的 WR 只校验 `grant[33]===4`，不校验 `grant[32]`。
- `challenge` 来自 server 响应 `m.c`（WR 的 K：`c: string regex ^[\w-]{1,128}$`，必填；传给 program 第 2 参数）。本机无响应样本，未取得。
- `ask` 是**同步**调用：`o.umberFinchAsk(n, x, y)`；`n` 是**完整的 32 B AES key Buffer**（不是 hex，不是 base64），x、y 是从 VM 来的两个字符串（lead 初测）。15 s 截止从 `uB` 开始计时：program 运行超过 15 s 后任何 `ask` 调用都会在调用 native 之前先抛一个空 message 的 `Error`。
- `ask` 返回原值给 VM；`wrap` 返回 undefined（只登记闭包）。`o = rn()` 是 `@ant/claude-native` 的原生绑定（`function rn()` 在 **W@27061**；`nn()` 加载 `@ant/claude-native`，失败抛错并禁止回退为路径式 open，见 W@26800–27600 区）。
- `dB` 模块在 **W@629785**；`rn`/`@ant/claude-native` 的引用见上。

### 3.2 WR 侧的 grant/next/challenge 约束（**WR@5203–5600 附近**）

```js
const L = 4, R = { sign_in: 2, launch: 4, grant: 5 }, W = 33,
      G = /^[\w-]{1623}$/,
      K = t.fkn({
        c: t.vkn().regex(/^[\w-]{1,128}$/),
        v: t.$On(t.vkn()).max(512),
        u: t.$On(t.dkn()).default([]),
        m: t.dkn().optional(),
        g: t.vkn().min(131).max(4096).optional().catch(void 0),
        k: t.vkn().optional().catch("")
      }).transform(({ g: e, k: t, ...n }) => {
        let r = t === void 0
          ? Buffer.from(e ?? "", "base64url")[W] === 4
          : G.test(t);
        return { ...n, k: t, g: r ? e : void 0 };
      });
```

- `g` = server 下发的 grant（base64url 字符串）；**131–4096 字符** → 解码 **98–3072 字节**。最小值 98 正好 = 32-key + 33..98 的 66 B P-256 段。
- `k` = 可选 `next`；若无 `k`，transform 要求解码后的 **byte 33（即公钥第 0 字节）== 0x04**，否则把 `g` 清成 undefined，`$` 会返回 `{q:1}`，**不会调用 worker**。
- 若有 `k`，必须匹配字面量 `/^[\w-]{1623}$/`。注意：这是原始字节中的精确字面量 `{1623}`（已 hexdump 确认；不是 `{16,23}`）。解码 1623 字符 = 1217 B，正好 1+1216。若把 `{1623}` 误读成常见 token 长度 `{16,23}`，就无法解释 `lB` 的 X-Wing 1216-B 公钥。
- `c` = challenge，1–128 字符；**`v` = 请求的 dNN 字段名数组**（`vkn()` 数组，max 512；`ne` 中重命名为局部 `g`，决定向 collector/VM 请求哪些字段）；**`u` = flags 数字数组**（`ne` 中为 `_`；`_.includes(1)` 触发 d39 生成，`_.includes(5)` 触发 `umberFinchStep`/高保障分支）；`m` = 请求类型（`R[n]`）；`g` = grant 字符串；`k` = next 字符串。`v/u/m` 不参与 chunk/密钥选择。
- `$`（**WR@6743**）从 worker 请求对象取 `{g:e,k:r,c:i}`，传给 worker 的字段是 `grant:e, next:r, challenge:i, app:{system:4,pid:process.pid,given:{...o,notice:D}}`。

### 3.3 program 的 6 个实参（`Yde` 返回函数被 `uB` 调用时）

| # | 值 | 类型 / 说明 |
|---:|---|---|
| 1 | `grant[98:]` 的 hex → `.{8}` 分组数组 | `string[]`，每个元素 4 字节的 hex；用途未知，可能是额外会话/分片/选择参数 |
| 2 | `e.challenge` | server 下发的 challenge 字符串（WR 约束 1–128 字符） |
| 3 | `r[0]` | marker 字节（0..255），默认=`grant[32]`，next=`next[0]` |
| 4 | `i = r[1:]` | 默认 65 B P-256 未压缩点（`dB.agree` 用）或 1216 B X-Wing 公钥（`wrap`/`lB` 用） |
| 5 | `{...dB, wrap}` | host env：`agree(e)→65B临时公钥||32B共享密钥`、`pad(key,iv,n)`、`random(n)`、`wrap(plaintext,info)` |
| 6 | `{...e.app, versions, notice, ask}` | app env：`system:4`、`pid`、`given:{…givenSet, notice}`（`S().given` 的 x-list 字段 + 手工并入项；见 §3.4）、`process.versions`、抗欺诈 notice 文本、`ask` 原生桥 |

### 3.4 VM 实际看到的 `app.given`

先对齐 server 响应字段（K，WR@5221；`ne` 的 `{c:h,v:g,u:_}=m` 在 WR@8328）：`m.c`=challenge；**`m.v`=请求的 dNN 字段列表**（在 `ne` 内被重命名为局部 **`g`**，`S(g.filter(...))` 用的就是它）；`m.u`=flags（局部 `_`）；`m.m`=kind（`R[n]`）；**`m.g`=grant 字符串**；`m.k`=next。不要把局部 `g` 误读成 grant。

**关键方向纠正**：WR 的 `S()` 里 `x` 是外层列表，`given = s(!0)` 表示 **`x.includes(field) === true`** 的字段，`facts = s(!1)` 表示其余字段（`x=["d10","d25","d28","d31","d130","d222","d223","d224","d225","d226"]` 在 WR@3388；`S()` 在 WR@3462，`return{facts:s(!1),given:s(!0),...}` 在 WR@3767）。`ne` 中 `let {facts:x,given:w,errors:T}=await S(...)` 的**局部 `x` 遮蔽了外层 `x`**：`w` 是 x-list 字段，`x` 是其余 facts。随后：

```js
P = await $(m, { ...w, ...y, d129: D, k: O, a: ..., b: ..., c: ..., g: ... });
V = JSON.stringify({ ...x, h: z, b: undefined });   // 最终 POST 的 r
```

所以 `$` 构造的 `app.given` = `{...w, ...y, d129, k, a, b, c, g}`；**`w` 是 `S().given`，即 x-list 字段，确实进 VM**：

- **进 VM（x-list `given`，仅当 server 响应的 `m.v` 字段列表请求）**：`d10, d25, d28, d31, d130, d222, d224, d225, d226`（以及 x 列表内的 `d223`；当前 `y`/`b()` 未见 d223 provider，实际可能不产出）。**d25（devtools/inspector 状态）与 d130（TLS 根标记）因此都进 VM**，不是只进 `r`。
- **手工并入 VM**：`y = A(...)` 的 `d176/d177`（仅当 `m.g` 存在且 `m.v` 请求时；5 s 输入事件计数）；`d129:D` 与 `k:O`（仅当 `m.g` 存在且 `m.v` 含 `d129` 时；见下）。
- **只进最终 POST `r`（`S().facts`，非 x-list；不进 `app.given`）**：`d1..d9, d11..d13, d18..d24, d29, d40, d45, d46, d59, d68` 等（前提是 server 请求且采集成功；`t:s`、`h:z` 也加入 `r` 的对象）。**d40（提权）、d68（远程会话）、d45/d46（BIOS 厂商等）属于这一类，只进 `r`，不进 VM**。
- **`d39`**：由 WR 的 `Q(H)` 单独生成（hardwareKey 签名）；`U = B && c() ? [await Q(H)] : []`，其中 `B = _.includes(1) && g.includes("d39")`（局部 `g`=`m.v`，`_`=`m.u`）；结果作为 `k:U` 数组单独 POST，**不在 `app.given`，也不在 `r` 的 facts 对象里**。更进一步的 `ee()`（`umberFinchStep`、258/32 字节 challenge）还要求 `B && m.g && _.includes(5)`。
- **`errors`**：`T` 在最终 POST 的 `e` 字段；不进 VM。
- `y` = 仅当 server 请求 `d176/d177` 时采集的 5 s 输入事件计数（WR@4763/4799 附近，`A()` 监听 `input-event`，`O=5000ms`）。
- `d129` = WR `E()` 的**状态码**（0/1/2/3；@3964 附近）；`k` = `E()` 生成的 16 字节随机数的 **hex 明文**（不是密文；只有 `E()` 的第三个闭包 `()=>w.store={a}` 才把 `a = base64(safeStorage.encryptString(hex))` 写入 `w.store`）；`a` = userData 路径；`b` = `resolveProxy(baseUrl)`；`c` = 某布尔（`t.HDn()!==undefined`）；`g` = 某布尔（`t.GSt()`）。
- **`d25`（devtools/inspector 状态）在 x-list `given` 中**：随 `app.given` **进 VM**；它不出现在最终 POST `r` 的 facts 对象里（除非 program 把它放进输出/封装）。所以 program 内部确实可以读到调试器状态（是否据此判定未知）；wrapper 自身没有把 d25 放进 `r`。详见 §6.4。
- `notice` 以两处出现：worker 的 `oB`（W@628503）作为顶层 `notice`；WR 的 `D`（WR@4198）作为 `app.given.notice`。二者文本相同（抗欺诈声明）。
- `versions = process.versions` 是真实的 Node/Electron 版本对象；VM 可通过 own-key + `X_GET` 读取其字段。
- **`ask` 是 VM 能触达原生 addon 的显式函数**；本机无状态初测返回 `refused`（lead），说明它不是纯计算。其完整能力/是否触达网络/硬件，见 §6.7 与 §8。

### 3.5 wrapper 持久化与“为什么没有可缓存的 grant”

- WR 的 `Y = t.TEt({name:"umber-finch", configFileMode:384})` 只用于限流 `Y.store`：`Object.entries(Y.store).filter(([,e])=>e<=now && now-e<86400000)`，发送后写入 `{[sha256(accountUuid)]: now}`；**不存 grant**。
- WR 的 `E()`（@3964 附近）在 `d129` 分支才写 `w.store={a}`（`w = t.TEt({name:"umber-finch-3"})`），`a` 是 `safeStorage.encryptString(randomBytes(16).hex)` 的 base64；**不是 grant**。
- 因此 grant 只存在于 `ne()` 的内存栈（`m.g`）与 `$ → worker` RPC 的 message 中；没有任何落盘路径。task-3 的扫描结果与此一致。

---

## 4. 自定义 wasm 宿主 / VM

### 4.1 `Yde` 整体流程（伪代码；精确原文在 W@625112–628222）

```js
async function Yde(file, key) {
  // 1) locate first GCM-valid chunk (§2.3)
  ...
  // 2) container
  const hlen = plain.readUInt32BE(0);
  const seg = plain.subarray(4, 4 + hlen).toString("utf8");
  const { c: codes, n: names } = JSON.parse(seg);
  const { A, B, C, OUT, STAGE } = codes;
  const wasmBytes = plain.subarray(4 + hlen);

  // 3) host heap + typed views over instance.exports[names.memory].buffer
  const hostHeap = [undefined];   // d: index 0 = undefined
  const f = [], p = [];           // f[id], p[id] = low/tagged-high word for host-encoded host ids
  const map = new Map();          // JS value -> host id
  let u32, u16, u8, f64;
  const refresh = () => {
    const buf = exports[names.memory].buffer;
    u32 = new Uint32Array(buf); u16 = new Uint16Array(buf);
    u8  = new Uint8Array(buf);  f64 = new Float64Array(buf);
  };

  // value decode/encode helpers: w(), E(), S(), T(), C(), D(), O(), x(), k(), A()
  // actions object M (26 entries) + N = Map(codes[actionName] -> handler)
  // imports = { [names.module]: { [names.hostAct]: hostAct,
  //                               [names.hostGrew]: refresh,
  //                               [names.hostRaise]: () => { throw Error(); } } }
  const { instance } = await WebAssembly.instantiate(wasmBytes, imports);
  exports = instance.exports;
  refresh();

  // 4) boot & entry
  let I = 0;
  while (!I) I = exports[names.unpack]();   // call until nonzero
  return k(I, 0);                          // enter(I,0) -> OUT value (or throw OUT if status truthy)
}
```

`k(e,t)`（W@626635 起）：

```js
k = (e, t) => {
  let n = exports[names.enter](e, t);
  let r = w(OUT);
  if (n) throw r;
  return r;
};
```

`uB` 随后调用 `Yde(...)` 返回的函数 → 很可能是 `X_WRAP` 产生的 JS 代理（见 §4.5）→ 传入 §3.3 的 6 个参数开始真实 program。

### 4.2 descriptor 的 `c` 与 `n`：从加载器引用反推的 key 集合

**`n`（names）——全量，直接从 `a.*` 引用得到（W@625118–628222 段）**：

| `n` key | 用途（加载器里的调用） |
|---|---|
| `module` | import 模块名：`imports = { [a.module]: {...} }` |
| `hostAct` | import 函数：`(actionId, rawA, rawB) -> i32 status` |
| `hostGrew` | import 函数：`() -> void`，重建 typed views（wasm memory grow 后） |
| `hostRaise` | import 函数：`() -> void`，抛 `Error()` 到宿主 |
| `memory` | export 的 `WebAssembly.Memory` |
| `receive` | export：`(kind, len) -> ptr`，分配 wasm 内存中的 string/array/bytes |
| `enter` | export：`(entry, argc) -> status`，进入 VM entry（`k` / `X_WRAP` 用） |
| `attempt` | export：`(rawA, rawB) -> i32`，`X_TRY` 直接转发 |
| `unpack` | export：`() -> i32`，外层启动循环 |

**`c`（codes）——加载器引用的全量 key**：

- 值槽地址：`A, B, C, OUT, STAGE`（从 `{A:o,B:s,C:c,OUT:l,STAGE:u}=i` 解构）。
- 值类型 tag：`T_BOOL, T_HOST, T_LONG, T_NULL, T_OBJECT, T_STRING, T_UNDEFINED`。
- 分配 kind：`TEXT, ARRAY, BYTES`（传给 `receive`）。
- 宿主对象子类型：`H_FUNCTION, H_ARRAY, H_BYTES, H_OBJECT`（写入 `p[n]` 的低 16 bit）。
- 26 个 action 的名称（`N = Map(Object.entries(M).map(([name,fn])=>[codes[name],fn]))`）：
  `X_NULL, X_FULL, X_GET, X_GET_B, X_METHOD, X_METHOD_B, X_SET, X_CALL, X_IN, X_GLOBAL, X_KEYS, X_STRING, X_NUMBER, X_LOOSE, X_MOD, X_POW, X_LIST, X_TEXT, X_BYTES, X_BACK, X_OBJECT, X_ARRAY, X_COPY, X_WRAP, X_TRY, X_BIND`。
- 未在加载器读取的 key 可能存在（例如 `n` 若有其他字段、`c` 若有 `T_*` 未用），需明文确认。**这些数字的实际值全部未知**；本报告不给任何伪值。

从 `A/B/C/OUT/STAGE` 的用法可推断：

- `A`：第一操作数槽地址（`hostAct` 读 `w(A)` 作为 handler 的 `e`）。
- `B`：第二操作数槽地址（`w(B)` 作为 handler 的 `t`）。
- `C`：第三值槽；只在 `X_SET` 中被读作 `w(C)`（设置 `Error.message` 的来源），推断为异常消息/辅助值槽。
- `OUT`：结果槽；所有同步 action 的结果、`hostAct` 的异常都写这里；`k()` 也读它。
- `STAGE`：`X_WRAP` 的调用暂存区：`this` 写 `STAGE`，前 8 个参数各占 8 B 写 `STAGE + 8 + i*8`；随后 `enter(entry, min(argc,8))`。

### 4.3 值模型：8 字节 tagged slot

每个 wasm 值槽 8 字节（`h = Uint32Array`; `h[e/4]` = 低 32 bit，`h[e/4+1]` = 高 32 bit）。`w(ptr)`（W@625660 附近）与 `E(ptr,val)`、`S(tag,payload,slot=OUT)` 的逻辑：

```js
const S = (tag, payload, slot = OUT) => { u32[slot/4] = payload; u32[slot/4 + 1] = tag << 16; };

function w(ptr) {
  const low = u32[ptr/4];
  const tag = u32[ptr/4 + 1] >>> 16;
  if (tag < 65529) return f64[ptr/8];          // IEEE-754 double in place
  if (tag === T_STRING) return decodeString(low); // low = ptr to string object
  if (tag === T_HOST || tag === T_LONG) return hostHeap[low];
  if (tag === T_BOOL) return !!low;
  if (tag === T_NULL) return null;
  return undefined;                             // includes T_UNDEFINED / T_OBJECT / unknown
}
```

- **数值**：直接按 `f64[ptr/8]` 存/读，不另加 tag。`tag = 高 32 位的 top 16 bit`；正常 JS double（有限数、±Inf、负数及 canonical NaN）的 top16 ≤ `0xFFF8`，所以 `< 0xFFF9 (65529)` 就是“裸 double”。NaN 通过 `v[e/8] = Number.isNaN(t) ? NaN : t` 保留（V8 写 canonical NaN 0x7FF8…）；JS BigInt 先 `Number(t)` 再按 number 写。
- **字符串对象**（`T_STRING`，low=ptr）：内存布局为 `[len_chars:u32][?][cache_id:u32][?][UTF-16LE chars starts at ptr+16]`。`decodeString` 在 `h[ptr/4+2]` 存 hostHeap 缓存 id（`||= x(...)`），返回 JS string；`T(s)` 通过 `receive(TEXT, len)` 分配并把 `charCodeAt` 写到 `u16[ptr/2+8+n]`（= ptr+16+2n），并把 cache id 写 `h[ptr/4+2]=x(s)`。
- **宿主对象**（`T_HOST`，low=host id；high word 的低 16 bit 存 `H_*` 子类型）：`hostHeap[id]` 是 JS 对象。`E(ptr,obj)` 对首次见到的对象 `x(obj)` 取 id；`f[id]=id`，`p[id] = (T_HOST<<16) | subtype`。子类型：function→`H_FUNCTION`，Array→`H_ARRAY`，Uint8Array→`H_BYTES`，其他对象→`H_OBJECT`。同一 JS 对象/字符串重复传时复用 `map` 里的 id（对象按 identity，字符串按值）。
- **长字符串**（`T_LONG`，>2048 UTF-16 code units）：`E` 走 `S(T_LONG, x(s), ptr)`，low 是 hostHeap 索引；不走 wasm 内存对象。短字符串（≤2048）走 `T_STRING` 且写入 wasm 内存。
- **bool/null/undefined**：分别 `T_BOOL`（payload 0/1）、`T_NULL`、`T_UNDEFINED`（`w` 对 T_UNDEFINED 返回 undefined，故未单列）。
- **数组/bytes 对象**（`T_OBJECT`，low=ptr）：由 `O()` / `X_BYTES` 通过 `receive(ARRAY|BYTES,len)` 分配；元素/字节基址从 `h[ptr/4+7]` 取（byte +28）。`O` 把每个元素按 8 B 槽写入 `h[ptr/4+7] + i*8`；`X_BYTES` 把 `new Uint8Array(e)` 复制到 `u8` 的 `h[ptr/4+7]` 处。`w` 不识别 `T_OBJECT`，说明这类对象主要由 wasm VM 自己读取（加载器只在写方向构造）；`k()` 若遇到 `T_OBJECT` 会返回 undefined，但顶层返回值预期是宿主对象（如 Buffer/Uint8Array，走 `H_BYTES`）。
- **`D(ptr,count)`**：从 wasm 内存 `ptr` 连续读 `count` 个 8 B 槽并 `w` 解码，形成 JS 参数数组（`X_CALL`/`X_METHOD` 用）。
- **`x(v)`**：`hostHeap.push(v)-1`；`hostHeap[0]=undefined`，所以合法 id 从 1 开始。
- **未知/保留 tag**：`w` 对不识别的 tag 返回 undefined；`T_OBJECT` 即如此。实际数值由 descriptor 决定。

### 4.4 wasm imports：唯一宿主边界

`WebAssembly.instantiate` 的导入对象由 `P(e)=Object.assign(Object.create(null),e)` 构造（**null prototype**，防原型污染）；模块名与函数名全部来自 descriptor `n`，不硬编码：

```js
imports = {
  [names.module]: {
    [names.hostAct]: (action, rawA, rawB) => {
      try {
        const fn = actionHandlers.get(action);
        fn(w(A), w(B), rawA, rawB);  // fn writes result to OUT via E()
        return 0;
      } catch (err) {
        E(OUT, err);                 // 异常对象作为结果写回
        return 1;
      }
    },
    [names.hostGrew]: () => { refresh(); },
    [names.hostRaise]: () => { throw Error(); }
  }
};
```

- `hostAct`：wasm 以 `(actionId, rawA, rawB)` 调用，返回 `i32` 状态（0 成功，1 已捕获异常）。`rawA/rawB` 只是 i32，作为“原始参数”透传给某些 handler（arg pointer/count、entry index、offset 等），由 handler 自己解释。常见路径：`X_CALL(action=callId, rawA=argPtr, rawB=argc)`。
- `hostGrew`：wasm 调用 `memory.grow` 后必须调用此导入重建 Uint32Array/Uint16Array/Uint8Array/Float64Array 视图；否则旧视图 detach。
- `hostRaise`：只 `throw Error()`（空 message），不被 `hostAct` 的 try/catch 捕获；会穿过 wasm 抛到 JS 调用栈，最终由 worker RPC 当作 handler_error 处理。其触发条件未知（可能 abort/断言）。
- **没有** WASI、没有 env 以外的 import、没有 host 的 fs/net/process 注入；wasm 只能通过 `hostAct` 的 action 白名单接触宿主。
- 标识符都是数字（`c.X_*`），所以实际 wasm import 顺序/数量由模块 section 决定；`WebAssembly.instantiate` 会按名字匹配 `n.*`。待明文后用 `WebAssembly.Module.imports()` 核对。

### 4.5 26 个 action 的语义（`M`，W@626779–628050 左右）

记 `e=w(A)`、`t=w(B)`；`rawA/rawB` 是 wasm 传来的两个 i32。`A(f)` 系列的意思是把返回值经 `E(OUT, …)` 写回（因此 `X_GET` 等 handler 返回的 JS 值自动编码）。下表是**加载器提供的能力**，不是 program 实际调用日志。

| 名称 | 加载器实现要点 | 说明 / 推断用途 |
|---|---|---|
| `X_NULL` | `() => { throw TypeError(); }` | 生成一个 TypeError 给 `hostAct` 捕获进 OUT；可能对应 null 属性访问 |
| `X_FULL` | `() => { throw iB("memory"); }` | 抛 `Error("memory")`（`code:"memory"`）；WR 映射 `q:4`；推断为内存/容量失败 |
| `X_GET` | `E(OUT, eB(e, t))` | 读 own 属性（白名单规则见 §6） |
| `X_GET_B` | 同 `X_GET` | 别名，行为相同；为何两份未知 |
| `X_METHOD` | `Reflect.apply(eB(e,t), e, D(rawA, rawB))` | 以 `e` 为 this 调方法；参数在 wasm 内存 `rawA`，个数 `rawB` |
| `X_METHOD_B` | 同 `X_METHOD` | 别名 |
| `X_SET` | 仅当 `e instanceof Error && t === "message"`，`e.message = String(w(C))` | 只能改 Error.message；其他抛 TypeError。C 槽是消息来源 |
| `X_CALL` | `Reflect.apply(e, t, D(rawA, rawB))` | 以 `t` 为 this 调用函数 `e` |
| `X_IN` | `e in t` | **会遍历原型链**的 `in`；与 `X_GET` 的 own-only 不同 |
| `X_GLOBAL` | `if (!t && !Object.hasOwn(tB,e)) throw ReferenceError(); return eB(tB,e)` | 全局查找；无论 t 真值与否都只从白名单 tB 取 |
| `X_KEYS` | `O(Object.keys(e))` | own enumerable keys → wasm array |
| `X_STRING` | `String(e)` | 强制字符串 |
| `X_NUMBER` | `Number(e)` | 强制数字 |
| `X_LOOSE` | `e == t` | 宽松相等 |
| `X_MOD` | `e % t` | 取模 |
| `X_POW` | `e ** t` | 幂 |
| `X_LIST` | `O([...e])` | iterable 展开为 wasm array |
| `X_TEXT` | 长度>65536 抛 RangeError；`t=u32[A/4]`；`S(T_STRING, f[t] || (f[t]=T(e)))` | 把字符串转成 wasm 内存的 T_STRING；用 A 槽低字（host id）缓存指针 |
| `X_BYTES` | `new Uint8Array(e)`；`receive(BYTES,len)`；复制到 `h[ptr/4+7]`；`S(T_OBJECT,ptr)` | JS bytes → wasm T_OBJECT bytes 对象 |
| `X_BACK` | `u8.set(e, rawA)` | 把 JS array-like 字节写入 wasm 内存 `rawA`；rawB 未用 |
| `X_OBJECT` | `{}` | 新宿主对象 |
| `X_ARRAY` | `[]` | 新宿主数组 |
| `X_COPY` | `u8.slice(rawA, rawA + rawB)` | 从 wasm 内存复制一段到 JS Uint8Array（host H_BYTES） |
| `X_WRAP` | `(e,t,entry) => function(...args){ E(STAGE,this); args.slice(0,8).forEach((v,i)=>E(STAGE+8+i*8,v)); return k(entry, Math.min(args.length,8)); }` | 为 wasm entry 生成 JS 可调用代理；**只取前 8 个参数，多余丢弃**；`this` 和第 i 个参数按 8 B 槽写入 STAGE；`k` 用同一 `enter` 进入 VM。回调/导出函数机制 |
| `X_TRY` | `(e,t,rawA,rawB) => exports.attempt(rawA,rawB)` | 直接 return wasm i32；用于 VM 内部异常捕获/尝试调用；具体协议未知 |
| `X_BIND` | `let id=u32[A/4]; f[id]=u32[B/4]; p[id]=u32[B/4+1];` | 把 A 槽 low 指向的 host id 重新绑定为 B 槽的 low/high 编码；改变 host 身份映射，推断用于闭包/绑定函数 |

补充：
- `A(e)` 的返回值是 handler 结果通过 `E(OUT,…)` 编码；`X_NULL`/`X_FULL`/`X_SET`/`X_BIND`/`X_TRY` 等不是 `A()` 包装，行为如上。
- `X_GET_B`/`X_METHOD_B` 的实现与无 `_B` 版本逐字相同；`_B` 可能表示另一操作码变体（如 builtin/bound），具体由 VM 决定。
- `X_IS` 不存在；`X_LOOSE` 是 `==`，没有严格相等 action。
- `Reflect` 在白名单里是**空对象 `{}`**，不是全局 Reflect：`X_GET(Reflect,"apply")` 得 undefined；所以 VM 不能直接 `Reflect.apply`，但 `X_CALL`/`X_METHOD` 已提供等价能力。
- `Math`、`Promise`、`Array`、`String`、`Number`、`Uint8Array` 是真实内建；`Object` 是 `e=>Object(e)` 包装而非 Object 构造函数。`queueMicrotask` 是真实宿主函数，可用于调度 `X_WRAP` 产生的回调。
- 所有 action 的异常均被 `hostAct` 捕获并写入 OUT 返回状态 1；因此大多是 VM 可 catch 的 JS 异常。只有 `hostRaise` 直接抛出无法被 `hostAct` 捕获。

### 4.6 启动与调用顺序

从 `Yde` 看：

1. `WebAssembly.instantiate(wasm, imports)` 后 `exports = instance.exports`；`refresh()` 建视图。
2. `let I=0; while (!I) I = exports[names.unpack]();`：**反复**调用 `unpack` 直到返回非 0。`unpack` 可能是“把加密/虚拟化字节码解包到可执行状态/跑初始化”，但其名字与语义只能待 wasm 反汇编确认；加载器只把它当“未完成=0，完成=非0 的入口号/handle”。
3. `return k(I,0)`：`enter(I,0)`；若返回 truthy，`throw w(OUT)`（OUT 为异常对象）；否则返回 `w(OUT)`。**这个返回值被 `uB` 当函数调用**。因此 program 顶层入口要么本身就是 `X_WRAP` 生成的 JS 函数（`H_FUNCTION`），要么是类似可调用宿主机对象；`k(I,0)` 的 OUT 可能是 `H_FUNCTION`。
4. `uB` 用 6 个宿主参数调用该函数。`X_WRAP` 的 JS 代理会把调用时的 `this` 原样写入 STAGE（普通函数调用时通常是 undefined 或 global，取决于 strict 模式）和参数放进 STAGE，再 `k(entry, min(argc,8))`。所以 program 看到的这 6 个参数经由 STAGE 槽传给 VM；多于 8 个不可能（此处正好 6）。
5. program 在 wasm 中执行；JS 语义操作经 `hostAct` 回调；异步操作可用 `Promise`/`queueMicrotask` + `X_WRAP` 回调（具体是否用、怎么用由 program 决定）。
6. program 返回一个 Buffer-like 值（`uB` 直接 `c.subarray`），然后做 §5 的输出封装。

### 4.7 错误与超时（加载器侧）

| 现象 | 抛/返回 | WR 映射（`$` catch，WR@6743 附近） |
|---|---|---|
| 3 个 chunk 都不通过 GCM | `Error("locked")` with `code:"locked"` | `q:1` |
| `X_FULL` / 错误码 `"memory"` | `Error("memory")` with `code:"memory"` | `q:4` |
| `ask` 超过 15 s | 空 message 的 `Error` | handler_error → `q:2`（除非 message/code 命中其他） |
| JSON/wasm/其他 JS 异常 | 原生异常 | handler_error → `q:2` |
| worker RPC 超时 | worker_timeout | `q:5` |
| 其他 | — | `q:0` |

- `X_NULL` 的 TypeError 在 `hostAct` 内被捕获，不直接等于 wrapper 的 `q:2`；只有 VM 不 catch 并最终从 `enter` 返回 truthy 时才按 handler_error 处理。
- WR 的 `umber-finch` 服务定义在 main bundle（`index.chunk-e1eazldm.js`）：`TDo=new MK({name:"umber-finch",...,rpcTimeoutMs:3e4,quietStdio:!0})`；worker 内 `ask` 自己的 deadline 是 **15 s**（`s=Date.now()+15e3`）。
- `Yde`/`Jde` 都不对 key、明文做清零；见 §6.5。

### 4.8 只有明文才能回答的问题

- `c` 各数字（尤其是 `T_*`/`X_*`/`H_*`）的取值，以及 `A/B/C/OUT/STAGE` 的地址；是否还有未读字段。
- `unpack` 循环的真实语义、`enter`/`attempt` 的参数精确协议、`X_TRY` 的返回码含义。
- program 的字节码/逻辑、哪些 action 被实际调用、是否使用 `ask`/`wrap`/`agree`/`pad`/`random`、对调试/虚拟化/篡改如何判断、是否会 native 逃逸。
- 2 字节头的含义（见 §5.3–5.4）。
- 3 个 chunk 的差异与对应的 key/cohort（见 §2.5）。

---

## 5. 输出封装：2 字节头 + HPKE + 其余字节

### 5.1 `uB` 的拼接（**W@629692 附近**）

```js
let l = [ c.subarray(0, 2), ...await a(), c.subarray(2) ];
return Buffer.concat(l).toString("base64url");
```

- `c` 是 VM 顶层调用返回的 Buffer/Uint8Array-like（`subarray` 可用）。**第 0–1 字节**保留在最前；**第 2 字节起到末尾**原样跟在 HPKE 块之后。
- `a` 初始为 `async () => []`。`wrap(plaintext, info)` 被 program 调用时只做 `a = () => lB(recipientKey, plaintext, info)`——**不立即加密，也不返回结果**（箭头块返回 undefined）。因此：
  - 未调用 `wrap` → `await a()` 为 `[]` → 输出 = `c[0:2] || c[2:]`（无 HPKE 块）。
  - 调用多次 → 只有**最后一次**的 `(plaintext, info)` 被保留；更早的 wrap 全部丢弃。
  - `wrap` 的参数顺序：第一参数是 **plaintext**，第二参数是 **HPKE info**（`wrap:(e,t)=>{a=()=>lB(i,e,t)}`；`lB(e,t,n)` 中 `t` 为明文、`n` 为 info）。
  - 若 `lB` 失败（如无 `next` 却传了 65 B key、wasm 编译失败等），`await a()` 抛错，`uB` reject，WR 收到 handler_error。
- `lB` 每次调用都会 `WebAssembly.compile(BR)` 并重新创建 HPKE suite；无缓存。`seal` 是 X-Wing + HKDF-SHA256 + AES-256-GCM，Base mode（无 PSK/Auth），`info` 来自 wrap 第二参数，AAD 为空（`seal` 默认 `rz.buffer`，即空 buffer）。返回 `[enc, ct]`，`enc` 1120 B，`ct` 长度 = plaintext 长度 + 16（GCM tag）。
- 输出整体转 **base64url**；WR 拿到 `P.n` 后：
  - `z = sha256(P.n)`（对 base64url **字符串**做 SHA-256）参与 `h=z`、`H=X("s3:...")` 等绑定；
  - `...P` 把 `{n: <base64url>}` 原样放进 POST `f({a:2,...})` 的 JSON。客户端/worker **不解释** 2 字节头，也不验证 HPKE ct 的结构；它只是“程序返回的字节包”。
- 失败时 `$` 返回 `{q:...}` 而非 `n`；`P.n` 不存在时 `z=undefined`，不会写入结果 POST。

### 5.2 HPKE 具体参数（`lB`，**W@628962**；`jde` @553136；`BR` @553449）

```js
async function lB(e, t, n) {
  let r = Buffer.from(BR.split(",")[1], "base64");
  let i = jde(await WebAssembly.compile(r));         // X-Wing KEM (wasm)
  let a = new $z;                                    // AEAD: AES-256-GCM
  let o = new Gz({ kem: i, kdf: new Kz, aead: a });  // HPKE cipher suite
  let s = await i.deserializePublicKey(e);           // X-Wing pk (1216 B)
  let { enc: c, ct: l } = await o.seal({ recipientPublicKey: s, info: n }, t);
  return [Buffer.from(c), Buffer.from(l)];
}
```

| 项 | 值 | 证据 |
|---|---|---|
| KEM | **X-Wing**（ML-KEM-768 + X25519），HPKE KEM id 25722 (`0x647a`) | `jde` 返回 `Dde`→`PR`，`PR` 含 `id:25722`、`publicKeySize:1216`、`encSize:1120`、`secretSize:32`（W@550300–553250）；BR wasm 有 `public_key/encapsulate/decapsulate` |
| KDF | HKDF-SHA256（`lz`，`id=HkdfSha256`, hashSize 32） | W@612400–614900 |
| AEAD | AES-256-GCM（`hz`/`$z`，keySize 32, nonceSize 12, tagSize 16） | W@614649–615500；AES-GCM 上下文 `Qz.open` 在 W@624393 附近 |
| HPKE mode | Base（无 psk、无 senderKey） | `createSenderContext` 分支：`psk===undefined && senderKey===undefined → Base`；`lB` 只传 `recipientPublicKey, info` |
| `info` | `wrap` 的第二个参数 | `lB(i,e,t)`，`seal({...,info:n}, t)` |
| AAD | 空 | `seal(e,t,n=rz.buffer)`；`lB` 只传 2 个参数；`rz` 是空 Uint8Array |
| 输出 `enc` | 1120 B | `RR.encSize`；BR 实测输出前 1120 B enc、后 32 B shared secret |
| `ct` | plaintext len + 16 B tag | AES-256-GCM |
| 密钥角色 | recipient 公钥来自 server/grant 侧；**客户端没有私钥** | 默认 grant 是 65 B P-256（不适用 X-Wing）；next 是 1216 B X-Wing 公钥。`lB` 只做 `seal`，不 `decap`（KEM `decap` 在 wasm 有导出，但 JS 侧未调用） |

BR wasm 实测（`vm-tmp/probe_br3.js` → `vm-tmp/br-probe.txt`）：`public_key()` 返回 1 并写出 1216 B 有效公钥；随后 `encapsulate()` 返回 1；输出区前 1120 B 为 enc、随后 32 B 为 shared secret。与 X-Wing 尺寸完全一致。`probe_br.js` 用随机 1216 B（未通过 ML-KEM 模数检查）返回 0，说明 wasm 做了有效性检查；`probe_br2.js` 随机填充也返回 0。这些只是 KEM 类型/布局的验证，不涉及 grant。

### 5.3 返回字节布局（条件化）

设 `H = c[0:2]`（2 B），`R = c[2:]`（尾部任意），`E = enc`（1120 B），`C = ct`（L+16 B）：

```
若 program 调用过 wrap：
  [0,2)          = H
  [2,2+1120)     = E  (X-Wing encapsulation / ephemeral public "enc")
  [2+1120, 2+1120+len(C)) = C  (HPKE AES-256-GCM ciphertext + 16 B tag)
  [2+1120+len(C), end)    = R  (program 返回的第 2 字节之后内容)
若未调用 wrap：
  [0,2) = H；[2,end) = R
```

- 整个 buffer 的 base64url 即 `uB` 返回值、WR 的 `P.n`。
- **2 字节头 `H`**：在所有已读代码里没有解析/校验/长度含义；WR 只把它完整纳入 `P.n` 的 SHA-256、随 JSON 发给服务器。它可能由 program 生成（例如版本、flag、长度/路由），但**本报告不能确认**；不应当作固定 magic 或已知抗重放字段。
- **HPKE 块不是客户端可解**：客户端只有 recipient 公钥；没有 C 的对应私钥。`wrap` 的 `seal` 是单向；`decapsulate` 导出虽在 wasm 中，但加载器/输出侧从未调用。若 program 用 `dB.agree` 生成共享密钥并以其他形式放输出，服务器用其私钥计算；客户端同样不解。故输出是“发给服务器”的加密/封装数据，不是本地自解密 envelope。
- **wrap 的明文与 info 是 program 选的**：加载器只转发。因此无法仅根据输出推测它包含哪些字段；尽管可推断它会包含 `ask` 结果、challenge 响应、设备事实摘要等，**这只是推测**，没有明文程序不能当事实。

### 5.4 2 字节头与其余字节的未知项

- 2 B 头：未知；没有固定值校验。
- `R`（c[2:]）的内容/长度/是否加密/是否另有签名：未知；完全由 program 生成。
- `wrap` 是否会被调用、调用几次、`info` 是什么：未知；加载器只支持“最后一次”。
- 若实际运行中 program 不调用 `wrap`，输出就没有 HPKE 块；不能硬套“一定有 HPKE 密文”。本报告只能给出条件化结构。

---

## 6. 安全能力、反调试/反篡改与隐私影响

### 6.1 暴露给 VM 的 JS globals（白名单）

`tB`（**W@628252**；当时作用域内）：

```js
tB = {
  String, Number, Math, Object: e => Object(e), Reflect: {}, Array, Promise,
  Uint8Array, queueMicrotask
};
nB = new Set(["length", "message", "call"]);        // 允许的 own props（并不等于都能用）
rB = new Set(["constructor", "caller", "callee", "arguments"]); // 直接 TypeError
```

`X_GLOBAL` 无论第二操作数真伪都只从 `tB` 取：`if (!t && !Object.hasOwn(tB,e)) throw ReferenceError(); return eB(tB,e);`。所以：

- **直接不可见**：`process`、`require`、`module`、`exports`、`Buffer`、`console`、`Date`、`JSON`、`Error`、`Function`、`eval`、`WebAssembly`、`setTimeout`/`setInterval`、`fetch`、`XMLHttpRequest`、`WebSocket`、`import()`、`localStorage`、Electron renderer/ipc 对象等。
- **特殊**：`Object` 是包装函数 `e=>Object(e)` 而不是全局 `Object` 构造器；`Reflect` 是空对象 `{}`。`Math`/`Promise`/`Array`/`String`/`Number`/`Uint8Array`/`queueMicrotask` 是真实内建/宿主函数。`queueMicrotask` 可以把 `X_WRAP` 的 VM 回调放到 microtask 队列。
- 这不是“JS 语言完整环境”：没有 JSON/Date/RegExp/Map/Set/Symbol/BigInt/Error 构造器（全局层面）；VM 自己实现了所需的 JS 语义子集（值 tag、数组、异常等）。

### 6.2 宿主对象访问规则（`eB`，**W@624776**）

```js
function eB(e, t) {
  let n = String(t);
  if (nB.has(n)) return e[n];                   // length / message / call：直接读（不走 own 检查，可读继承属性）
  if (rB.has(n)) throw TypeError();             // constructor / caller / callee / arguments：拒绝
  return Object.hasOwn(e, n) ? e[n] : undefined; // 其余仅 own property
}
```

- 普通读取**不遍历原型链**；`X_GET`/`X_METHOD` 均用 `eB`。
- `constructor/caller/callee/arguments` 被明确拒绝（即使 own）。
- `length/message/call` 被明确允许，且 `nB` 分支**绕过 own 检查**（例如函数继承来的 `call` 可被读到）；`message` 用于 Error.message 的读取/写入。
- **例外**：`X_IN` 使用原生 `e in t`，**会**沿原型链查找；`X_KEYS` 用 `Object.keys`（仅 own enumerable）。
- **未做能力最小化**：`tB` 暴露的是真实内建函数/构造器；`Object` 是箭头函数包装（无 `prototype`），但 `String`/`Array`/`Promise`/`Uint8Array` 等真实构造器带 `prototype`；`prototype`、`__proto__` 等不在 `rB`。`X_GET` 只约束 own 读取，但 VM 若能到达这些对象，可能访问其自有方法（例如 `Object.prototype` 的 own 方法）。本报告**没有**做逃逸验证，也不提供利用步骤；只是审计时应记录“白名单是名字过滤、不是能力隔离”。
- `eB` 的 own-only 策略能阻止最常见的 `constructor.constructor("return process")()` 链（因为 `constructor` 直接 TypeError），但不应视为经过证明的沙箱；`X_IN`/`X_TRY`/`X_BIND` 的边界尚未被动态验证。
- `hostAct` 对 wasm 的 rawA/rawB **没有**数量/范围检查就传入 `D(ptr,count)`/`U8.set`/`slice` 等；`Array.from({length:t})` 可被大 t 触发宿主分配。JS typed array 越界会抛（被 `hostAct` 捕获），但大分配/`X_BYTES` 等没有额外上限。这里依赖 wasm 由可信 server 密文提供；若 VM/密文有 bug，宿主 utility process 可被拖入内存压力。

### 6.3 Node / Electron / 网络能力

**直接能力：没有。**

- 没有 `process`、`require`、`module`、`Buffer`、`console` 等 Node 全局；没有 Electron/ipc 对象；`WebAssembly` 全局也没有（wasm 本身已在运行）。
- wasm import 只有 `hostAct/hostGrew/hostRaise`，全部是内存/值桥接；无 WASI、无 `sock_*`、无 fs/net 原生导入。
- `hostAct` 的 action 表里没有 socket/connect/http/exec/spawn；`X_CALL`/`X_METHOD` 只对已给宿主对象调用。没有可直接打开的 `fetch`/`WebSocket`。
- 因此这个 VM 本体**不能**直接建立非 HTTP 网络连接，也不能直接读任意文件或启动进程；它的直接宿主面就是 §3.3 那些对象与函数。

**间接路径（不能忽略）：**

1. **`ask`**：由 `uB` 提供的闭包直接调 native `o.umberFinchAsk(n,x,y)`；native addon 的完整行为未反编译，不能保证它纯本地/不联网/不访问硬件或其他系统状态。lead 初测无状态返回 `refused`，说明它有状态/资格条件；这是**未解明外部调用点**。若今后证明它触达网络/系统设备，其行为应在独立文章中评估。
2. **`wrap`**：不联网，但把程序选择的明文封给 server 的 X-Wing 公钥；这是**数据外带通道**（经 `uB` 返回值 → WR HTTPS POST）。它让 VM 可以把程序选定长度的数据用服务器公钥加密后送出（ct len = plaintext+16）；输出总长度不固定。
3. **`agree/pad/random`**：本地 P-256 ECDH/AES-CTR/随机；不联网，但提供通用密码学，可用于自构造协议消息。
4. **宿主对象逃逸**：如 §6.2 所述未验证；理论上若通过 `prototype`/`X_IN`/原生回调拿到更多宿主对象，可能越过白名单。无证据、未测试、不在本报告提供方法。
5. **返回值 / 原生 addon**：即使没有直接 socket，program 仍可通过 `wrap` + `ask` 与服务器间接通信（输出最终由 wrapper 的 HTTPS 发出）。所以“不能直接联网”≠“不能外传”；隐私上应按“可外传”评估。

### 6.4 反调试 / 反篡改观察

**加载器侧（W）**：

- 在 `Yde`/`uB` 的加载器路径中未见 `debugger`、`Function("debugger")`、`/devtools/` 检测、`performance.now` 计时、`process.debugPort`、调试寄存器等运行时检测；`Yde`/`uB` 只做 GCM 解密、wasm instantiate、运行。
- 静态保护：GCM tag 16 B 认证（无 AAD）；错误统一成 `locked`/`memory`；`hostAct` 未知 action 会抛 TypeError 并被捕获返回 1；`hostRaise` 直接抛空 Error；`X_FULL`/`X_NULL` 生成异常。
- 15 s `ask` deadline（`s=Date.now()+15e3`）是运行时间窗，可能与“及时完成检查”有关，但用途未知；不是调试检测。
- 没有对`WebAssembly.Module`/instance 的完整性哈希/签名检查；GCM 只保护密文，一旦解密，wasm 以普通模块运行，JS 堆中明文可见。W 自身不检测补丁/调试器/内存转储。
- `P()` 使用 null-prototype 导入对象，防原型污染；`eB` own-only + 危险属性拒绝；`Reflect:{}` 空对象；这些都是 sandbox-hardening，不是 anti-debug。
- 没有看到对解密后明文/key 的 `fill(0)`；只有 HPKE 辅助 `Yz` 在拼接后清零输入，`Qz.open` error 时清零输出（W@623900、624393 附近），与 Yde 的 grant key/明文无关。

**WR 侧（不属于 VM，但同一反欺诈链路）**：

- **d25（devtools/inspector）**：`[t.Q8t().allowDevTools, webContents.some(isDevToolsOpened), inspector.url()]` → 三位 `+!!` 拼成的字符串；`isDevToolsOpened` 在 **WR@2805**，`inspector` 在 **WR@718**。按 `S()`（WR@3462；x-list@3388）的定义，d25 属于 **`given`（x-list 字段）**，随 `w` 进 `app.given` → **VM**；它不进最终 POST `r` 的 facts 对象（除非 program 把它放进输出）。即：program 内部可以读到调试器状态；wrapper 并未在 devtools 打开时阻断发送。
- **d176/d177**：5 s 窗口的键盘/鼠标事件计数（仅当 server 在 `m.v` 请求这些字段且 `m.g` 存在时采集；WR@4763/4799、`A()` 附近）。它们通过 `...y` 手工并入 `app.given` → VM 能看到；是否用于行为判定由 program/server 决定。
- **x-list → VM**：`d10, d25, d28, d31, d130, d222, d224, d225, d226`（以及 x 列表里的 d223；无 provider 时不产出）在 `S().given` → `app.given` → VM（前提是 server 请求且采集成功）。**d130** 是 `t.xin` = `acn()` 的返回值，为 **TLS 证书链非公共根标记**：`$sn` 由 `certificate-error` 的 `isIssuedByKnownRoot` 更新，`acn()` 直接返回 `$sn`（main bundle `index.chunk-e1eazldm.js` 的 `ncn`/`icn`/`acn` 与 `exports.xin=acn`）。**d28**（非默认 userData）、**d222**（启动参数）、**d224**（版本）、**d225**（build age）、**d226**（main bundle start）因此进 VM。
- **非 x-list（`S().facts`）只进最终 POST `r`，不进 VM**：`d1..d9, d11..d13, d18..d24, d29, d40, d45, d46, d59, d68` 等（前提是 server 请求且采集成功）。特别地，**d40** = `t.zSn()?.isWindowsTokenElevated()`（提权；**不是 d130**）、**d68** = `cuIsRemoteSession()`、**d45/d46** = BIOS `SystemProductName`/`SystemManufacturer` 在此类，**不进 VM**；`V=JSON.stringify({...x,h:z,b:void 0})` 里的局部 `x` 就是这些 facts。
- **硬件签名**：WR 的 `Q()`（@5912 附近）调用 `hardwareKeyGetOrCreate("umber-finch")` / `hardwareKeySign("umber-finch", data)`，返回 `{n:"d39",s:2,p:SPKI(base64),g:signature(base64)}`；native addon 有 `hardwareKey`/CNG 相关字符串。`d39` 是单独路径：`U = B && c() ? [await Q(H)] : []`，`B = _.includes(1) && g.includes("d39")`（`g`=`m.v`，`_`=`m.u`）；结果放进最终 POST 的 `k:U` 数组，**不进入 `app.given`，也不在 `r` 的 facts 对象**。`ee()` 的 `umberFinchStep` challenge 分支额外要求 `B && m.g && _.includes(5)`。是否触发取决于 server 的 `m.v`/`m.u` 与 `m.g`；无法从本机无响应证明。
- **注意**：以上都属于 wrapper 的“采集/交给 VM 或上报”，不是加载器的阻断；client 在 devtools 打开时并不拒绝发送（d25 交给 VM；是否回传见 program）。真正是否因此受限，由 server 决定，客户端代码看不到。

**程序内部**：无明文，不能判断是否有更积极的反调试、反篡改、反 VM、反 hook 或内存加密。不要把“加载器未见”误写成“整个 umber-finch 没有”。这一区分是本报告的核心边界。

### 6.5 内存与清零

- `uB` 的 `t=Buffer.from(e.grant,"base64url")`、`n=t.subarray(0,32)` 在整个 `uB` 生命周期保留；没有 `fill(0)`。
- `Jde` 返回的新 Buffer 明文 `n` 在 `Yde` 生命周期保留；`WebAssembly.instantiate` 会复制/编译 wasm，`n` 仍可能留在堆直到 GC；没有显式 wipe。
- `Yde` 的 `d/f/p/m` host heap 保留程序运行期间的所有宿主对象/长字符串；没有清零。
- HPKE 的 `Yz`/`Qz` 有部分清零：`Yz` 在拼接后对输入分段 `fill(0)`；`Qz.open` 失败时清零中间输出；`Qz` 构造对非 view 输入复制后清零原 copy；`$z` 的 `open`（未调用）等。**不覆盖** grant key / container 明文。
- `dB.agree` 的 ECDH 对象无 `destroy()` 调用；返回 `Buffer.concat([generateKeys(), computeSecret(e)])` 后没有显式擦除临时私钥（依赖 GC）。`random`/`pad` 返回的字节由 VM 保存。
- 对隐私审计的含义：内存取证/同机高权限进程可读已解密 wasm 与 key；GCM 只保护静态文件与传输/存储，不保护运行期内存。未做内存抓取；不提供做法。

### 6.6 原生桥 `ask`（本报告不能把它当纯计算）

证据：

- `uB`：`o=rn()`（`@ant/claude-native` 的 `nn()` 加载；`rn` 失败会抛错，**禁止路径回退**，见 W@26800–27600）。`ask:(e,t)=>{ if(Date.now()>s) throw Error(); return o.umberFinchAsk(n,e,t) }`；`s=Date.now()+15e3`。
- native addon 字符串：导出 `umberFinchAsk/Now/Step`（注册函数 `umber_finch_ask/now/step`）；`src\umber_finch\{mod,steps,win32}.rs`；附近可见 `NCryptOpenKey`、`NCryptExportKey`、`NCryptSignHash`、`Microsoft Platform Crypto Provider`、`src\hardware_key\win32.rs` 等。仅静态字符串，不能证明具体算法/流程。
- WR 用 `umberFinchNow` 做 `d177` 数组索引（WR@4939）；用 `umberFinchStep("umber-finch", Buffer.concat(n), e)` 参与 `ee()` 的 258/32 字节 challenge 流程（WR@6213）；`ee` 仅在 `B && m.g && _.includes(5)` 时执行，属于服务器要求的高保障分支。`umberFinchAsk` 在 WR 里**不被直接调用**，只通过 worker 的 `ask` 暴露给 VM。
- lead 初测：无状态调用 `umberFinchAsk` 返回 `refused`（未落盘复现）。
- 参数：`n` 是 **grant 前 32 B key Buffer**；后两个参数为字符串（VM 传入）。返回值原样交给 VM。

**结论**：`ask` 是 loader/VM 提供的一个**原生外部调用点**，其能力（是否读 TPM/CNG 硬件密钥、是否访问服务端、是否读系统状态、是否有状态/一次性限制、与 `umberFinchStep` 是否共享状态）未反编译定论。不能把它归类为“纯计算/纯本地无副作用”；在隐私与安全评估中应单独列为**未解明的外部调用**，并作为独立后续文章/任务。`wrap` 只是本地 HPKE，但通过返回值外带；`ask` 可能比 wrapper 已上报字段更广。本报告没有调用 native addon、没有穷举其输出、没有试探服务器。

### 6.7 加载器行为 vs program 行为（明确区分）

| 主题 | 加载器/包装层（已观察） | 内层 program（**未知**，无明文） |
|---|---|---|
| 加密容器 | 已完全说明（§2） | 不参与；由 server 生成 |
| 解密 key/算法 | `grant[0:32]`；AES-256-GCM 无 AAD | 不参与 |
| wasm 导入/值编码 | 已说明（§4） | 具体调用序列未知 |
| 全局对象 | `tB` 白名单；`eB` 限制 | 实际用到哪些未知 |
| Node/Electron/网络 | 无直接入口；有 `ask/wrap` 间接外部调用 | 是否/如何用 `ask/wrap/agree` 未知 |
| 反调试/反篡改 | 加载器未见；WR 采集 d25/d176/d177 等，d25 经 x-list `given` 进 VM、d176/d177 手工并入 VM | 是否/如何利用这些状态，内部反调试验证未知 |
| 内存清零 | key/明文未显式清零 | 未知 |
| 数据收集/上报 | WR 收集字段并 POST；worker 返回加密 blob | program 具体打包哪些挑战/事实未知 |
| 3 个 chunk | 首块 GCM 成功者被用；无平台选择 | 与 chunk 的对应关系未知 |

---

## 7. 离线解密评估

### 7.1 结论

**没有 grant 就不存在可行的离线解密路径**（在“只用现有文件/本地缓存，不暴力、不攻击服务器、不伪造响应”的约束下）。这不是“还没找到”，而是由代码的密钥流与数据可得性决定的。若只缺少 1p session，但仍能从合法渠道获得 grant，则后续静态分析是可行的；两者要分开。

### 7.2 证据链

1. **密钥只来自 grant**：`Jde(e,t)` 的 `t` 是 `Yde` 第二参；`Yde` 唯一调用点在 `uB`（W@629446），实参 `n = t.subarray(0,32)`（W@629304）；`t = Buffer.from(e.grant,"base64url")`。`uB` 只由 `X9.umberFinch` → `cB.runMachine` 调用（W@1234635/1234678）；`X9` 只由 WR 的 `t.Z1.request("umberFinch", …)` 调用；WR 的 `grant` 是 server 响应 `K.parse(await p.json()).g`（POST `device_check_token`）。没有第二条向 Jde 传 key 的路径，也没有默认 key。
2. **没有 KDF/口令/机器派生**：直接 `createDecipheriv("aes-256-gcm", t, ...)`；`t` 是 32 B 随机 grant 前缀（server 颁发）。没有 PBKDF、HKDF、DPAPI、TPM、机器 ID 或会话 cookie 派生代码。即使知道账号/设备/1p session 值，也不足以推出 grant key（无客户端公式）。
3. **没有本地密钥材料**：task-3 扫描 7,098 个文件 / 1.89 GB，`umber*`/`device_check_token`/`"grant"` 等只命中 lab 代码/报告，Claude 数据/日志 0 命中；没有 `umber-finch*` 配置/状态文件；Crashpad 无 dump；无旧 grant。WR 只持久化限流时间戳（`Y.store`）和 `d129` 分支的 safeStorage 随机密文（`w.store.a`，不是 d129 字段本身），均不是 grant；WR 从未把 `m.g` 写盘。
4. **密码学上无捷径**：AES-256-GCM 为 256-bit 随机 key；GCM tag 16 B，错误 key 只返回 undefined，没有部分明文/填充 oracle；没有已知 plaintext 可做 crib；3 块均需整块认证。尝试猜测 key 无意义；也不应做。
5. **3 块都不可区分**：原始文件无 magic/元数据；`inspect_container.py` 实测无 plaintext markers、熵 ~7.997；唯一选择逻辑是 GCM 认证，而无 key 无法做认证测试（除非垃圾 key 全失败，见 §7.5）。
6. **HPKE 输出也不可解**：`lB` 只有 `seal`/封装，公钥来自 server/grant；私钥不在本机。即使拿到 grant 并成功运行，拿到的输出仍是发给服务器的密文；客户端没有 `decap` 调用。默认 65 B P-256 的情况由 `agree` 生成客户端临时私钥，但 server 的对应私钥仍不在本地；同样解不开输出。
7. **native `ask` 不参与容器解密**：`umberFinchAsk` 只在 program 运行后经 `ask` 被调用；`Yde` 在 program 存在前就要求 GCM 解密成功。即使 addon 内有硬件状态/密钥，也不在 `Jde` 调用链上；不能作为 grant 替代。`ask` 在无状态返回 `refused` 也印证它需要状态/资格，而不是可用作离线 key 预言机。
8. **1p session 只是获取 grant 的前置条件，不是解密算法的输入**：WR 门控 `c()` 要求 `MOn().type==="1p"`、账号/org 匹配、`Con("4002574122")`、`Pin()`、`!bIt()`、`!telemetry.disableEssential`，并在 POST 前 `te()` 校验成员关系 `hipaa=="not_regulated" && !customerKey`；这些只影响**能不能收到 grant**。如果用户经正常授权流程取得 grant，worker 侧只需要 `{file, grant, next, challenge, app}`；1p session 本身不需要传给 `Yde`/`Jde`。
9. **没有替代路径**：已搜索 `Yde(` 仅 W@625127（定义）与 W@629446（uB）；`Jde(` 仅 W@624912（定义）与 W@625201（Yde）；`runMachine(` 仅定义与 X9 调用。没有测试/调试导出、没有 fallback key、没有弱算法。

### 7.3 最小输入

| 目标 | 最小输入 | 说明 |
|---|---|---|
| 仅验证/解开 container | **grant 解码后的前 32 B**（一个合法的 AES-256 key） | 直接交给重放的 `Jde`/`unlock_with_grant`；不需要 1p session（但正常获取 grant 需要） |
| 用真实 `uB` 跑通入口 | 完整 grant（至少 98 B，实际含 args）、`file`、`challenge`，可选 `next`，`app`（system/pid/given）；native addon 与 15s 内可用的 `ask` 状态 | program 会读取这 6 个实参；缺字段可能抛错（未知）；`wrap` 还需有效 1216 B X-Wing 公钥（`next`） |
| 验证输出 | 还需要 program 真正执行完毕 + `wrap` 等；且只能得到加密 blob | 解 HPKE 需 server 私钥/硬件私钥；客户端没有 |
| 静态识别 chunk/cohort | 多个不同 cohort 的合法 grant 分别尝试 | 才能判断是 key-scoped 还是同 key dead fallback |

- 注意：即使只拿到 `grant[0:32]`，`Yde` 仍会在解析 descriptor 时使用 `file`；`unlock_with_grant.mjs` 支持只给 grant 头部并尝试所有块。若只给 32 B key，`uB` 后续无法给 program 完整实参，但静态解包足够。
- program 是否需要 1p session 态？worker 侧不检查 session；但 `ask` native 可能需要有效状态；无状态会 refused（lead）。这影响“跑通 uB”，不影响“解 container”。 

### 7.4 拿到合法 grant 后的下一步（离线、静态优先）

1. **不要在报告/日志/git 中放 grant**；保存在 `lab/exp/umber-finch/grant.txt`（或权限受限的本地路径），报告只保留 SHA-256/长度。
2. 用本报告的 `vm-tmp/unlock_with_grant.mjs`（或等价重放）：
   ```powershell
   $node = 'C:\Users\Administrator\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
   & $node lab/exp/umber-finch/technical/vm-tmp/unlock_with_grant.mjs `
       --grant-file lab/exp/umber-finch/grant.txt `
       --out lab/exp/umber-finch/technical/vm-tmp/unlocked
   ```
   它会：逐块 AES-GCM 试认证；打印哪些块通过；取第一块写 `container.plain.bin`、`descriptor.json`、`program.wasm`、`summary.json`；用 `WebAssembly.Module` 静态列出 imports/exports（**不调用任何 export**）。
3. **读 `descriptor.json`**：记录 `c` 全部 key→数字、`n` 全部 key→字符串；把 `c.X_*` 数值映射回 §4.5 action 表；检查 `A/B/C/OUT/STAGE` 地址与 wasm 内存布局；确认是否有未用字段/其他 descriptor key。
4. **静态反汇编 `program.wasm`**：若本机有 `wasm2wat`/`wasm-objdump`/`wasm-decompile` 可直接用；否则用 Node `WebAssembly.Module.imports/exports` + 自写 section parser/字节码阅读；先看 import 绑定是否只 3 个、导出是否 9 个、自定义 section/name 是否留符号。在 no-network 的只读环境分析，不要把模块跑在真实 profile。
5. **对比 chunk**：若同一 grant 只有一块通过 → 记录 index；若多块通过，比较明文 hash/descriptor/wasm；用多个 cohort grant 推断 §2.5 的未知。**不要**用伪造 key/响应去试。
6. **若要在隔离环境动态确认 ABI**：仅在**无网络、无真实凭据、无生产账号**的隔离副本里，用 stub 的 `app/env/ask/wrap`（返回值记录到本地）并记录 `hostAct` 调用；这属于执行反欺诈 program，须另行授权，且涉及 notice 中的 defense-evasion 边界；本报告不提供完整 runner，也不建议在真实账号/生产 endpoint 上做。静态分析足以回答大部分 ABI 问题。
7. **不要**把 `grant`/输出给第三方，不要在真实客户端上 hook/调试；若目标是隐私披露，优先从 wrapper 的字段与数据流（task-1）和这里的结构做事实陈述，而不是运行 program。

### 7.5 本报告实际执行的“try”证据

在本机无 grant 的前提下，做了不涉及猜测/攻击的验证：

| 动作 | 结果 | 产物 |
|---|---|---|
| 解析容器结构/熵/标记 | 3 块连续、EOF 精确、无明文标记；`L` 与明文长度假设自洽 | `vm-tmp/container-facts.json` |
| 用合成 key/明文测试 `unlock_with_grant.mjs` | **PASS**：合成文件 chunk0 错 key、chunk1 对 key、chunk2 错 key → 正确选出 chunk1，正确拆 `H/JSON/wasm`、编译列出 wasm imports/exports | `vm-tmp/unlock-selftest.txt`、`vm-tmp/selftest/` |
| 用非 grant dummy key 对真实文件试解锁 | `locked: none of 3 chunks authenticated`，exit 2；无 fallback/default key | 当前会话输出（未保留二进制日志） |
| 反编译前探测 BR wasm | `public_key()`→1；1216 B 有效 pk 后 `encapsulate()`→1；enc 1120 + shared 32；随机 pk 返回 0 | `vm-tmp/br-probe.txt`、`probe_br*.js`、`BR-embedded.wasm` |
| 调 native `umberFinchAsk` | **未做**（无状态时按 lead 初测返回 refused；避免不必要副作用/网络） | — |
| 密钥猜测/暴力/服务器请求/伪造 | **未做** | — |

这些不能“证明不存在任何未发现的旁路”（那需要完整 server/密钥管理系统），但足以证明**加载器提供的所有路径都要求 grant key**；并且本地没有可用的 grant/明文（task-3 的 7,098 文件扫描与 1p 状态检查）。

### 7.6 为什么不能“直接用本机 1p session 或 native key 离线解”

- 本机 1p session 已服务端失效并登出（task-3），且即使有效，client 也没有用 session 派生 key 的代码。
- native addon 的 `umberFinchStep/Ask` 可能持有硬件密钥/状态，但不在 `Jde` 调用链；`Jde` 只接受显式传入的 32 B grant key。
- HPKE X-Wing 的 recipient 私钥不落地：`next` 是公钥；`w.seal` 只需公钥；`decap` 仅 wasm 导出，JS 侧不调用。
- 所以“离线解密”的边界是数学的：除非拿到 grant（或 server 私钥/明文产物），否则无法恢复 container。未发现“只靠文件/本地缓存”的路径。

---

## 8. 未解问题 / 后续

> **2026-12-25 补记**：已与 macOS 19.39161.7 对比，两个平台的 `umber-finch.bin` 完全相同，但 3 个 chunk 的角色仍未知，见[两个平台的差异](../../../../docs/device-check-umber-finch-conclusions.md#两个平台的差异)。下文保留当时的记录。

1. **3 个 chunk 的角色**：是否 key-scoped 变体、平台/架构、流程/灰度、或 dead fallback。需要合法 grant（最好多个）才能验证。
2. **descriptor 数值与 program 行为**：需明文。哪些 action 被调用；`ask` 被传什么字符串；`wrap` 的 plaintext/info 是什么；`c[0:2]` 的含义；`c[2:]` 的内容。
3. **`ask` 原生实现**：完整反编译 `claude-native-binding.node` 的 `umber_finch` 模块（`src\umber_finch\{mod,steps,win32}.rs`、`hardware_key`、CNG/TPM）才可定论其读写/联网/状态能力；本报告仅列出字符串与调用约定。
4. **原生 `umberFinchStep` 与 `ask` 是否共享状态**：WR 的 `ee()` 只在服务器要求时调用 step；ask 仅 VM；两者关系未知。
5. **`next` 的 marker 语义**：`r[0]` 是版本/算法号还是其他；为何默认只查 `grant[33]===4`；`next` marker 是否也需某值。
6. **2 字节头**：是否固定、是否标识 chunk/版本/长度；客户端不解释。
7. **反调试/反篡改的内部实现**：加载器未见；program 内部未知；`ask` native 是否含检测未知。
8. **HPKE recipient 私钥归属/轮换**：`next` 由 server 下发，私钥显然在服务端/硬件；`grant` 是否一次性、有效期多久、是否与 chunk 绑定，需 server 侧信息（不在本报告静态范围）。
9. **`grant[98:]` 的语义**：它作为 hex 组数组传给 program；用途未知，可能与额外分片/派生/选择有关。文档没有可引用说明。
10. **为什么 X-Wing 与默认 P-256 两套**：默认路径可能用于旧版/无 next；next 可能升级到后量子混合。仅推断；无 server 样本无法确认。

---

## 9. 复现、偏移索引与文件清单

### 9.1 复现命令（Windows 本机已执行）

```powershell
$node = 'C:\Users\Administrator\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
$py   = 'C:\Users\Administrator\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'

# 容器结构
& $py lab/exp/umber-finch/technical/vm-tmp/inspect_container.py

# 抽出 BR wasm / 检查 metadata
& $py lab/exp/umber-finch/technical/vm-tmp/extract_br.py
& $node lab/exp/umber-finch/technical/vm-tmp/probe_br3.js

# 离线解锁器自检（合成 key，不接触真实 grant）
& $node lab/exp/umber-finch/technical/vm-tmp/unlock_with_grant.mjs --selftest

# 真实文件（需自己合法取得的 grant；不要提交到 git/报告）
& $node lab/exp/umber-finch/technical/vm-tmp/unlock_with_grant.mjs `
    --grant-file lab/exp/umber-finch/grant.txt `
    --out lab/exp/umber-finch/technical/vm-tmp/unlocked
```

环境：Node `v24.22.3`（非依赖包，内置 `crypto`/`WebAssembly`）；Python 3（自带 `hashlib/struct/json/base64`）。脚本不依赖第三方密码学库。

### 9.2 关键偏移表

**W = `lab/unpacked/app/.vite/build/heavy-work-worker/heavyWorkWorker.js`**

| 偏移 | 符号/内容 |
|---:|---|
| 27061 | `function rn()`（原生 addon 加载；附近 W@26800–27600） |
| 550300–553250 | X-Wing wasm KEM 桥接：`Ade`、`Dde`、`jde`（@553136）、`BR` 数据 URL（@553449） |
| 553449 | `BR="data:application/wasm;base64,…"`（41,057 B wasm，sha256 见 §1.1） |
| 612506 / 614649 / 620483 | KDF 基类 `lz` / AEAD 基类 `hz`、`$z` / HPKE suite 基类 `Wz` |
| 623707 / 623729 | `Gz`（HPKE suite 空子类）/ `Kz`（HKDF-SHA256 子类） |
| 623900 / 624393 | `Yz` 拼接清零 / `Qz.open` 错误清零（HPKE 辅助） |
| 624776 | `eB`（own-property / 黑名单安全读取） |
| 624903 | `Jde`（AES-256-GCM 单块解密） |
| 625112 | `Yde`（块循环 + descriptor + VM + 入口） |
| 625660 起 | `w` / `S` / `C` / `T` / `E` / `D` / `O` 等值编解码（`w`@625660、`O`@626537、`k`@626635） |
| 628209 | `Yde` 的 `return k(I,0)}`（结束） |
| 628252 / 628347 / 628387 | `tB` 全局白名单 / `nB` 允许的 own props / `rB` 拒绝属性 |
| 628503 | 抗欺诈 notice `oB` 文本（与 WR@4198 的 `D` 相同） |
| 628934 | `cB=e.r({runMachine:()=>uB})` |
| 628962 | `lB`（X-Wing HPKE 封装；`BR` 编译 + `Gz`） |
| 629244 | `uB`（grant 拆分、ask/wrap env、拼接返回值） |
| 629785 | `dB`（`agree`/`pad`/`random`；`fB` 模块初始化） |
| 1234635 / 1234678 | `X9` 服务表 / `X9.umberFinch` → `runMachine(t)` |
| 1244728 | W 文件长度 |

**WR = `lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js`**

| 偏移 | 符号/内容 |
|---:|---|
| 718 | `inspector` require（d25 来源之一） |
| 752 / 767 / 3855 / 5653 | `umber-finch-2` / `configFileMode:384` / `umber-finch-3` / `name:"umber-finch"` |
| 2805 | `isDevToolsOpened`（d25） |
| 3964 | `function E()`（d129 分支的 safeStorage 随机密文；返回 status/hex/存盘闭包） |
| 4198 | `var D="Anti-fraud code ..."`（notice） |
| 4763 / 4799 | `d176` / `d177`（5 s 输入事件计数） |
| 5203 / 5221 | `G=/^[\w-]{1623}$/` / `K=t.fkn({c,v,u,m,g,k}).transform(...)` |
| 5912 | `function Q()` hardwareKey 签名 |
| 6168 | `async function ee()`（umberFinchStep challenge 流程） |
| 6743 | `async function $()`（worker 调用/错误 q 映射） |
| 7121 | `async function te()`（/api/account + org membership 校验） |
| 7404 | `async function ne()`（门控/发送主体） |
| 8002 | `/device_check_token` POST |
| 9216 | `function re()` / `sendUmberFinch=re`（@9351） |
| 9444 | WR 文件长度 |

### 9.3 `vm-tmp/` 产物

| 文件 | 说明 |
|---|---|
| `inspect_container.py` | 只读结构扫描；输出 `container-facts.json` |
| `container-facts.json` | 3 chunk 的偏移/长度/nonce/tag/明文长度/熵/无明文标记/尺寸换算 |
| `extract_br.py` | 从 W 抽 `BR` 数据 URL → `BR-embedded.wasm` |
| `BR-embedded.wasm` | 嵌入 X-Wing KEM wasm（41,057 B；导出 memory/io/encapsulate/decapsulate/public_key） |
| `probe_br.js`, `probe_br2.js`, `probe_br3.js` | KEM 公钥/封装探测（只读、本地、无网络） |
| `br-probe.txt` | `probe_br3` 输出证据 |
| `unlock_with_grant.mjs` | 离线静态解锁/抽取工具（需合法 grant；不执行 program；不联网） |
| `unlock-selftest.txt` | 合成 3-chunk selftest 通过记录 |
| `selftest/` | selftest 合成文件与抽取产物（非真实明文） |
| `worker-624700-631100.txt` / `.wrap.txt` | `Jde/Yde/lB/uB/dB/notice` 原文切片 |
| `worker-550300-553250.wrap.txt` | X-Wing/HPKE 桥接原文 |
| `worker-619500-623700.wrap.txt` | HPKE Base 模式/密钥调度原文 |
| `worker-612400-614900.wrap.txt` | HKDF/`$z` AEAD 原文 |
| `worker-552900-553700.wrap.txt` | `jde` / `BR` 边界 |
| `worker-1234400-1234950.wrap.txt` | `X9.umberFinch` 映射 |
| `main-sendUmberFinch-context.wrap.txt` | main bundle 调用 `sendUmberFinch` 上下文（Uku/Ahn） |
| `wrapper-raw.wrap.txt` | WR 原样换行（含 `G` 正则、K schema、D、E、Q、ee、$、ne） |
| `wrapper_offsets.js` / `offsets.js` / `key_offsets*.js` / `verify_d130.js` | 偏移/字段定义核对脚本 |

> 说明：`vm-tmp/` 中的 `BR-embedded.wasm` 与 `selftest/` 是静态/合成分析材料，不含 grant 或真实明文。`unlocked/` 只有在提供合法 grant 后才会生成；当前不存在。

### 9.4 可公开程度提示（给 task-4/review）

- 可具体公开：容器密码学参数、VM 白名单/宿主桥接的一般描述、`ask/wrap` 的存在与生态位、wrapper 收集类别与触发；这些属于隐私透明度/安全审计事实。
- 需谨慎/只写大类：`ask` 的具体硬件/服务器交互细节（尚未知）、任何可能被用于伪造/绕过的 action 组合、dNN 的逐项清单（task-1 会按文档要求处理）。
- 本报告不修改 docs；公开文本由 task-4 按 `docs/desktop-privacy-guide.md` 与 `docs/claude-desktop-risk-control.md` 的边界决定。
