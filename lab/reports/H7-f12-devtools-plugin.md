# H7 devtools-plugin 总结

**状态：插件已写好，但现有宿主还不会加载它，F12 目前不会生效。** 我只有读写文件的工具，没有运行过代码，以下行为均未实测。

## 需要处理：启用插件
`plugin-host/main.cjs:203` 的 `discover()` 只扫描 `pluginHome`，应用内也没有代码引用 `builtin-plugins`。任务没有要求改宿主，所以我没有动 `main.cjs`。两种启用方式：
- **立即可用**：把 `devtools-plugin` 目录复制或 junction 到 `W:/data/ctf-work/runtime/claude/plugins/devtools-plugin`，然后重启。宿主支持 junction（`main.cjs:207`）。
- **正式集成**：让 `discover()` 同时扫描 `path.join(__dirname, 'builtin-plugins')`，并确定 id 重复时谁优先。

## 写入的文件
均位于 `resources/app/plugin-host/builtin-plugins/devtools-plugin/`：
- `plugin.json`：按给定内容，无 renderer 字段
- `main.cjs`：插件实现
- `README.md`：启用方法与使用说明

## 设计
- **捕获按键**：在主进程监听每个 webContents 的 `before-input-event`，不依赖页面脚本。支持 F12 和 Ctrl/Cmd+Shift+I，忽略长按重复。
- **绑定**：`web-contents-created` 负责新建对象，`onReady` 兜底已有对象，`WeakSet` 防止重复绑定。已销毁对象和 DevTools 自身会跳过。
- **切换**：已打开则关闭，否则以 `detach` 模式打开，约 300ms 后记录实际状态。
- **RPC `toggle-focused`**：优先使用当前焦点对象，没有可用焦点时取第一个可用对象。

与需求的两处小差异：
- RPC 对焦点对象也会排除 DevTools，避免给 DevTools 再开 DevTools。
- 日志中的 `reason` 为 `F12`、`Ctrl+Shift+I`、`Cmd+Shift+I` 或 `rpc`。

## 预期日志
位于 `<pluginHome>/plugin-host.log`，每行另有时间戳和 `[plugin-host]` 前缀：
```
[devtools-plugin] watching wc=1 type=window url=(empty)
[devtools-plugin] devtools-plugin ready: press F12 for a detached console
[devtools-plugin] opened detached devtools for wc=1 via F12 isOpened=true url=https://...
[devtools-plugin] closed devtools for wc=1 via F12
```
新建对象通常尚未导航，所以 `watching` 行的 url 多半是 `(empty)`。

## 风险与限制
- **`devTools:false` 的窗口打不开**：日志仍写 `opened ...`，但 `isOpened=false`，应以 `isOpened` 为准。应用中确有这类窗口和视图，例如 `.vite/build/index.chunk-emlxc5i1.js:1`、`index.chunk-fjdme7xl.js:1`、`index.chunk-igdf5r2h.js:1`、`index.chunk-ksx5tilt.js:1`。
- **焦点在 DevTools 窗口内时 F12 不会关闭它**：需回到原窗口再按，或直接关闭 DevTools。
- **多视图窗口**：打开的是当前接收键盘输入的那个视图的 DevTools，不一定是主页面。
- **快捷键冲突**：命中后会 `preventDefault()`，页面和菜单收不到这两组按键。
- **RPC 的 `opened` 可能滞后**：DevTools 异步打开，刚打开时可能返回 `false`，以延迟日志为准。
- **安全**：DevTools 可查看页面数据并执行脚本，`toggle-focused` 也可经宿主 RPC 通道由渲染端触发。建议只在测试副本中启用。

## 建议验证
1. 启用后重启，确认日志有 `plugin devtools-plugin: ... loaded=true rpc=[toggle-focused]`。
2. 在主窗口按 F12，应弹出独立窗口且 `isOpened=true`；回到主窗口再按一次应关闭。
3. 用 Ctrl+Shift+I 重复一次，确认每次按键只触发一次切换。
