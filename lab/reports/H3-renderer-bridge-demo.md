# H3 渲染层桥接 + 演示插件：总结

**状态：** 4 个文件已写完，并回读核对了内容。我没有命令执行权限，所以没有跑语法检查，也没有在 Electron 里实测。

## 已写文件
- `resources/app/plugin-host/runtime-preload.cjs`
  - api 定义在 :31-37，主世界暴露在 :43-49，ready 消息在 :51-54，拉取并 eval 插件脚本在 :56-71。
- `plugins/demo-plugin/plugin.json`：清单字段与要求一致。
- `plugins/demo-plugin/main.cjs`：`hello` 在 :6，`echo` 在 :13，`onReady` 在 :15。
- `plugins/demo-plugin/renderer.js`：ping 在 :10，hello 调用在 :14，徽标在 :18-43。

## 目前还跑不起来：依赖 H2
- 我开始时 `plugin-host/` 和 `plugins/` 都不存在，因此 H2 契约只按任务描述实现，没有对照过 H2 代码。
- `plugin-loader.cjs:19-48` 目前只有 stub，没有加载 `plugin-host/`，也没有注册 preload。

H2 需要提供：
1. 把 `runtime-preload.cjs` 注册为 preload。
2. `ipcMain.handle('claude-plugin-host:rpc', (event, op, payload))`，op 为 `ping`、`getPlugins`、`plugin.invoke`。
3. `ipcMain.on` 监听 `claude-plugin-host:preload-log` 和 `claude-plugin-host:preload-ready`。
4. `ipcMain.on('claude-plugin-host:get-renderer-scripts')`，同步设置 `event.returnValue = [{ pluginId, code }]`。必须在首个窗口创建前注册，出错时也要返回 `[]`，否则可能卡住渲染进程。
5. ctx 提供 `log`、`rpc.handle`、`onReady`。app 已经 ready 时，`onReady` 也应触发回调。

## 预期日志（plugin-host.log，前缀由 H2 决定）
```
demo plugin main loaded
demo plugin received app-ready
demo renderer starting at <href>
renderer plugin executed: demo-plugin
demo renderer host ping ok {...}
demo renderer hello result {"ok":true,"message":"hello renderer from demo-plugin",...}
demo renderer badge added
```
各行顺序可能不同；每个主框架加载时都会重复渲染层的几行。hello 结果的形状取决于 H2 是否再包一层。

## 与规格的差异
- `require('electron')`（runtime-preload.cjs:5）在 try/catch 之外：它失败时没有 ipcRenderer 可用来上报，异常会抛给 Electron。
- `exposeInMainWorld` 有单独的 try/catch，暴露失败不影响后续插件执行。
- 脚本列表不是数组时，记录一条 `preload error`。
- 演示插件多了 `badge added` / `badge failed` 日志，并防止重复添加徽标。

## 风险
- **安全：** 主世界暴露了 `claudePlugins`，顶层页面的任何脚本（包括远程页面和 XSS）都能调用全部插件 RPC。建议 H2 按 `event.senderFrame` 校验来源，并限制可调用的方法。演示插件只返回问候、回显和 pid，但将来有文件或命令能力的插件会放大此风险。
- **eval 与 CSP（未验证）：** 若隔离世界的 eval 受 CSP 限制，日志会出现 `renderer plugin failed: demo-plugin ...`。备选方案是由主进程调用 `webFrameMain` / `webContents` 的隔离世界执行接口。
- **contextIsolation 关闭时：** `exposeInMainWorld` 会抛错并被记录；此时 preload 与页面共用全局，`globalThis.claudePlugins` 仍可用。
- **徽标：** 页面框架若重建 body，徽标可能消失，目前不会自动补回。

## 验证步骤
H2 接入后重启实例，先查日志中是否有 `renderer plugin executed: demo-plugin` 和 `demo renderer hello result`，再看窗口右下角徽标。最后在 DevTools 主世界执行 `await claudePlugins.invoke('demo-plugin','echo',123)`，预期得到 `{echo:123}`（或 H2 包装后的同等结果）。
