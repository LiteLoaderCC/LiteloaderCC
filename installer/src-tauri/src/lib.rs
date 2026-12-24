use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};

#[cfg(target_os = "windows")]
mod windows;
#[cfg(target_os = "windows")]
use windows as platform;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
use macos as platform;

#[derive(Debug, Clone, Copy)]
enum Action {
    Status,
    Enable,
    Disable,
}

/// Serializes helper runs so two actions never touch the installation at once.
static HELPER_LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    #[serde(flatten)]
    details: platform::Details,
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
        platform::run(&app, action).map(|status| Response {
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
async fn set_enabled(app: AppHandle, enabled: bool) -> Result<Response, String> {
    dispatch(
        app,
        if enabled {
            Action::Enable
        } else {
            Action::Disable
        },
    )
    .await
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_status,
            set_enabled,
            #[cfg(target_os = "macos")]
            macos::reveal_installation
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
