# T2 前端 UI 与文档：已完成

已回读全部文件。没有执行命令的工具，所以**尚未在 WebView2 中运行，也未与 Rust 后端联调**。

## 文件
- `installer/ui/index.html`：中文单页，无外部资源。包含状态徽章（:18）、版本和路径（:20-25）、开关（:27-34）、提示（:36-39）、日志面板（:42-48）。
- `installer/ui/styles.css`：深色主题，最大宽度 640px。开关滑动动画（:161-188），日志区固定高 300px（:245-253），级别配色（:265-269）。
- `installer/ui/main.js`：原生 JS，无打包依赖。
- `installer/README.md`：功能、五步原理、构建、payload、数据位置、注意事项和前后端接口。

## 主要设计
- **日志**（main.js:19-42）：用 `textContent` 写入，最多 500 条，自动滚动到底部。
- **禁用开关**（main.js:66-74）：未安装、非管理员或缺少 payload 时禁用，并显示原因。
- **切换**（main.js:132-159）：`isBusy` 防重复提交。失败后重新调用 `get_status`，因为操作可能中途失败，之前的状态未必准确。
- **SHA-256**：只放在徽章的 `title` 中（main.js:88-91）。

## 与需求的差异
- **已注入但缺少 payload 时仍可关闭**：恢复只依赖备份，禁用会让用户无法还原。
- **新增两种徽章**：“未安装”和“状态未知”，避免误显示为“未注入”。
- **已注入但没有备份时**：显示警告，但不禁用开关，由后端决定是否拒绝。
- **返回状态与目标不符时**：记录 warn，不记录 ok（main.js:147-151）。

## 需要后端/主代理配合
1. `tauri.conf.json` 设置 `app.withGlobalTauri: true`，`build.frontendDist` 设为 `../ui`。
2. capability 需覆盖主窗口并允许监听事件，例如 `core:default`。
3. Status 使用 camelCase 序列化；`set_enabled` 失败时应返回 Err，最好是可读的中文字符串。
4. 耗时操作不要阻塞主线程，否则窗口会卡住，日志也无法实时显示。
5. 如果设置 CSP，需要允许同源脚本、样式和 Tauri IPC。前端没有内联脚本或样式。
6. 根目录 `.gitignore` 目前**没有忽略** `installer/src-tauri/resources/app-patched.asar` 和 `installer/src-tauri/target/`。该文件不在我的可写范围内，请在提交前补上，以免误提交约 156MB 的 payload。
7. README 写明 manifest 应声明 `requireAdministrator`，需由 `src-tauri` 实现。
