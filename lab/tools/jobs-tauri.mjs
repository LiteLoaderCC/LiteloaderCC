// Opus 5.6 job definitions: Tauri installer for LiteLoaderCC in-place injection.
const sys = `你是一名资深 Rust / Tauri v2 / Windows 桌面开发工程师。我们在为一个类似 LiteLoader 的 Claude Desktop 插件加载器写一个很小的 Windows 安装器：Tauri v2 应用，一个小窗口、一个开关，开启开关就走原版应用的 in-place 注入流程，下方日志面板实时打印后端步骤。
现有已验证的手工流程（Windows、管理员权限）：
1. 用 PowerShell 找到已安装 Claude Appx 包：Get-AppxPackage -Name Claude → InstallLocation（示例 C:/Program Files/WindowsApps/Claude_19.39161.4.0_x64__pzs8sxrjxfjjc），应用目录是 InstallLocation + "/app"；其中有 claude.exe 与 resources/app.asar。
2. 对 app/claude.exe 和 app/resources/app.asar 执行 takeown /F <file> /A 与 icacls <file> /grant *S-1-5-32-544:F，取得写入权限。
3. 修改 app/claude.exe 的 Electron fuse：把 EnableEmbeddedAsarIntegrityValidation 从 Enabled 改成 Disabled；OnlyLoadAppFromAsar 保持 Enabled；其他 fuse 不动。
   @electron/fuses 的算法（已核实）：在 exe 字节里搜索 ASCII 哨兵 "dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX"（若首尾位置不同则两处都改）；哨兵后第 1 字节是 fuse wire 版本（应为 0x31 即字符 '1'），第 2 字节是 wire 长度；之后每个字节对应一个 fuse 状态：0x30='0' Disabled，0x31='1' Enabled，0x72='r' Removed，0x90=INHERIT。索引：0 RunAsNode, 1 EnableCookieEncryption, 2 EnableNodeOptionsEnvironmentVariable, 3 EnableNodeCliInspectArguments, 4 EnableEmbeddedAsarIntegrityValidation, 5 OnlyLoadAppFromAsar, 6 LoadBrowserProcessSpecificV8Snapshot, 7 GrantFileProtocolExtraPrivileges, 8 WasmTrapHandlers。只把索引 4 写成 0x30，保留索引 5 为 0x31，其他字节原样。
4. 把预打包好的 payload（含 loader 与原应用资源的 app.asar，位于 Tauri 资源 resources/app-patched.asar，大小约 156MB）流式覆盖写入 app/resources/app.asar。
5. 启动用户正常通过开始菜单/MSIX 执行别名（%LOCALAPPDATA%/Microsoft/WindowsApps/claude-desktop.exe）进行；不要自动从 app/claude.exe 直接启动（缺包身份会崩）。
用户插件目录默认是 %APPDATA%/LiteLoaderCC/plugins（loader 已经默认指向它）；安装器也确保它存在。
备份：原始 claude.exe 与 app.asar 要备份到 %APPDATA%/LiteLoaderCC/backup/<version>/（version 可取自 Get-AppxPackage 的 Version 或安装路径目录名）。若备份不存在且当前已注入，不要覆盖备份；若备份不存在且当前未注入，则先备份再改。
开关关闭时：把备份的 claude.exe 与 app.asar 写回原位并校验（文件 owner 保持 Administrators 即可，不用恢复 ACL）。

你可以使用 list_dir / read_file / grep / write_file / finish；只能写入 W:/data/GithubProjects/LiteloaderCC/installer/ 下。不要执行命令。代码要能真正编译运行（Rust 2021, Windows MSVC, Tauri v2）。完成后调用 finish 提交中文总结（列出文件、设计、注意点）。`;

