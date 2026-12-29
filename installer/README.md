# LiteLoaderCC 安装器

<p align="center"><strong>简体中文</strong> · <a href="README.en.md">English</a></p>

Windows、macOS 和 Linux 共用 Tauri v2 工程、状态页和日志。默认窗口为 520 × 344。Rust 按构建目标选择实现。前端调用 `get_status` 读取 `mode`、`installed`、`installPath` 和 `version` 等字段，`set_enabled({ enabled })` 只在平台支持时开放。

| 系统 | mode | 功能 |
|---|---|---|
| Windows | `inPlace` | 保留原版安装、恢复和运行日志 |
| macOS | `bundle` | 生成独立副本或修改原版，可共用或分开数据 |
| Linux | `inPlace` | 修改 apt 安装的 Claude，可恢复原版 |

## 外观

标题栏由页面绘制，集中放置状态、重新检查和外观按钮，空白处可拖动窗口。macOS 保留系统的红黄绿按钮；Windows 和 Linux 关闭系统边框（`decorations: false`），使用页面内的最小化、最大化和关闭按钮。`tauri.windows.conf.json` 和 `tauri.linux.conf.json` 会整体覆盖 `app.windows`，修改窗口尺寸时三处都要改，最小尺寸还要同步 `ui/main.js`。

右上角的外观按钮可切换跟随系统、浅色和深色。首次启动时跟随系统，手动选择后自动记住。橙色图标每 6 秒轻微缩放一次，开启系统的“减少动态效果”后保持静止。

## 语言

支持简体中文、繁体中文、英文和日文，默认跟随系统（其他语言显示英文），可在“高级”中切换。页面、Rust 和 PowerShell 都只写简体原文，由 `ui/i18n.js` 翻译；新增或修改文案后运行 `node installer/check-i18n.mjs` 检查遗漏。

## 高级选项

点击窗口底部的“高级”，窗口会向下展开（macOS 由 `drawer.rs` 只改变窗口高度，网页尺寸不变，避免画面跳动），可选择、打开或恢复插件目录。设置写入 `%APPDATA%/LiteLoaderCC/settings.json`（macOS 为 `~/Library/Application Support/LiteLoaderCC/settings.json`，Linux 为 `~/.config/LiteLoaderCC/settings.json`，设置了 `XDG_CONFIG_HOME` 时以它为准）的 `pluginHome`，重启 Claude 后生效，不会移动已有插件和插件设置（`plugin-host.json`）；如果旧目录里有内置插件，会复制一份到新目录。设置了 `CLAUDE_PLUGIN_HOME` 时以环境变量为准。

### Claude 网络代理

填写端口（如 `2080`）或 HTTP 代理地址，保存为 `settings.json` 的 `proxy`，由 `loader/proxy.cjs` 在 Claude 启动时应用，因此需要开启 Claude 注入，从程序坞或开始菜单启动同样有效。没有直连后备：代理断开时请求会失败，设置无效时 Claude 不会启动。

| 流量 | 处理方式 |
|---|---|
| 页面、Electron 网络请求 | Chromium 固定代理，域名由代理解析 |
| 主进程的 Node 请求 | `http.setGlobalProxyFromEnv` |
| Claude Code 等子进程 | 代理环境变量，是否遵守取决于程序本身 |
| Cowork 虚拟机、崩溃上报 | Claude 自带的 `egressProxyUrl` 机制，前者走代理，后者关闭；管理员设置的代理优先 |
| WebRTC | 禁止不经代理的 UDP |

本机地址和 `.local` 不走代理。MCP 服务器、Claude 执行的命令、SSH，以及独立运行的本地网关可能不理会环境变量；需要连它们一起限制时，请使用代理软件的 TUN 模式。

### Claude 模式（仅 macOS）

在 Claude 订阅和第三方推理之间切换，只改写 `~/Library/Application Support/Claude-3p/claude_desktop_config.json` 的 `deploymentMode`（`1p` 为订阅，`3p` 为三方），不读取接口地址和密钥。启用“独立数据”时改写 `LiteLoaderCC/Claude-3p` 中的同名文件。需要先退出 Claude，并且已在 Claude 中配置第三方推理；存在管理员配置时不可切换。订阅和三方的会话保存在各自的数据文件夹。

## macOS

**首次打开安装器。** macOS 版使用临时签名（ad hoc），可校验应用包的完整性，但不能验证开发者身份。安装器未经 Apple 公证。

