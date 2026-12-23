use std::{
    fs,
    io::{self, BufRead, BufReader, Read},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{self, Command, Stdio},
    sync::Mutex,
    thread,
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const SCRIPT_NAME: &str = "liteloadercc-installer.ps1";
const PAYLOAD_NAME: &str = "app-patched.asar";
const SCRIPT_ENV: &str = "LITELOADERCC_SCRIPT";
const PAYLOAD_ENV: &str = "LITELOADERCC_PAYLOAD";
const DEV_RESOURCES: &str =
    "W:/data/GithubProjects/LiteloaderCC/installer/src-tauri/resources";

/// Serializes helper runs so two actions never touch the installation at once.
static HELPER_LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub enabled: bool,
    pub installed: bool,
    pub install_path: Option<String>,
    pub version: Option<String>,
    pub backup_ready: bool,
    pub payload_ready: bool,
    pub elevated: bool,
    pub installed_sha256: Option<String>,
    pub payload_sha256: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
struct LogEvent {
    level: String,
    message: String,
}

/// Removes the status file on every exit path.
struct TempFile(PathBuf);

impl Drop for TempFile {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

fn emit_log(app: &AppHandle, level: &str, message: &str) {
    let _ = app.emit(
        "log",
        LogEvent {
            level: level.to_owned(),
            message: message.to_owned(),
        },
    );
}

/// Emits an error log and returns the same message for use in `Err`.
fn report_error(app: &AppHandle, message: String) -> String {
    emit_log(app, "error", &message);
    message
}

/// Windows PowerShell 5.1 does not accept verbatim (`\\?\`) paths for `-File`.
fn strip_verbatim(path: PathBuf) -> PathBuf {
    let text = path.to_string_lossy();
    if let Some(rest) = text.strip_prefix(r"\\?\UNC\") {
        return PathBuf::from(format!(r"\\{rest}"));
    }
    if let Some(rest) = text.strip_prefix(r"\\?\") {
        return PathBuf::from(rest);
    }
    drop(text);
    path
}

fn locate(app: &AppHandle, env_name: &str, file_name: &str) -> Option<PathBuf> {
    let mut candidates = Vec::new();

    if let Some(path) = std::env::var_os(env_name).filter(|value| !value.is_empty()) {
        candidates.push(PathBuf::from(path));
    }
    if let Ok(dir) = app.path().resource_dir() {
        candidates.push(dir.join("resources").join(file_name));
        candidates.push(dir.join(file_name));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("resources").join(file_name));
            candidates.push(dir.join(file_name));
        }
    }
    candidates.push(Path::new(DEV_RESOURCES).join(file_name));

    candidates
        .into_iter()
        .find(|path| path.is_file())
        .map(strip_verbatim)
}

fn status_file_path() -> PathBuf {
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis())
        .unwrap_or_default();
    std::env::temp_dir().join(format!(
        "liteloadercc-installer-{}-{}.json",
        process::id(),
        millis
    ))
}

/// Calls `handle` for each non-blank line as it arrives, tolerating invalid UTF-8.
fn for_each_line<R: Read>(reader: R, mut handle: impl FnMut(&str)) -> io::Result<()> {
    let mut reader = BufReader::new(reader);
    let mut buffer = Vec::new();
    loop {
        buffer.clear();
        if reader.read_until(b'\n', &mut buffer)? == 0 {
            return Ok(());
        }
        let text = String::from_utf8_lossy(&buffer);
        let line = text
            .trim_start_matches('\u{feff}')
            .trim_end_matches(['\r', '\n']);
        if !line.trim().is_empty() {
            handle(line);
        }
    }
}

/// Parses `LEVEL|message`; anything else is treated as an info message.
fn parse_line(line: &str) -> (&'static str, &str) {
    if let Some((level, message)) = line.split_once('|') {
        let level = level.trim();
        for known in ["info", "step", "ok", "warn", "error"] {
            if level.eq_ignore_ascii_case(known) {
                return (known, message);
            }
        }
    }
    ("info", line)
}

