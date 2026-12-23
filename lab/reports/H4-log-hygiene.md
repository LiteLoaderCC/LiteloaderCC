# H4 日志卫生与协议边界收紧

两个文件已修改，并完整回读确认。**没有运行验证**：我这里不能执行命令，需要重启测试副本实测。

## 改动点

**plugin-host/main.cjs**
- `main.cjs:22-23`：新增上限常量 `MAX_PRELOAD_LOG = 800`、`MAX_HREF_LOG = 200`。
- `main.cjs:65-69`：新增 `shortText(value, max)`。它沿用 `remoteText` 的换行转义，超长时以 `…` 结尾，总长（含 `…`）不超过 max。
- `main.cjs:357-362`：preload-ready 仅在 `info.isMainFrame === true` 时写日志，href 最长 200 字符；其他情况直接忽略。
- `main.cjs:364-366`：preloadLog 的消息正文最长 800 字符，不含时间戳和 sender 前缀。

**plugin-host/runtime-preload.cjs**
- `runtime-preload.cjs:26-71`：逻辑移入 `main()`，以便提前 return。
- `runtime-preload.cjs:32`：非主框架立即返回，不发 preload-ready、不暴露 API、不取脚本。
- `runtime-preload.cjs:34-37`：主框架先发送 preload-ready，再暴露 API、取脚本并执行。
- `runtime-preload.cjs:73-77`：`main()` 的异常统一经 `LOG_CHANNEL` 上报，不抛给 Electron。

## 未改动项
- 通道名、`init()`、插件 ctx、RPC 方法与返回结构、preload 注册方式、`HOST_VERSION`。
- 间接 eval 方案（`runtime-preload.cjs:65`）。
- `globalThis.claudePlugins = api`（`:48`）和 `exposeInMainWorld('claudePlugins', api)`（`:52`）。
- `plugins/` 目录，包括已有的 `plugin-host.log`；旧的超长日志行仍在。

## 行为变化
- 子框架的隔离世界里不再有 `globalThis.claudePlugins`（原来有）。demo-plugin 的 renderer 脚本只在主框架执行，不受影响。
- 如果 preload-ready 发送失败，API 暴露也会被跳过；原来是先暴露再发送。

## 风险
1. **边界只在渲染侧**：主进程的 RPC 和取脚本通道不校验 `event.senderFrame`，`isMainFrame` 也是渲染侧自报的。
2. **任意主框架页面都能拿到 API**：包括 https://claude.ai/login 等远程页面，页面脚本可以调用已注册的插件 RPC。插件若注册敏感方法，建议在主进程按来源做白名单。
3. **href 只截断、不脱敏**：前 200 字符里仍可能有查询参数，例如登录回调的 code 或 token。建议后续只记录 origin + pathname。
4. **RPC 日志未收紧**：方法名等字段仍是每个最长 4000 字符，错误堆栈不限长；日志文件也没有轮转。

## 建议实测
1. 重启后打开含 hCaptcha 的登录页，确认 `preload ready` 只有主框架记录，且 href 不超过 200 字符。
2. 确认日志中仍有 `renderer plugin executed: demo-plugin`，徽标正常显示。
3. 确认 ping 和 plugin.invoke 返回正常。