- 如果 macOS 无法验证开发者，请先阅读 [Apple 的安全提示说明](https://support.apple.com/zh-cn/102445)。仅在确认下载来源可信，且「系统设置 → 隐私与安全性」中出现该安装器的「仍要打开」按钮时，才使用此选项。
- 如果 macOS 提示应用已损坏或包含恶意软件，请停止运行，并向维护者提供发布版本和提示原文。

安装器优先查找 `/Applications/Claude.app`，其次查找当前用户的应用程序目录。打开开关时选择启动模式，默认是“修改原版”加“共用数据”，标题栏会显示当前选择：

| 选项 | 说明 |
|---|---|
| 修改原版 | 把原版移到 `~/Library/Application Support/LiteLoaderCC/backup.noindex/Claude.original`，再替换为修改版。关闭开关时恢复，在那之前不要删除。文件夹名以 `.noindex` 结尾，聚焦搜索才不会列出第二个 Claude |
| 独立副本 | 生成 `~/Applications/Claude LiteLoader.app`，原版不变。关闭开关时删除副本 |
| 共用数据 | 使用 Claude 原有的数据文件夹，不能与原版同时运行 |
| 独立数据 | 使用 `~/Library/Application Support/LiteLoaderCC/Claude`，需要重新登录；关闭开关不会删除。`~/.claude` 仍是共用的 |

- 开启前会用 `codesign` 确认原版来自 Anthropic 且未被改动，不通过时状态显示“Claude 异常”，开关不可用。
- 修改后的应用没有 Anthropic 签名，无法通过更新程序的签名校验，因此加载器会关闭它的更新检查。“修改原版”需要先关闭开关恢复原版才能更新。
- 修改后的应用需重新授予麦克风等系统权限，也不能使用依赖其专属权限的功能（例如应用内的触控 ID 通行密钥）。原版更新后，安装器会提示重新开启。
- 首次启动时 macOS 会请求访问钥匙串中的 `Claude Safe Storage`，回应之前 Claude 会停在空白页面或不显示窗口。每次重新生成后都会再次询问。
- 开启或关闭前需退出对应的应用。提示没有权限时，请在“系统设置 › 隐私与安全性 › App 管理”中允许安装器。

在 `installer/` 下使用已安装的 Rust 工具链和 Xcode 命令行工具构建。

```sh
npx -y @tauri-apps/cli@2.9.1 build --bundles app
```

发布包是同时支持 Intel 和 Apple 芯片的通用应用，先运行 `rustup target add x86_64-apple-darwin aarch64-apple-darwin`，再给上面的命令加上 `--target universal-apple-darwin`，产物在 `src-tauri/target/universal-apple-darwin/` 下。

加载器和内置插件会编译进安装器，修改 `loader/` 或 `builtin-plugins/` 后需重新构建。`builtin-plugins/anti-check` 是 Git 子模块，首次构建前在仓库根目录运行 `git submodule update --init`。产物为 `src-tauri/target/release/bundle/macos/LiteLoaderCC Installer.app`。在已安装正式版 Claude 的 Mac 上，可在 `src-tauri/` 下执行 `cargo test --locked --lib -- --include-ignored` 用克隆的 Claude 验证开启和恢复。

## Linux

支持官方 deb 版 Claude Desktop，即 Ubuntu 22.04、Debian 12 及更新版本，x86_64 和 arm64。下载对应架构的安装器后安装，再从应用菜单打开：

```sh
sudo apt install ./LiteLoaderCC-Installer-*.deb
```

- Claude 位于 `/usr/lib/claude-desktop`，属于 root。开关时安装器通过 `pkexec` 以 root 身份再次运行自己，系统会要求输入密码；界面和插件目录始终使用当前用户。
- 开启时把原版 `app.asar` 备份到 `/var/lib/liteloadercc/app.asar.original`，再用带加载器的版本替换；关闭时从备份恢复。只改这一个文件，生成方式与 Windows 相同（`src/asar.rs`）。
- 用 apt 更新 Claude 会换回原版，更新后需重新开启。卸载 LiteLoaderCC 安装器不会恢复 Claude，请先关闭开关。
- 加载器和界面与其他系统相同，插件是否支持 Linux 取决于插件本身。

构建需要 Rust、Node.js 和 `libwebkit2gtk-4.1-dev`，在 `installer/` 下运行：

```sh
npx -y @tauri-apps/cli@2.9.1 build --bundles deb
```

`LITELOADERCC_ASAR=<Claude 的 app.asar> cargo test --locked --lib -- --ignored linux` 会用真实文件的副本验证开启和恢复。

## Windows 安装器

### 界面功能

- **开关 ON**：用已安装的 Claude 生成带加载器的 `app.asar`，备份原版文件后写入，并调整 fuse 配置，再把内置插件复制到插件目录，已安装的版本相同或更新时不替换。
- **开关 OFF**：从备份恢复原版 `claude.exe` 与 `app.asar`。
- **桌面快捷方式检查**：开启注入完成后扫描用户桌面；如果 Claude 快捷方式直接指向 `app\claude.exe` 且缺少 MSIX 应用标识（双击会崩），自动备份旧快捷方式并用开始菜单的正规快捷方式替换，日志会打印检测与替换结果。
- **状态徽章**：显示检查中、处理中、已检测到 Claude 或未检测到 Claude；是否已注入由开关表示。下方显示 Claude 的版本和安装路径。
- **运行日志**：实时显示执行步骤，最多保留 500 条，可手动清空。

未安装 Claude 或没有管理员权限时，开关会被禁用并显示原因。安装器自带的加载器与已注入的不同时，会提示关闭后重新开启。

### 使用方法

1. 完全退出 Claude Desktop（包括托盘图标）。
2. 运行安装器（manifest 声明了 `requireAdministrator`，会触发 UAC）。
3. 打开开关，等待日志提示完成。
4. 从开始菜单或快捷方式启动 Claude，设置窗左侧会出现 LiteLoaderCC。未登录时，登录按钮上方会显示注入成功的提示。

关闭开关会恢复原版文件，需要重启 Claude 才会回到未注入状态。

### 工作原理

前端（`ui/`）通过 Tauri `invoke` 调用 Rust 后端；Rust 后端负责生成 `app.asar`、判断是否已注入、串行调度、实时转发日志与解析状态，实际文件维护由内置的 PowerShell 辅助脚本 `src-tauri/resources/liteloadercc-installer.ps1` 执行：

1. **定位**：`Get-AppxPackage -Name Claude` 取得版本与安装目录，应用位于其 `app/` 下。
2. **生成**：`src/asar.rs` 读取已安装的 `app.asar`，在临时目录写出新文件：原有内容不变，末尾追加内嵌的 `loader/` 和 `main` 指向加载器的 `package.json`，约需半秒。启动入口不是 `.vite/build/launcher.js` 时会拒绝，说明 Claude 的结构已变化。
3. **备份**：确认 Claude 已退出后，把原版 `claude.exe`、`resources/app.asar` 备份到 `%APPDATA%/LiteLoaderCC/backup/<version>/`。先写成 `.partial`，校验 SHA-256 后再改名，中断时不会留下残缺的备份；该版本已有备份时跳过。
4. **取得权限**：对 `claude.exe` 与 `app.asar` 执行 `takeown /F <file> /A` 与 `icacls <file> /grant *S-1-5-32-544:F`。
5. **调整配置位**：读入 `claude.exe`，按 `@electron/fuses` 的哨兵格式把索引 4 `EnableEmbeddedAsarIntegrityValidation` 从 `1` 写为 `0`；索引 5 `OnlyLoadAppFromAsar` 保持 `1`，其他字节不动。
6. **写入**：用生成的文件流式覆盖 `app/resources/app.asar`，并校验 SHA-256。
7. **桌面快捷方式检查**：读取桌面 `.lnk` 的目标与 `System.AppUserModel.ID`。带 `Claude_…!Claude` 标识或指向 `claude-desktop.exe` 执行别名的快捷方式保留；直接指向 `app\claude.exe` 的快捷方式会被复制到备份目录后，用开始菜单中带 AUMID 的 `Claude.lnk` 覆盖。

脚本成功后，由 Rust（`src/builtin_plugins.rs`，两个平台共用）把内置插件写入插件目录：只替换版本更旧的，保留相同或更新的，并逐个写入日志，不动其他插件。复制失败只记录警告，不影响注入。

共享配置启用 `withGlobalTauri`。Windows 的应用清单声明 `requireAdministrator`，`tauri.windows.conf.json` 单独指定 NSIS 及 Windows 资源。

## 目录结构

```text
installer/
├─ README.md
├─ package.json                         # dev / build 脚本，无依赖
├─ ui/                                  # 静态前端，无需打包
│  ├─ index.html
│  ├─ styles.css
│  └─ main.js
└─ src-tauri/                           # Tauri v2 / Rust 后端
   ├─ Cargo.toml
   ├─ build.rs
   ├─ tauri.conf.json
   ├─ tauri.windows.conf.json
   ├─ tauri.macos.conf.json
   ├─ tauri.linux.conf.json
   ├─ windows-manifest.xml
   ├─ capabilities/default.json
   ├─ icons/                            # 应用图标
   ├─ src/main.rs
   ├─ src/lib.rs                        # 命令 get_status / set_enabled，日志与状态转发
   ├─ src/asar.rs                       # 用已安装的 Claude 生成带加载器的 app.asar（Windows 和 Linux）
   ├─ src/linux.rs                      # Linux 的检测、开启和恢复
   ├─ src/builtin_plugins.rs            # 内嵌仓库的 builtin-plugins/，开启时复制到插件目录
   └─ resources/
      └─ liteloadercc-installer.ps1     # 维护流程
```

## Windows 构建

### 前置条件

- Windows 10/11
- Rust stable（MSVC 工具链）及 Visual Studio C++ Build Tools
- WebView2 Runtime
- Node.js（使用 `npx` 时需要），或 `tauri-cli` v2（使用 `cargo tauri` 时需要）

### 执行构建

`loader/` 和内置插件都编译进安装器，改动后只需重新构建；已开启注入时，需关闭再开启一次才会生效。首次构建前在仓库根目录运行 `git submodule update --init`，取得 `anti-check` 插件。不需要准备 `app.asar`，Claude 更新后也不用重新构建。

在 `installer/` 目录运行：

```powershell
npx -y @tauri-apps/cli@2.9.1 build --no-bundle
```

本次产物位于 `lab/build/tauri-target/release/`：

- `liteloadercc-installer.exe`（约 8.5 MB）
- `resources/liteloadercc-installer.ps1`（运行时同目录加载）

需要 NSIS 安装包时去掉 `--no-bundle` 并把 `CARGO_TARGET_DIR` 指到想要的位置（例如 `lab/build/tauri-target`）。

开发调试请在管理员终端进入 `installer/`，运行 `npm run dev`。`package.json` 只封装 Tauri CLI 命令，没有依赖，不需要 `npm install`。

## 数据位置

| 用途 | 路径 |
| --- | --- |
| 原版备份 | `%APPDATA%/LiteLoaderCC/backup/<version>/` |
| 被替换的旧桌面快捷方式 | `%APPDATA%/LiteLoaderCC/backup/shortcuts/<时间戳>/` |
| 插件（含内置插件） | `%APPDATA%/LiteLoaderCC/plugins/` |
| 宿主日志 | `%APPDATA%/LiteLoaderCC/plugins/plugin-host.log` |
| 入口日志 | `%TEMP%/liteloadercc-loader.log`（或 `LITELOADERCC_LOG`） |

## 注意事项

- **必须以管理员运行**：程序需要修改 `WindowsApps` 下的文件；manifest 已声明 `requireAdministrator`。
- **Claude 更新后要重新开启**：每个版本装在单独的目录里，更新后是未修改的新版本。退出 Claude，再打开一次开关即可。
- **不要删除备份**：缺少对应版本备份时无法通过开关恢复原版，只能重装 Claude。
- **权限不会还原**：关闭开关会恢复原版文件内容，但文件 owner 仍为 Administrators，ACL 也不恢复。
- **正确启动 Claude**：请使用开始菜单、快捷方式或执行别名 `%LOCALAPPDATA%/Microsoft/WindowsApps/claude-desktop.exe`。不要直接运行 `app/claude.exe`，否则会因缺少 MSIX 包身份导致 `claude-native-binding.node` 加载失败而崩溃。

## 前后端接口

前端依赖 `withGlobalTauri: true` 与 `core:default` capability。

| 接口 | 说明 |
| --- | --- |
| `get_status()` | 调用辅助脚本 `-Action status`，返回 Status |
| `set_enabled({ enabled })` | 调用 `-Action enable/disable`，返回更新后的 Status |
| 事件 `log` | `{ level, message }`，level 为 `info`、`step`、`ok`、`warn` 或 `error` |

Status 字段：`enabled`、`installed`、`installPath`、`version`、`backupReady`、`elevated`、`installedSha256`、`loaderOutdated`。`enabled` 和 `loaderOutdated` 由 Rust 读取已安装的 `app.asar` 得出，其余来自脚本。

PowerShell 辅助脚本协议：stdout 每行 `LEVEL|message`；结束时把 Status JSON（camelCase）写到 `-StatusFile` 指定路径，退出码 0 表示成功。Rust 后端用隐藏窗口的 `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File ...` 调用，开启时用 `-PayloadFile` 传入生成的 `app.asar`，并实时把每行转换为 `log` 事件。
