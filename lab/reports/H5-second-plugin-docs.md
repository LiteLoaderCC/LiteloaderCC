# H5 总结：hello-world 插件与插件开发文档

插件和文档已写完并逐个回读确认，但**尚未在应用中运行**。我没有执行命令的工具，下面的日志是按代码推断的，需要重启应用后核对。

## 写入的文件

均为新文件，没有修改现有代码。

| 文件 | 内容 |
| --- | --- |
| `plugins/hello-world/plugin.json` | 清单，字段与任务要求一致 |
| `plugins/hello-world/main.cjs` | `greet` RPC（:6），`onReady` 日志和 `hello-world:ready` 事件（:13-16） |
| `plugins/hello-world/renderer.js` | 调用 `greet`（:32）和 `getPlugins`（:36），左下角蓝色徽标（:9-27），`DOMContentLoaded` 兜底（:41） |
| `resources/app/plugin-host/README.md` | 中文开发文档，共 8 节，内容依据 `main.cjs` 和 `runtime-preload.cjs` |

徽标使用纯英文 `Hello World plugin loaded`。另外多加了一条 `hello-world badge added` 日志，方便不看界面也能确认徽标已插入。

## 预期日志

重启应用后查看 `plugins/plugin-host.log`（省略时间戳和 `[plugin-host]` 前缀）。

启动阶段：
```
discovered 2 plugin(s)
[hello-world] hello-world main loaded
plugin hello-world: name=Hello World version=1.0.0 main=main.cjs renderer=renderer.js loaded=true rpc=[greet]
loaded 2/2 plugin(s)
[hello-world] hello-world ready
```

主窗口和 `claude.ai/login` 各出现一组，异步日志的顺序可能不同：
```
preload log: sender=N hello-world renderer starting at <href>
rpc plugin.invoke hello-world.greet sender=N ok 0ms
rpc getPlugins sender=N ok 0ms
preload log: sender=N renderer plugin executed: hello-world
preload log: sender=N hello-world greet result {"ok":true,"greeting":"Hello, plugin host!","plugin":"hello-world","ts":...}
preload log: sender=N hello-world sees plugins: demo-plugin,hello-world
preload log: sender=N hello-world badge added
```

demo-plugin 的 ping 结果中，`plugins` 应从 1 变为 2。

## 风险

1. **网页可以调用插件 RPC（最重要）**：`runtime-preload.cjs:45` 把 `claudePlugins` 暴露给页面主世界，而 `main.cjs:334` 和 `main.cjs:391` 不校验调用来源。因此 `claude.ai` 页面里的任何脚本都能调用所有插件的 RPC。现有两个示例只返回简单数据，影响很小；但在加入有文件或命令能力的插件之前，建议先校验 `event.senderFrame` 的来源，或不再向主世界暴露 `invoke`。
2. **ready 事件目前没有接收者**：没有插件监听 `hello-world:ready`，所以 `ctx.emit` 会返回 `false`，也不会产生日志（`main.cjs:288`）。这是正常现象，但插件间事件仍未得到实测。
3. **徽标可能遮挡界面或消失**：它固定在左下角，可能盖住侧边栏底部的控件；页面重绘 `body` 时也可能被移除，目前不会自动恢复。
4. **日志持续增长**：`plugin-host.log` 没有轮转，每个插件在每次页面加载时都会增加若干行。
