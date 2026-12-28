//! Settings shared with the loader. Keep the location in sync with `loader/settings.cjs`.
use serde_json::{Map, Value};
use std::{
    env, fs, io,
    path::{Path, PathBuf},
};
use tauri::{AppHandle, Manager};

pub(super) fn env_path(name: &str) -> Option<PathBuf> {
    env::var_os(name).filter(|v| !v.is_empty()).map(PathBuf::from)
}

pub(super) fn data_root(app: &AppHandle) -> Result<PathBuf, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    let base = if cfg!(target_os = "macos") {
        home.join("Library/Application Support")
    } else if cfg!(target_os = "linux") {
        env_path("XDG_CONFIG_HOME").filter(|p| p.is_absolute()).unwrap_or_else(|| home.join(".config"))
    } else {
        env_path("APPDATA").unwrap_or_else(|| home.join("AppData").join("Roaming"))
    };
    Ok(base.join("LiteLoaderCC"))
}

pub(super) fn load(root: &Path) -> Result<Map<String, Value>, String> {
    match fs::read_to_string(root.join("settings.json")) {
        Ok(text) => serde_json::from_str(text.trim_start_matches('\u{feff}'))
            .map_err(|e| format!("设置文件无法解析，{e}")),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Map::new()),
        Err(e) => Err(format!("无法读取设置，{e}")),
    }
}

/// Saves or removes one setting. The others are kept.
pub(super) fn save(root: &Path, key: &str, value: Option<&str>) -> Result<(), String> {
    let mut settings = load(root)?;
    match value {
        Some(value) => {
            settings.insert(key.into(), value.into());
        }
        None => {
            settings.remove(key);
        }
    }
    let text = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    let temp = root.join("settings.json.tmp");
    fs::create_dir_all(root)
        .and_then(|_| fs::write(&temp, text + "\n"))
        .and_then(|_| fs::rename(&temp, root.join("settings.json")))
        .map_err(|e| format!("无法保存设置，{e}"))
}