fn read_status(path: &Path) -> Result<Status, String> {
    let bytes = fs::read(path).map_err(|error| {
        if error.kind() == io::ErrorKind::NotFound {
            "安装辅助脚本未生成状态文件".to_owned()
        } else {
            format!("读取状态文件失败: {error}")
        }
    })?;
    // Windows PowerShell 5.1 writes a BOM with `-Encoding UTF8`.
    let json = bytes
        .strip_prefix(b"\xef\xbb\xbf")
        .unwrap_or(bytes.as_slice());
    serde_json::from_slice(json).map_err(|error| format!("解析状态文件失败: {error}"))
}

fn run_helper(app: &AppHandle, action: &str) -> Result<Status, String> {
    let _guard = HELPER_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    let script = locate(app, SCRIPT_ENV, SCRIPT_NAME)
        .ok_or_else(|| report_error(app, format!("未找到安装辅助脚本: {SCRIPT_NAME}")))?;
    let payload = locate(app, PAYLOAD_ENV, PAYLOAD_NAME).unwrap_or_default();

    let status_file = TempFile(status_file_path());
    let _ = fs::remove_file(&status_file.0);

    let mut child = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass"])
        .arg("-File")
        .arg(&script)
        .args(["-Action", action])
        .arg("-PayloadFile")
        .arg(&payload)
        .arg("-StatusFile")
        .arg(&status_file.0)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|error| report_error(app, format!("启动 PowerShell 失败: {error}")))?;

    // Drain stderr on its own thread so neither pipe can fill up and deadlock.
    let stderr_thread = child.stderr.take().map(|stderr| {
        let app = app.clone();
        thread::spawn(move || {
            // PowerShell puts the useful text first and position details after it.
            let mut first_line = None;
            let result = for_each_line(stderr, |line| {
                emit_log(&app, "warn", line);
                first_line.get_or_insert_with(|| line.to_owned());
            });
            if let Err(error) = result {
                emit_log(&app, "warn", &format!("读取脚本错误输出失败: {error}"));
            }
            first_line
        })
    });

    let mut last_error = None;
    if let Some(stdout) = child.stdout.take() {
        let result = for_each_line(stdout, |line| {
            let (level, message) = parse_line(line);
            emit_log(app, level, message);
            if level == "error" {
                last_error = Some(message.to_owned());
            }
        });
        if let Err(error) = result {
            emit_log(app, "warn", &format!("读取脚本输出失败: {error}"));
        }
    }

    let wait_result = child.wait();
    let stderr_line = stderr_thread.and_then(|handle| handle.join().ok().flatten());
    let exit = wait_result
        .map_err(|error| report_error(app, format!("等待 PowerShell 退出失败: {error}")))?;

    if exit.success() {
        return read_status(&status_file.0).map_err(|message| report_error(app, message));
    }

    // An error line from the script has already been logged.
    if let Some(message) = last_error {
        return Err(message);
    }
    let message = stderr_line.unwrap_or_else(|| match exit.code() {
        Some(code) => format!("helper exited with code {code}"),
        None => "helper exited without an exit code".to_owned(),
    });
    Err(report_error(app, message))
}

async fn run_helper_async(app: AppHandle, action: &'static str) -> Result<Status, String> {
    tauri::async_runtime::spawn_blocking(move || run_helper(&app, action))
        .await
        .map_err(|error| format!("后台任务失败: {error}"))?
}

#[tauri::command]
async fn get_status(app: AppHandle) -> Result<Status, String> {
    run_helper_async(app, "status").await
}

#[tauri::command]
async fn set_enabled(app: AppHandle, enabled: bool) -> Result<Status, String> {
    run_helper_async(app, if enabled { "enable" } else { "disable" }).await
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_status, set_enabled])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
