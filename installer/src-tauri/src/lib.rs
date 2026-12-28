use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};

#[cfg(any(target_os = "windows", target_os = "linux"))]
mod asar;
mod builtin_plugins;
#[cfg(target_os = "macos")]
mod bundle;
#[cfg(target_os = "macos")]
mod claude_mode;
#[cfg(target_os = "macos")]
mod drawer;
#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "linux")]
use linux as platform;
mod plugin_home;
mod proxy;
mod settings;
#[cfg(target_os = "windows")]
mod windows;
#[cfg(target_os = "windows")]
use windows as platform;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
use macos as platform;

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Target {
    #[default]
    InPlace,
    Copy,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Data {
    #[default]
    Shared,
    Separate,
}

/// How plugins are enabled. Windows and Linux always modify the installed app.
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
struct Launch {
    target: Target,
    data: Data,
}

#[derive(Debug, Clone, Copy)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
enum Action {
    Status,
    Enable(Launch),
    Disable,
}

/// Serializes helper runs so two actions never touch the installation at once.
static HELPER_LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    #[serde(flatten)]
    details: platform::Details,
    #[serde(default)]
    pub enabled: bool,
    pub installed: bool,
    pub install_path: Option<String>,
    pub version: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
struct LogEvent {
    level: String,
    message: String,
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

#[derive(Serialize)]
struct Response {
    mode: &'static str,
    #[serde(flatten)]
    status: Status,
}

async fn dispatch(app: AppHandle, action: Action) -> Result<Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = HELPER_LOCK.lock().unwrap_or_else(|p| p.into_inner());
        let status = platform::run(&app, action)?;
        if matches!(action, Action::Enable(_)) && status.enabled {
            builtin_plugins::install(&app);
        }
        Ok(Response {
            mode: platform::MODE,
            status,
        })
    })
    .await
    .map_err(|error| format!("后台任务失败 {error}"))?
}

#[tauri::command]
async fn get_status(app: AppHandle) -> Result<Response, String> {
    dispatch(app, Action::Status).await
}

#[tauri::command]
async fn set_enabled(
    app: AppHandle,
    enabled: bool,
    launch: Option<Launch>,
) -> Result<Response, String> {
    dispatch(
        app,
        if enabled {
            Action::Enable(launch.unwrap_or_default())
        } else {
            Action::Disable
        },
    )
    .await
}

pub fn run() {
    #[cfg(target_os = "linux")]
    if let Some(code) = linux::helper() {
        std::process::exit(code);
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            get_status,
            set_enabled,
            plugin_home::get_plugin_home,
            plugin_home::choose_plugin_home,
            plugin_home::reset_plugin_home,
            plugin_home::open_plugin_home,
            proxy::get_proxy,
            proxy::set_proxy,
            #[cfg(target_os = "macos")]
            macos::reveal_installation,
            #[cfg(target_os = "macos")]
            claude_mode::get_claude_mode,
            #[cfg(target_os = "macos")]
            claude_mode::set_claude_mode,
            #[cfg(target_os = "macos")]
            drawer::set_drawer
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
