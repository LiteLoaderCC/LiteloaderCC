// Tauri backend (Rust) that delegates work to a bundled PowerShell helper and streams its log lines.
const sys = `You are a senior Rust and Tauri v2 engineer. You are building the backend for a small internal Windows desktop utility. The Rust side is a thin, reliable process runner: it locates a bundled PowerShell script and a payload file, runs the script hidden, streams structured stdout lines to the UI as log events, and reads a JSON status file. Write clean compiling Rust 2021 code for Windows MSVC using Tauri v2. You may only write under W:/data/GithubProjects/LiteloaderCC/installer/. Use list_dir, read_file, grep, write_file, finish as needed. Finish with a concise Chinese summary.`;

const prompt = `Project root: W:/data/GithubProjects/LiteloaderCC/
Another engineer wrote installer/ui/ (HTML/CSS/JS). Do not modify installer/ui/ or installer/README.md. You only create files under installer/src-tauri/.

Create:
1) installer/src-tauri/Cargo.toml
   package name "liteloadercc-installer", version "0.1.0", edition "2021"; [lib] name "liteloadercc_installer_lib", crate-type ["staticlib","cdylib","rlib"].
   [build-dependencies] tauri-build = { version = "2", features = [] }
   [dependencies] tauri = { version = "2", features = [] }, serde = { version = "1", features = ["derive"] }, serde_json = "1".
2) installer/src-tauri/build.rs: standard Tauri v2 build script with a custom Windows manifest:
   fn main() { tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(tauri_build::WindowsAttributes::new().app_manifest(include_str!("windows-manifest.xml")))).expect("failed to run tauri-build"); }
   If Tauri v2 uses slightly different helper names, use the official documented pattern.
3) installer/src-tauri/windows-manifest.xml: requestedExecutionLevel level="requireAdministrator" uiAccess="false", plus supportedOS entries for Windows 10/11.
4) installer/src-tauri/tauri.conf.json (Tauri v2):
   productName "LiteLoaderCC Installer", version "0.1.0", identifier "com.liteloadercc.installer"
   build.frontendDist "../ui"
   app.withGlobalTauri true; one window: label "main", title "LiteLoaderCC 注入器", width 640, height 720, minWidth 560, minHeight 600, resizable true, center true
   app.security.csp null
   bundle.active true, bundle.targets ["nsis"], bundle.icon ["icons/icon.ico","icons/32x32.png","icons/128x128.png","icons/128x128@2x.png"], bundle.resources ["resources/app-patched.asar","resources/liteloadercc-installer.ps1"]
5) installer/src-tauri/capabilities/default.json: { "$schema": "../gen/schemas/desktop-schema.json", "identifier": "default", "description": "default capability", "windows": ["main"], "permissions": ["core:default"] }.
6) installer/src-tauri/src/main.rs: #![cfg_attr(not(debug_assertions), windows_subsystem = "windows")] fn main() { liteloadercc_installer_lib::run() }
7) installer/src-tauri/src/lib.rs: full backend with pub fn run().

Frontend contract (already written, must match exactly):
- get_status() -> Result<Status, String>
- set_enabled(enabled: bool) -> Result<Status, String>
- event "log" emits LogEvent { level: String, message: String } where level is "info"|"step"|"ok"|"warn"|"error"; use tauri::Emitter and app.emit("log", ev).
- Status struct Serialize+Deserialize+Clone, #[serde(rename_all="camelCase")]: enabled: bool, installed: bool, install_path: Option<String>, version: Option<String>, backup_ready: bool, payload_ready: bool, elevated: bool, installed_sha256: Option<String>, payload_sha256: Option<String>.

Design: the Rust backend delegates the actual maintenance work to a PowerShell helper script. Protocol:
- Helper script name: liteloadercc-installer.ps1. Locate it at runtime: env override LITELOADERCC_SCRIPT if set and exists; else app.path().resource_dir() candidates "resources/liteloadercc-installer.ps1" and "liteloadercc-installer.ps1"; else current_exe parent + same two names; else dev fallback W:/data/GithubProjects/LiteloaderCC/installer/src-tauri/resources/liteloadercc-installer.ps1. Use first existing. Use tauri::Manager for app.path().
- Payload file name app-patched.asar. Locate: env LITELOADERCC_PAYLOAD; then resource_dir + "resources/app-patched.asar" and "app-patched.asar"; current_exe parent + same; dev fallback W:/data/GithubProjects/LiteloaderCC/installer/src-tauri/resources/app-patched.asar. First existing (may be absent for status, pass empty/None).
- Invoke (hidden window via std::os::windows::process::CommandExt::creation_flags(0x08000000)):
  powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File <script> -Action <status|enable|disable> -PayloadFile <payload or ""> -StatusFile <temp json path>
- stdout lines have format LEVEL|message (split once at first '|'), LEVEL in info|step|ok|warn|error. For each line emit a "log" event immediately (stream in real time, do not wait for process exit). Lines without '|' can be emitted as info. stderr lines emit as error or warn. Blank lines skip.
- The script writes a Status object as UTF-8 JSON (camelCase fields) to StatusFile before exiting. Use a unique temp file per invocation: std::env::temp_dir().join(format!("liteloadercc-installer-{}-{}.json", process::id(), timestamp millis)); remove if exists before running.
- After process exits: read and parse StatusFile if present. If exit code == 0: return Ok(status) (if status missing return Err describing missing status). If exit code != 0: emit error log if last lines did not already, return Err(last error line or "helper exited with code N"). Always clean up StatusFile best effort.
- get_status(): status action runs the helper with -Action status. On failure maybe return Err(String) - frontend handles error logs. Could optionally if helper missing return Err with clear Chinese message "未找到安装辅助脚本: ...".
- set_enabled(enabled): action is "enable" when true else "disable"; both commands must be async fn and run the blocking process inside tauri::async_runtime::spawn_blocking(move || run_helper(&app_handle, action, enabled?)).await.map_err(...)? . AppHandle is Send.
- Streaming: inside spawn_blocking take child.stdout and child.stderr. Spawn a std::thread for stderr reading lines and emitting log events via cloned AppHandle. On current thread read stdout with BufReader::lines() emit events; then wait child; join stderr thread. Avoid deadlock. Handle invalid UTF-8 gracefully (lines() requires UTF8; use read_until b'\n' + String::from_utf8_lossy if needed).
- PowerShell output encoding: Windows PowerShell 5.1 stdout redirected defaults to OEM/UTF-16? To be safe, pass -OutputFormat Text? Actually with -File and redirection PowerShell writes in console output encoding; Chinese may garble if default code page. Add at start of invocation arguments: -Command with [Console]::OutputEncoding? Simpler keep -File; our helper script will set $OutputEncoding and [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false) at top. Rust read stdout as UTF-8 String::from_utf8_lossy via raw bytes read_until. Good.
- Read stdout raw bytes using BufReader<ChildStdout>.read_until(b'\n', &mut buf), trim CRLF, decode with String::from_utf8_lossy. Same stderr.
- Log event messages can be passed through as-is from script. For backend-generated errors emit error log before returning Err.
- run() builds tauri::Builder::default().invoke_handler(tauri::generate_handler![get_status, set_enabled]).run(tauri::generate_context!()).expect("error while running tauri application");
- Keep code dependency-light (std + tauri + serde + serde_json only). No unwrap on runtime operations.
- After writing, read_file back the Rust source to ensure balanced braces. Finish with summary.`;

export const jobs = [
  { id: 'T4-tauri-runner', system: sys, max_rounds: 20, max_tokens: 26000, prompt },
];
