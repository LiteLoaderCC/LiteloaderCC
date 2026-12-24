# devtools-plugin

在 Claude 窗口中按 F12（或 Ctrl/Cmd+Shift+I）打开独立的 DevTools 窗口，再按一次关闭。

## 启用

安装器每次开启注入时会把本目录复制到 `<pluginHome>/devtools-plugin`，重启 Claude 后生效。

## 说明

- 快捷键在主进程通过 `before-input-event` 捕获，与页面的 contextIsolation/sandbox 无关。
- 快捷键作用于当前接收键盘输入的 webContents。焦点在 DevTools 窗口内时不触发，请回到原窗口再按，或直接关闭 DevTools。
- 在 Claude 设置窗的 LiteLoaderCC → DevTools on F12 中可以分别关闭两个快捷键，立即生效。
- 以 `devTools: false` 创建的窗口或视图无法打开 DevTools，日志会显示 `isOpened=false`。
- RPC `toggle-focused` 可用于脚本化排障，返回 `{ ok, id, opened }`。
  DevTools 异步打开，`opened` 可能暂时为 `false`，以约 300ms 后的日志为准。

日志位于 `<pluginHome>/plugin-host.log`，前缀为 `[devtools-plugin]`。
