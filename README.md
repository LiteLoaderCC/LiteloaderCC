# LiteLoaderCC

面向 Claude Desktop（Electron）的插件加载器，思路类似 LiteLoader：在主进程入口处接管启动流程，加载插件宿主，再交还原应用入口。当前已在测试副本和原版安装目录（in-place）上跑通完整链路：

- 主进程入口注入（`loader/plugin-loader.cjs`）
- 插件宿主：扫描插件目录、`plugin.json` 清单、主进程 `ctx` API、渲染层桥
- 渲染层 preload 注入：插件脚本在隔离世界里使用 `claudePlugins`（`ping / getPlugins / invoke / log` 等），只对 Claude 自己的页面开放
- 内置插件 `liteloader-home`：LiteLoaderCC 的基础组件，不能停用
  - 在 Claude 设置窗和左下角账号菜单里加入主页，显示版本和插件列表，可逐个开关和更新插件、打开插件目录与日志；插件可提供自己的设置页，在侧栏的 LiteLoaderCC 下展开
  - 登录页的登录按钮下方也有入口，登录前可在独立窗口中打开同样的面板
  - 在登录按钮上方显示“LiteLoaderCC 注入成功，插件已启用”，背景换成飘落的玻璃 Claude 标；提示、文字和背景都可在主页设置
- 内置插件 `anti-check`：统一 Anti-block 工具。通过 `antiBlock` 总开关同时 mock 桌面设备检查（外层 facts、内层原生查询、given、d39 证明）和 Claude Code CLI 遥测上报；支持随机配置、密钥解密状态与原样值展示

内置插件放在 `builtin-plugins/`，编译进安装器，每次开启注入时复制到用户插件目录，不在 `app.asar` 里。已安装的版本相同或更新时不替换，安装器日志会逐个说明。加载器也编译进安装器，开启时用本机的 Claude 现场生成 `app.asar`。改动后都只需重新构建安装器，Claude 更新后重新开启一次注入即可。

其他插件收录在 [LiteLoaderCC/plugin-list](https://github.com/LiteLoaderCC/plugin-list)，欢迎提交自己的插件。例如 [`network-inspector`](https://github.com/LiteLoaderCC/LiteloaderCC-network-inspector) 可以记录 Claude 发起的网络请求，[`devtools-plugin`](https://github.com/LiteLoaderCC/LiteloaderCC-devtools) 可以用 `F12` 打开独立的 DevTools 窗口。

## 仓库结构

```
loader/
├─ plugin-loader.cjs               Electron 主入口垫片
└─ plugin-host/
   ├─ main.cjs                     插件宿主核心
   ├─ runtime-preload.cjs          渲染进程 preload 桥
   └─ README.md                    插件开发文档（清单、ctx API、渲染 API）
builtin-plugins/                   内置插件，开启注入时复制到用户插件目录
├─ anti-check/                     设备检查 mock（外层 facts + 内层原生查询）
└─ liteloader-home/                基础组件：主页、插件更新、登录页提示和入口
tests/                             插件更新逻辑的测试
.github/workflows/                 测试、安装器发布、插件共用的发布流程
installer/                        Tauri v2 安装器（小窗口 + 开关 + 实时日志）
lab/                               本地实验场（忽略，不入库）
```

## 部署形态

原版安装目录（已实测 in-place 改造成功）：

```
%ProgramFiles%\WindowsApps\Claude_<版本>_x64__pzs8sxrjxfjjc\app\
├─ claude.exe
│  fuses：EnableEmbeddedAsarIntegrityValidation=off
│         OnlyLoadAppFromAsar=on（其余保持默认）
└─ resources/
   ├─ app.asar                     原应用内容 + loader/，package.json main 改为
   │                               "loader/plugin-loader.cjs"
   ├─ app.asar.unpacked            8 个原生/边车文件保持 unpacked
   └─ ...
%APPDATA%\LiteLoaderCC\plugins\    插件目录，含内置插件（CLAUDE_PLUGIN_HOME 可覆盖）
```

- 入口垫片通过 `process.resourcesPath` 定位原 `launcher.js`，交接前拉起插件宿主。
- 原版安装目录受 WindowsApps ACL 保护：需要管理员取得 `claude.exe` 与 `resources\app.asar` 的所有权并授权写入；改动前备份原文件与 ACL。
- 必须通过开始菜单 / `%LOCALAPPDATA%\Microsoft\WindowsApps\claude-desktop.exe`（MSIX 执行别名）启动，保留包身份；直接运行 `app\claude.exe` 会因缺少包身份导致 `claude-native-binding.node` 加载被拒。
- 环境变量：`CLAUDE_PLUGIN_HOME` 指定用户插件目录，优先于安装器“高级”中保存的目录（默认 Windows 为 `%APPDATA%\LiteLoaderCC\plugins`，macOS 为 `~/Library/Application Support/LiteLoaderCC/plugins`）；`LITELOADERCC_LOG` 指定入口日志（默认系统临时目录）。
- 本仓库 `lab/backup/orig-19.39161.4/` 保存了改造前的原版 `claude.exe`、`app.asar` 与 ACL 导出，可用于回滚。

## macOS

安装器从本机的 Claude 直接生成带加载器的应用包，实现见 `installer/src-tauri/src/bundle.rs`：把 `loader/` 放到 `Resources/loader`，原地改写 `app.asar` 中 `package.json` 的 `main`（长度不变），关闭 `EnableEmbeddedAsarIntegrityValidation`，再做 ad-hoc 签名。启动模式见 [installer/README.md](installer/README.md#macos)。

## 插件开发

详见 [loader/plugin-host/README.md](loader/plugin-host/README.md)。

最小主进程插件：

```js
module.exports = function (ctx) {
  ctx.rpc.handle('ping-plugin', () => ({ ok: true }));
  ctx.onReady(() => ctx.log('ready'));
};
```

渲染层脚本通过 `claudePlugins.invoke('plugin-id', 'method', ...args)` 调用主进程 RPC。

## 发布安装器

修改 `installer/src-tauri/tauri.conf.json` 的 `version`，提交后推送同名标签（如 `v0.2.0`），GitHub Actions 会构建 Windows 和 macOS 安装器并创建 Release。改动内置插件时要同时提高它的 `version`，否则已安装的用户不会得到新文件。

## 隐私图解

Claude 会收集什么、发给谁、能不能关，用图说明：

- [桌面端](docs/desktop-privacy-guide.md)
- [安卓版](android/PRIVACY-GUIDE.md)

代码证据见 [`docs/`](docs/) 和 [`android/`](android/) 里的完整分析。

## 状态与路线

- [x] 副本上主进程注入 + 插件宿主 + 渲染桥
- [x] 内置插件随安装器分发
- [x] 重打包 `app.asar` 并以 `OnlyLoadAppFromAsar=on` 验证生产形态
- [x] 原始安装目录手动 in-place 改造（已验证启动、插件加载与 F12 DevTools）
- [x] Tauri v2 一键安装器（开关启用/恢复、自动备份、权限/fuse/写入、日志面板、桌面快捷方式检查与修复）
- [ ] 打 NSIS 安装包、Store 更新后自动重新注入
- [x] 插件启用/禁用、管理面板、检查和安装更新
- [ ] 插件热重载

## 许可证

本项目以 [AGPL-3.0](LICENSE) 发布。`docs/`、`android/` 和 `lab/` 中为分析而引用的 Claude 代码片段版权归 Anthropic 所有，不在此许可范围内。
