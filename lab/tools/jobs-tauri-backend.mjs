// Reframed backend job: internal deployment utility for our own LiteLoaderCC project.
const sys = `You are a senior Rust and Tauri v2 engineer. You are building a small internal deployment utility for the user's own LiteLoaderCC project on their own Windows machine. The utility automates maintenance operations the user already performs manually on their local test installation. Write clean, compiling Rust 2021 code for Windows MSVC using Tauri v2. Do not execute commands; only use list_dir, read_file, grep, write_file, finish. You may only write under W:/data/GithubProjects/LiteloaderCC/installer/. Finish with a concise Chinese summary.`;

const prompt = `Project root: W:/data/GithubProjects/LiteloaderCC/
Existing loader source (read-only for you): W:/data/GithubProjects/LiteloaderCC/loader/
Prebuilt archive: W:/data/GithubProjects/LiteloaderCC/lab/build/app-patched3.asar (the build copies it to installer/src-tauri/resources/app-patched.asar)
Another engineer is writing installer/ui/ files. You only create files under installer/src-tauri/.

Task: implement the Tauri backend for the LiteLoaderCC Installer, a small Windows admin utility with one toggle. All operations are local file maintenance on the user's own machine.

Create these files:
1) installer/src-tauri/Cargo.toml
   package name "liteloadercc-installer", version "0.1.0", edition "2021"; [lib] name "liteloadercc_installer_lib", crate-type ["staticlib","cdylib","rlib"].
   [build-dependencies] tauri-build = { version = "2", features = [] }
   [dependencies] tauri = { version = "2", features = [] }, serde = { version = "1", features = ["derive"] }, serde_json = "1", sha2 = "0.10".
2) installer/src-tauri/build.rs: call tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(tauri_build::WindowsAttributes::new().app_manifest(include_str!("windows-manifest.xml")))).expect("failed to run tauri-build"); use the standard Tauri v2 API. If a slightly different API is needed, use the official Tauri v2 pattern.
3) installer/src-tauri/windows-manifest.xml: requestedExecutionLevel level="requireAdministrator" uiAccess="false" with supportedOS entries.
4) installer/src-tauri/tauri.conf.json: Tauri v2 config; productName "LiteLoaderCC Installer", version "0.1.0", identifier "com.liteloadercc.installer"; build.frontendDist "../ui"; app.withGlobalTauri true; one window label "main", title "LiteLoaderCC 注入器", width 640, height 720, minWidth 560, minHeight 600, resizable true, center true; app.security.csp null; bundle.active true, bundle.targets ["nsis"], bundle.icon ["icons/icon.ico","icons/32x32.png","icons/128x128.png","icons/128x128@2x.png"], bundle.resources ["resources/app-patched.asar"].
5) installer/src-tauri/capabilities/default.json: identifier "default", windows ["main"], permissions ["core:default"].
6) installer/src-tauri/src/main.rs: #![cfg_attr(not(debug_assertions), windows_subsystem = "windows")] calling liteloadercc_installer_lib::run().
7) installer/src-tauri/src/lib.rs with the full backend, exporting pub fn run().

Frontend contract (must match exactly):
- Command get_status() -> Result<Status, String>. Status serde Serialize with rename_all="camelCase" fields: enabled: bool, installed: bool, installPath: Option<String>, version: Option<String>, backupReady: bool, payloadReady: bool, elevated: bool, installedSha256: Option<String>, payloadSha256: Option<String>. enabled means the installed app asar SHA-256 equals the payload SHA-256.
- Command set_enabled(enabled: bool) -> Result<Status, String> runs the enable or restore routine, returns fresh Status. Heavy work must run inside tauri::async_runtime::spawn_blocking so UI is not blocked.
- Event "log": after each step emit app.emit("log", LogEvent { level, message }) where level is "info" | "step" | "ok" | "warn" | "error"; use tauri::Emitter. Log messages in Chinese, concise and specific (paths, version, byte counts, state characters).

Domain facts (already verified on this machine):
- Locate app with PowerShell: powershell.exe -NoProfile -NonInteractive -Command "..." ; query Get-AppxPackage -Name Claude and output InstallLocation and Version separated by "|". The app directory is InstallLocation + "/app"; it contains claude.exe and resources/app.asar. Trim CRLF.
- User data root: %APPDATA%/LiteLoaderCC ; backup dir %APPDATA%/LiteLoaderCC/backup/<version>/ holding original claude.exe and app.asar ; plugin dir %APPDATA%/LiteLoaderCC/plugins (create_dir_all; failure only warn).
- Payload lookup order: env var LITELOADERCC_PAYLOAD; app.path().resource_dir() joined with "resources/app-patched.asar" and "app-patched.asar"; current_exe parent joined with the same two relative paths; dev fallback W:/data/GithubProjects/LiteloaderCC/lab/build/app-patched3.asar if it exists. Use first existing. app.path() needs tauri::Manager trait in scope.
- sha256_file streams 1MB chunks and returns lowercase hex. is_elevated(): run whoami.exe /groups and check stdout contains "S-1-16-12288"; false on any error.
- All external commands (powershell.exe, takeown.exe, icacls.exe, whoami.exe) on Windows must use std::os::windows::process::CommandExt::creation_flags(0x08000000) to hide console windows. Capture stdout/stderr.
- get_status(): spawn_blocking; find install (if not found return Status with installed=false rather than Err), locate payload, compute hashes, check backup files exist, check elevated. payloadReady false if missing.
- Enable routine set_enabled(true):
  a) emit step logs: check elevated (if false return Err with error log), locate install, locate payload, prepare backup. Backup rule: if backup claude.exe or app.asar missing: if installed asar hash != payload hash, copy current original claude.exe and app.asar into backup dir (create_dir_all); if already equals payload and backup missing, emit warn and continue with backupReady=false.
  b) If installed asar hash == payload hash and backup exists: log that state is already enabled, skip writing, return Status enabled=true.
  c) For both app/claude.exe and app/resources/app.asar run takeown.exe /F <path> /A, then icacls.exe <path> /grant *S-1-5-32-544:F. Log each. takeown non-zero may be warn (owner may already be Administrators); icacls failure should be error and return Err.
  d) Binary fuse configuration step on claude.exe: read all bytes. Search ASCII sentinel "dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX". If first and last index differ patch both. At pos = index + sentinel.len(): byte 0 must be b'1' (wire version), byte 1 is wire length; require length >= 6. Wire bytes start at pos+2. Index 4 is EnableEmbeddedAsarIntegrityValidation: set to b'0' (Disabled) if it was b'1'; if already b'0' log already disabled. Leave index 5 OnlyLoadAppFromAsar as b'1' (Enabled), other bytes unchanged. Write file back, re-read to verify byte[4]==b'0' and byte[5]==b'1'. Log old and new state chars. If sentinel not found or version/length wrong return Err.
  e) Stream-copy payload over app/resources/app.asar: File::open(payload), OpenOptions::new().write(true).truncate(true).open(dest), std::io::copy; log bytes. Do not load whole payload into RAM for copying.
  f) Recompute installed asar sha256; require equals payload sha256 else Err.
  g) emit ok log "注入完成，请重启 Claude 后生效（请通过开始菜单或正常快捷方式启动）". Return Status.
- Restore routine set_enabled(false):
  a) locate install and backup dir; if backup claude.exe or app.asar missing return Err("缺少原始备份，无法恢复").
  b) emit logs; if current asar hash equals backup asar hash and claude.exe bytes equal backup maybe log already original (still proceed safely).
  c) run takeown/icacls on both target paths again.
  d) std::fs::copy backup claude.exe -> app/claude.exe and backup app.asar -> app/resources/app.asar; recompute hashes and verify both equal backup hashes; log bytes.
  e) emit ok log "已恢复原版文件，请重启 Claude 后生效". Return Status enabled=false.
- Any error: emit error log and return Err(Chinese readable message). Avoid panics during commands. Use only std + crates listed. No shell string concatenation: pass arguments as separate Command args; paths may contain spaces.
- Note sync helpers should take &AppHandle for logging. Async commands can call let app_clone = app.clone(); tauri::async_runtime::spawn_blocking(move || enable_flow(&app_clone, true)).await.map_err(|e| format!("后台任务失败: {e}"))? . Because AppHandle is Send.
- After writing, use read_file to sanity-check the Rust file and finish with a summary (files written, design notes, anything uncertain).`;

export const jobs = [
  { id: 'T3-tauri-backend', system: sys, max_rounds: 22, max_tokens: 26000, prompt },
];