export const jobs = [
  {
    id: 'T1-tauri-backend',
    system: sys,
    max_rounds: 22,
    max_tokens: 24000,
    prompt: `现场与目标目录：W:/data/GithubProjects/LiteloaderCC/
- 现有 loader 源码在 W:/data/GithubProjects/LiteloaderCC/loader/（不用改）
- 已构建 payload 在 W:/data/GithubProjects/LiteloaderCC/lab/build/app-patched3.asar（之后会被复制到 installer/src-tauri/resources/app-patched.asar）
- 你的模块：T1 只写后端与 Tauri 配置，前端由另一个代理写（不要写 installer/ui/ 下的文件）。

请创建以下文件：
1) installer/src-tauri/Cargo.toml
   package name = "liteloadercc-installer", version "0.1.0", edition "2021"；[lib] name = "liteloadercc_installer_lib", crate-type = ["staticlib","cdylib","rlib"]。
   [build-dependencies] tauri-build = { version = "2", features = [] }
   [dependencies] tauri = { version = "2", features = [] }, serde = { version = "1", features = ["derive"] }, serde_json = "1", sha2 = "0.10"。
2) installer/src-tauri/build.rs：用 tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(tauri_build::WindowsAttributes::new().app_manifest(include_str!("windows-manifest.xml")))).expect("failed to run tauri-build"); 若 API 名称不确定尽量按 Tauri v2 官方写法。
3) installer/src-tauri/windows-manifest.xml：requestedExecutionLevel level="requireAdministrator" uiAccess="false"，带 supportedOS Windows10/11。
4) installer/src-tauri/tauri.conf.json：Tauri v2 配置；productName "LiteLoaderCC Installer"，version "0.1.0"，identifier "com.liteloadercc.installer"；build.frontendDist = "../ui"；app.withGlobalTauri = true；window label "main"、title "LiteLoaderCC 注入器"、width 640、height 720、minWidth 560、minHeight 600、resizable true、center true；app.security.csp = null；bundle.active true，bundle.targets ["nsis"]，bundle.icon ["icons/icon.ico","icons/32x32.png","icons/128x128.png","icons/128x128@2x.png"]，bundle.resources ["resources/app-patched.asar"]。
5) installer/src-tauri/capabilities/default.json：identifier default，windows ["main"]，permissions 至少包含 "core:default"（让前端能 invoke 命令并 listen 事件）。
6) installer/src-tauri/src/main.rs：#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]，调用 liteloadercc_installer_lib::run()。
7) installer/src-tauri/src/lib.rs：实现全部后端逻辑，导出 pub fn run()。
   前端契约（必须严格一致）：
   - 命令 get_status() -> Result<Status, String>，返回结构体（serde Serialize，字段名 camelCase 或 snake_case 由你统一并用 serde rename_all = "camelCase"）：enabled: bool（当前原版 app.asar 的 sha256 是否等于 payload），installed: bool，installPath: Option<String>，version: Option<String>，backupReady: bool，payloadReady: bool，elevated: bool，installedSha256: Option<String>，payloadSha256: Option<String>。
   - 命令 set_enabled(enabled: bool) -> Result<Status, String>：执行开启/关闭流程，结束返回最新 Status。耗时操作放到 tauri::async_runtime::spawn_blocking，不要阻塞 UI。
   - 事件 "log"：每步通过 app.emit("log", LogEvent { level: String, message: String }) 通知前端，level 用 "info" | "step" | "ok" | "warn" | "error"。需要 use tauri::Emitter。
   实现细节：
   - 所有外部命令（powershell.exe、takeown.exe、icacls.exe）使用 std::os::windows::process::CommandExt 的 creation_flags(0x08000000) 隐藏窗口；捕获 stdout/stderr，失败时把内容写进日志并返回 Err。
   - find_install()：调用 powershell 获取 InstallLocation 和 Version（例如命令输出 "路径|版本"）。app_dir = installLocation/app。校验 app_dir/claude.exe 与 app_dir/resources/app.asar 存在。PowerShell 输出可能带 CRLF，trim。若找不到，返回清晰错误。
   - 用户数据目录：%APPDATA%/LiteLoaderCC；backup_dir = %APPDATA%/LiteLoaderCC/backup/<version>；plugins_dir = %APPDATA%/LiteLoaderCC/plugins。确保 plugins_dir 存在（create_dir_all），失败只 warn。
   - payload 定位：先看环境变量 LITELOADERCC_PAYLOAD（可选调试用），再找 app.path().resource_dir() 下 "resources/app-patched.asar" 与 "app-patched.asar"，再找 current_exe 父目录下相同两个相对路径，以及开发回退 W:/data/GithubProjects/LiteloaderCC/lab/build/app-patched3.asar（仅当存在）。取第一个存在的。
   - sha256_file 流式读取 1MB buffer，返回小写十六进制。
   - is_elevated()：可用 whoami /groups 输出中查找 "S-1-16-12288"（高完整性）并忽略错误返回 false；或等价可靠实现。
   - get_status 内部也走 spawn_blocking：找安装、找 payload、计算两边 hash、检查备份文件存在、elevated。找不到安装时不要 Err，返回 installed=false 的 Status，方便 UI 显示；但如果 payload 缺失 payloadReady=false。
   - 开启流程 set_enabled(true)：
       a) 逐步 emit log：检查管理员(elevated，不是则 error 返回 Err)、定位 Claude 安装、定位 payload、校验备份/创建备份（若备份目录缺少 claude.exe 或 app.asar：仅当当前 installed_asar 的 hash != payload hash 时复制当前原版到备份；若当前已注入且无备份，则 warn 并继续但 backupReady=false，关闭时会失败）。
       b) 如果 installed_asar hash == payload hash 且备份存在：日志“当前已是注入状态，跳过写入”，直接返回 Status enabled=true。
       c) 对 claude.exe 与 resources/app.asar 运行 takeown /F <path> /A 与 icacls <path> /grant *S-1-5-32-544:F；每个都记录日志；takeown 返回非0时记 warn 但不一定中断（文件 owner 可能已是 Administrators），icacls 失败要 error 返回。
       d) patch fuses：读 claude.exe 字节，按上面算法定位哨兵，把索引4设为 b'0'；如果本来已是 b'0' 记录“已是 Disabled”。文件版本字节不是 b'1' 或长度不足则报错。写回。写回后重新读取确认索引4==b'0' 且索引5==b'1'。记录修改前后字符。
       e) 用 File::open(payload) + OpenOptions::new().write(true).truncate(true).open(original_asar) + std::io::copy 流式覆盖；记录写入字节数。不要先把整个 156MB payload 读进内存（可用 sha256_file 另行计算）。
       f) 重新计算 installed asar 的 sha256，确认等于 payload sha；不相等 error。
       g) emit 成功日志“注入完成，请重启 Claude 后生效（请通过开始菜单/正常快捷方式启动）”。
   - 关闭流程 set_enabled(false)：
       a) 定位安装、payload（取 hash 可用）、备份目录。若备份 claude.exe 或 app.asar 缺失 → Err("缺少原始备份，无法恢复")。
       b) 记录当前 hash；若 installed hash == backup asar hash 且 claude.exe 已等于备份可以日志“已是原始状态”。
       c) 同样执行 takeown/icacls（确保有写权限）。
       d) 从备份分别流式复制 claude.exe、app.asar 回原位（用 std::fs::copy 或 OpenOptions+copy），重新算 hash 确认与备份一致。
       e) emit “已恢复原版文件，请重启 Claude 后生效”。返回 Status enabled=false。
   - 任何阶段出错：emit log level "error" 记录，并返回 Err(可读中文信息)；不要让 panic 逃出（unwrap 尽量少或带明确 expect 只在启动）。
   - 日志的 message 用中文，简洁但具体（路径、版本、字节数、fuse 状态）。不要泄露无关信息。
   - Rust 代码注意借用/生命周期/Windows CommandExt 在非 Windows 条件编译可省略（只目标 Windows）。tauri::async_runtime::spawn_blocking(move || ...) 返回 JoinHandle，用 .await.map_err...? 内部返回 Result<Status,String>，JoinError 转 String。
   - 写完用 read_file 回读关键文件确认大括号匹配。finish 报告列出写入文件与注意事项。`,
  },
  {
    id: 'T2-tauri-frontend',
    system: sys,
    max_rounds: 18,
    max_tokens: 16000,
    prompt: `现场与目标目录：W:/data/GithubProjects/LiteloaderCC/
你的模块：T2 只写前端 UI 与构建辅助文档，不要写 src-tauri 下的 Rust/配置（由另一个代理负责）。

前端契约（Tauri v2，withGlobalTauri=true）：
- 全局对象 window.__TAURI__.core.invoke(command, args) 调用后端；window.__TAURI__.event.listen("log", handler) 订阅日志事件。事件 payload: { level: "info"|"step"|"ok"|"warn"|"error", message: string }。
- 命令 get_status() 无参数，返回 { enabled, installed, installPath, version, backupReady, payloadReady, elevated, installedSha256, payloadSha256 }（camelCase）。
- 命令 set_enabled(enabled: boolean) 返回同样的 Status；调用期间后端会陆续 emit "log" 事件。

请创建：
1) installer/ui/index.html：完整独立页面（不依赖外部 CDN/字体/框架），中文界面。布局：顶部标题 "LiteLoaderCC" + 副标题 "Claude Desktop 注入器"；中间卡片：
   - 大号状态徽章 #status-badge（已注入 / 未注入 / 检测中 / 处理中）
   - 一行安装信息：版本、安装路径（可截断/换行）
   - 一个显眼的开关（checkbox + 自定义滑动开关样式），id="inject-toggle"，旁边标签 #toggle-label（开启注入 / 已注入，点按关闭 / 正在处理... 等动态文案）
   - 开关下方小字提示：开启后自动备份原版并注入插件加载器；关闭会从备份恢复原版。修改后需重启 Claude（请从开始菜单/快捷方式启动）。
   - 下方日志面板：标题 "运行日志" + 清空按钮 #clear-log；滚动区域 #log-panel（role="log", aria-live="polite"），等宽字体，每行时间 [HH:MM:SS]、级别颜色、消息。自动滚动到底部。
   - 引入 ./styles.css 与 ./main.js（defer 或末尾）。
   页面在 WebView2 中加载，无需后端模板。
2) installer/ui/styles.css：深色现代简洁风格（深灰蓝背景、卡片圆角、橙色/青绿点缀），窗口宽度 640 左右自适应；开关要有滑动动画；日志面板固定高度约 300px 可滚动；等宽字体用 Consolas/monospace 回退；错误红、成功绿、警告黄、step 蓝。不要用外部资源。
3) installer/ui/main.js：原生 JS（无 import/require/打包）：
   - 启动时检查 window.__TAURI__，若不存在则日志显示错误。
   - 注册 await window.__TAURI__.event.listen("log", (event) => appendLog(event.payload.level, event.payload.message))。
   - 定义 appendLog(level,message)：时间戳，安全地用 textContent 创建 DOM，避免 innerHTML 注入；最多保留 500 条；自动滚动底部。
   - loadStatus()：invoke("get_status")，更新徽章、版本/路径、switch.checked = status.enabled、disabled 状态（未安装/payload缺失/elevated false 时禁用开关并显示原因）。不要把 installedSha256/payloadSha256 长串显示出来，可放 title。
   - switch change 事件：用户切换时先禁用开关、显示“处理中…”徽章、appendLog info 提示，然后 await invoke("set_enabled", { enabled: toggle.checked })；成功则用返回的 Status 刷新 UI 并 appendLog ok；失败则 appendLog error 并恢复 switch 到之前的 enabled 状态（重新 get_status 或保存 prevEnabled）。finally 恢复可交互。
   - 防重复提交：isBusy 标志。
   - clear 按钮清空日志面板。
   - 页面加载完成 appendLog info "安装器就绪，正在读取状态..."。
4) installer/README.md（中文，面向开发者/用户）：项目简介、界面功能（开关 ON=注入、OFF=恢复）、工作原理五步（定位、备份、takeown/icacls、fuse patch、写入 payload）、目录结构、构建前置（Rust、Node、WebView2、npx @tauri-apps/cli@2 build 或 cargo tauri）、payload 放在 installer/src-tauri/resources/app-patched.asar（由 lab 构建产出，不入库）、备份位置 %APPDATA%/LiteLoaderCC/backup、用户插件目录 %APPDATA%/LiteLoaderCC/plugins、必须以管理员运行（manifest requireAdministrator）、注意事项（Store 更新会覆盖补丁，先关闭开关再更新；关闭恢复原版文件但 owner 保持 Administrators；通过开始菜单/执行别名启动 Claude，别直接运行 app/claude.exe）。
5) 可再写 installer/ui/favicon 不需要；不要生成二进制图标（由主代理生成）。
完成后用 read_file 回读确认，finish 中文总结。`,
  },
];
