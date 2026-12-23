# H2 主进程插件宿主核心

代码已写完，但**未运行**：我没有执行命令的工具，只做了静态核对。

**宿主目前还不会启动**：我读取的 `resources/app/plugin-loader.cjs` 没有调用 `init`，且该文件不在我的可写范围内。需要在第 48 行 `require('./.vite/build/launcher.js')` 之前加入：

```js
try { global.__CLAUDE_PLUGIN_HOST__ = require('./plugin-host/main.cjs').init(); }
catch (e) { log('plugin host failed: ' + e.message); }
```

这会替换第 20-28 行的占位 host，它的 `register`/`proof` 方法在新 host 上不存在。如仍有代码使用，请改用其他全局变量名。

## 文件与接口
- 写入：`resources/app/plugin-host/main.cjs`（434 行）。没有创建演示插件，`plugins/` 目录会在首次启动时自动创建。
- 导出：`{ init }`（main.cjs:433）。`init({ pluginHome?, logFile? })` 同步返回 host，重复调用返回同一实例，后续参数会被忽略。

## 关键设计点
- **异常隔离**：electron、IPC、生命周期、插件加载分阶段捕获异常（:112、:132）。插件回调的同步异常和 Promise 拒绝都会记日志（:121）。
- **启动时机**：ready 监听先于 launcher 注册（:151），以便在应用创建窗口前注册 preload。default session 和 `session-created` 共用 `installForSession`（:165），并用 WeakSet 去重。
- **插件加载**：校验 id、跳过重复 id、按 id 排序（:192）。`main` 和 `renderer` 路径不能超出插件目录（:79）。
- **RPC**：未知方法、未找到插件或处理器、处理器抛错，都会返回带说明的 Error（:371、:391）。日志只记方法名、sender、耗时和错误，不主动记录参数。
- **同步 IPC**：`get-renderer-scripts` 总会设置 `returnValue`，避免渲染进程卡住（:359）。

## 与 preload 的核对
`runtime-preload.cjs` 不是我写的，它在我写入期间出现。已回读：4 个通道名、`plugin.invoke` 参数和脚本数组格式都与 main.cjs 一致。

## 需要你确认的行为
- 指定了 `main` 但文件不存在时，记为加载失败；只有 `renderer` 的插件算已加载。
- `ping.plugins` 是发现的插件数，包含加载失败的。
- 异步入口不会被等待，先记为已加载；若之后失败，再改为未加载并清空其 RPC。
- 主进程入口加载失败的插件，其 `renderer` 脚本仍会下发；失败前注册的 onReady 和事件监听也不会撤销。

## 风险
- **RPC 没有来源校验**：preload 会把 `claudePlugins` 暴露给每个主框架页面（runtime-preload.cjs:43-45），所以窗口中加载的任何网页都能调用插件 RPC。如果插件提供文件或命令能力，应先按 `event.senderFrame` 的 origin 加白名单。
- **插件没有沙箱**：主进程插件拥有完整的 Node 权限，同步死循环或 `process.exit` 无法拦截。
- **日志可能含敏感信息**：按要求记录完整 href，其中可能有 URL 参数；日志也没有轮转。

## 建议验证
接入后重启，检查 `plugins/plugin-host.log` 是否依次出现 `boot`、`discovered`、`loaded`、`app ready`、`preload registered`、`preload ready`，再从渲染层调用 `claudePlugins.ping()`。
