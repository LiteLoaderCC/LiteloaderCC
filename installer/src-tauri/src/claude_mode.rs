//! Switches Claude Desktop between a Claude subscription and a third-party API.
//!
//! Both choices live in the `-3p` data folder, whichever mode is active. Only the
//! `deploymentMode` key is written; connection settings and credentials are not read.
use super::{
    macos::{ensure_closed, Install},
    plugin_home, Data,
};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::{
    fs, io,
    path::{Path, PathBuf},
};
use tauri::{AppHandle, Manager};

const KEY: &str = "deploymentMode";
const POLICY: &str = "com.anthropic.claudefordesktop.plist";

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub(super) enum Mode {
    #[serde(rename = "1p")]
    Subscription,
    #[serde(rename = "3p")]
    ThirdParty,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct ClaudeMode {
    mode: Mode,
    /// A third-party connection is set up, so the mode can be changed.
    configured: bool,
    /// An administrator's policy decides the mode.
    managed: bool,
}

/// Follows the "separate data" option of the plugin-enabled Claude.
fn data_folder(app: &AppHandle, install: &Install) -> Result<PathBuf, String> {
    let separate = install
        .active()?
        .is_some_and(|(_, marker)| marker.launch.data == Data::Separate);
    let base = if separate {
        plugin_home::data_root(app)?
    } else {
        let home = app.path().home_dir().map_err(|e| e.to_string())?;
        home.join("Library/Application Support")
    };
    Ok(base.join("Claude-3p"))
}

fn is_managed(root: &Path) -> bool {
    let users = fs::read_dir(root).into_iter().flatten().flatten().map(|e| e.path());
    users.chain([root.to_owned()]).any(|dir| dir.join(POLICY).exists())
}

fn load(file: &Path) -> Result<Map<String, Value>, String> {
    match fs::read_to_string(file) {
        Ok(text) => serde_json::from_str(text.trim_start_matches('\u{feff}'))
            .map_err(|e| format!("Claude 的配置文件无法解析，{e}")),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Map::new()),
        Err(e) => Err(format!("无法读取 Claude 的配置，{e}")),
    }
}

fn is_configured(folder: &Path) -> Result<bool, String> {
    let library = folder.join("configLibrary");
    let meta = load(&library.join("_meta.json"))?;
    Ok(meta
        .get("appliedId")
        .and_then(Value::as_str)
        .is_some_and(|id| !id.is_empty() && library.join(format!("{id}.json")).is_file()))
}

fn read(folder: &Path, managed: bool) -> Result<ClaudeMode, String> {
    let configured = is_configured(folder)?;
    let config = load(&folder.join("claude_desktop_config.json"))?;
    // Claude uses a configured connection unless the subscription was chosen.
    let subscription = !configured || config.get(KEY).is_some_and(|v| v == "1p");
    let mode = if subscription { Mode::Subscription } else { Mode::ThirdParty };
    Ok(ClaudeMode { mode, configured, managed })
}

fn write(folder: &Path, mode: Mode) -> Result<(), String> {
    let file = folder.join("claude_desktop_config.json");
    let mut config = load(&file)?;
    config.insert(KEY.into(), serde_json::to_value(mode).map_err(|e| e.to_string())?);
    let text = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    let temp = folder.join("claude_desktop_config.json.llcc-tmp");
    let save = || {
        fs::write(&temp, text)?;
        if let Ok(metadata) = fs::metadata(&file) {
            fs::set_permissions(&temp, metadata.permissions())?;
        }
        fs::rename(&temp, &file)
    };
    save().map_err(|e: io::Error| {
        let _ = fs::remove_file(&temp);
        format!("无法保存 Claude 的配置，{e}")
    })
}

fn current(app: &AppHandle) -> Result<ClaudeMode, String> {
    let folder = data_folder(app, &Install::locate(app)?)?;
    read(&folder, is_managed(Path::new("/Library/Managed Preferences")))
}

#[tauri::command]
pub(super) async fn get_claude_mode(app: AppHandle) -> Result<ClaudeMode, String> {
    current(&app)
}

#[tauri::command]
pub(super) async fn set_claude_mode(app: AppHandle, mode: Mode) -> Result<ClaudeMode, String> {
    let state = current(&app)?;
    if state.managed {
        return Err("Claude 的模式由管理员统一配置，无法在这里切换".into());
    }
    if !state.configured {
        return Err("尚未在 Claude 中配置第三方推理".into());
    }
    let install = Install::locate(&app)?;
    // A running Claude would overwrite the file with its own copy.
    for path in install.original.iter().chain([&install.copy]) {
        ensure_closed(path)?;
    }
    write(&data_folder(&app, &install)?, mode)?;
    current(&app)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    #[test]
    fn switches_mode_and_keeps_everything_else() {
        let root = std::env::temp_dir().join(format!("llcc-mode-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("configLibrary")).unwrap();
        let file = root.join("claude_desktop_config.json");
        let original = r#"{"z":1,"preferences":{"b":true,"a":[1.5]},"deploymentMode":"3p","m":"中"}"#;
        fs::write(&file, original).unwrap();
        fs::set_permissions(&file, fs::Permissions::from_mode(0o600)).unwrap();

        let state = read(&root, false).unwrap();
        assert_eq!((state.mode, state.configured), (Mode::Subscription, false));
        fs::write(root.join("configLibrary/_meta.json"), r#"{"appliedId":"x","entries":[]}"#).unwrap();
        assert!(!read(&root, false).unwrap().configured);
        fs::write(root.join("configLibrary/x.json"), "{}").unwrap();
        assert_eq!(read(&root, false).unwrap().mode, Mode::ThirdParty);

        write(&root, Mode::Subscription).unwrap();
        assert_eq!(read(&root, false).unwrap().mode, Mode::Subscription);
        assert_eq!(fs::metadata(&file).unwrap().permissions().mode() & 0o777, 0o600);
        write(&root, Mode::ThirdParty).unwrap();
        // Same content and key order as before.
        let compact: Value = serde_json::from_str(&fs::read_to_string(&file).unwrap()).unwrap();
        assert_eq!(compact.to_string(), original);

        fs::write(&file, "{oops").unwrap();
        assert!(write(&root, Mode::Subscription).is_err());
        assert_eq!(fs::read_to_string(&file).unwrap(), "{oops");
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn detects_machine_and_user_policies() {
        let root = std::env::temp_dir().join(format!("llcc-policy-{}", std::process::id()));
        fs::create_dir_all(root.join("someone")).unwrap();
        assert!(!is_managed(&root) && !is_managed(&root.join("missing")));
        fs::write(root.join("someone").join(POLICY), "").unwrap();
        assert!(is_managed(&root));
        fs::remove_dir_all(&root).unwrap();
    }
}
