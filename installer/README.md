# LiteLoaderCC 安装器

一个用于 Claude Desktop（Windows）的小型 Tauri v2 应用：通过一个开关，将 LiteLoaderCC 插件加载器部署到已安装的 Claude，或从备份恢复原版。窗口约 640×720，下方日志面板实时打印每一步。

## 界面功能

- **开关 ON**：备份原版文件并写入插件化 `app.asar`、调整 fuse 配置。
- **开关 OFF**：从备份恢复原版 `claude.exe` 与 `app.asar`。
- **桌面快捷方式检查**：开启注入完成后扫描用户桌面；如果 Claude 快捷方式直接指向 `app\claude.exe` 且缺少 MSIX 应用标识（双击会崩），自动备份旧快捷方式并用开始菜单的正规快捷方式替换，日志会打印检测与替换结果。
- **状态徽章**：显示检测中、处理中、已注入或未注入，以及 Claude 的版本和安装路径。
- **运行日志**：实时显示执行步骤，最多保留 500 条，可手动清空。

未安装 Claude、没有管理员权限，或未注入且缺少 payload 时，开关会被禁用并显示原因。

## 使用方法

1. 完全退出 Claude Desktop（包括托盘图标）。
2. 运行安装器（manifest 声明了 `requireAdministrator`，会触发 UAC）。
3. 打开开关，等待日志提示完成。
4. 从开始菜单或快捷方式启动 Claude，按 F12 可验证内置的 DevTools 插件。

关闭开关会恢复原版文件，需要重启 Claude 才会回到未注入状态。

## 工作原理

前端（`ui/`）通过 Tauri `invoke` 调用 Rust 后端；Rust 后端负责定位资源、串行调度、实时转发日志与解析状态，实际文件维护由内置的 PowerShell 辅助脚本 `src-tauri/resources/liteloadercc-installer.ps1` 执行：

1. **定位**：`Get-AppxPackage -Name Claude` 取得版本与安装目录，应用位于其 `app/` 下。
2. **备份**：首次开启时把原版 `claude.exe`、`resources/app.asar` 备份到 `%APPDATA%/LiteLoaderCC/backup/<version>/`；已注入但缺少备份时不会把修改后的文件当原版。
3. **取得权限**：对 `claude.exe` 与 `app.asar` 执行 `takeown /F <file> /A` 与 `icacls <file> /grant *S-1-5-32-544:F`。
4. **调整配置位**：读入 `claude.exe`，按 `@electron/fuses` 的哨兵格式把索引 4 `EnableEmbeddedAsarIntegrityValidation` 从 `1` 写为 `0`；索引 5 `OnlyLoadAppFromAsar` 保持 `1`，其他字节不动。
5. **写入 payload**：用预打包的 `app-patched.asar` 流式覆盖 `app/resources/app.asar`，并校验 SHA-256。
6. **桌面快捷方式检查**：读取桌面 `.lnk` 的目标与 `System.AppUserModel.ID`。带 `Claude_…!Claude` 标识或指向 `claude-desktop.exe` 执行别名的快捷方式保留；直接指向 `app\claude.exe` 的快捷方式会被复制到备份目录后，用开始菜单中带 AUMID 的 `Claude.lnk` 覆盖。

Rust 后端的 `tauri.conf.json` 开启了 `withGlobalTauri`，窗口声明 `requireAdministrator`，`bundle.resources` 同时打包 payload 与辅助脚本。

## 目录结构

```text
installer/
├─ README.md
├─ ui/                                  # 静态前端，无需打包
│  ├─ index.html
│  ├─ styles.css
│  └─ main.js
└─ src-tauri/                           # Tauri v2 / Rust 后端
   ├─ Cargo.toml
   ├─ build.rs
   ├─ tauri.conf.json
   ├─ windows-manifest.xml
   ├─ capabilities/default.json
   ├─ icons/                            # 应用图标
   ├─ src/main.rs
   ├─ src/lib.rs                        # 命令 get_status / set_enabled，日志与状态转发
   └─ resources/
      ├─ liteloadercc-installer.ps1     # 维护流程（入库）
      └─ app-patched.asar               # 构建前放入，不入库（约 149 MB）
```

## 构建

### 前置条件

- Windows 10/11
- Rust stable（MSVC 工具链）及 Visual Studio C++ Build Tools
- WebView2 Runtime
- Node.js（使用 `npx` 时需要），或 `tauri-cli` v2（使用 `cargo tauri` 时需要）

### 准备 payload

将 `lab` 构建产出的 asar 复制到：

```text
installer/src-tauri/resources/app-patched.asar
```

它约 156 MB，包含原应用资源与 `loader/`，不应提交到 Git。payload 与目标 Claude 版本绑定，Claude 更新后需要重新生成。

### 执行构建

在 `installer/` 目录运行：

```powershell
npx -y @tauri-apps/cli@2.9.1 build --no-bundle
```

本次产物位于 `lab/build/tauri-target/release/`：

- `liteloadercc-installer.exe`（约 8.5 MB）
- `resources/app-patched.asar`、`resources/liteloadercc-installer.ps1`（运行时同目录加载）

需要 NSIS 安装包时去掉 `--no-bundle` 并把 `CARGO_TARGET_DIR` 指到想要的位置（例如 `lab/build/tauri-target`）。开发调试请在管理员终端运行 `npx @tauri-apps/cli@2.9.1 dev`。

## 数据位置

| 用途 | 路径 |
| --- | --- |
| 原版备份 | `%APPDATA%/LiteLoaderCC/backup/<version>/` |
| 被替换的旧桌面快捷方式 | `%APPDATA%/LiteLoaderCC/backup/shortcuts/<时间戳>/` |
| 用户插件 | `%APPDATA%/LiteLoaderCC/plugins/` |
| 宿主日志 | `%APPDATA%/LiteLoaderCC/plugins/plugin-host.log` |
| 入口日志 | `%TEMP%/liteloadercc-loader.log`（或 `LITELOADERCC_LOG`） |

## 注意事项

- **必须以管理员运行**：程序需要修改 `WindowsApps` 下的文件；manifest 已声明 `requireAdministrator`。
- **更新前先关闭开关**：Store 更新会覆盖补丁。请先恢复原版再更新；更新后需要匹配新版本的 payload。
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

Status 字段：`enabled`、`installed`、`installPath`、`version`、`backupReady`、`payloadReady`、`elevated`、`installedSha256`、`payloadSha256`。

PowerShell 辅助脚本协议：stdout 每行 `LEVEL|message`；结束时把 Status JSON（camelCase）写到 `-StatusFile` 指定路径，退出码 0 表示成功。Rust 后端用隐藏窗口的 `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File ...` 调用，并实时把每行转换为 `log` 事件。
