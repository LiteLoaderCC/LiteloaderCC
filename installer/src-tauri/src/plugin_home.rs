//! User plugin directory. Keep the rules in sync with `loader/plugin-home.cjs`.
use super::{
    builtin_plugins,
    settings::{self, data_root, env_path, load},
};
use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};
use tauri::{AppHandle, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

const KEY: &str = "pluginHome";

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct PluginHome {
    pub(super) path: PathBuf,
    /// `env`, `custom` or `default`.
    source: &'static str,
    /// Why the saved settings were ignored, if they were.
    warning: Option<String>,
}

fn resolve(root: &Path, from_env: Option<PathBuf>) -> PluginHome {
    if let Some(path) = from_env {
        return PluginHome { path, source: "env", warning: None };
    }
    let (saved, mut warning) = match load(root) {
        Ok(mut settings) => (settings.remove(KEY).filter(|v| !v.is_null()), None),
        Err(e) => (None, Some(e)),
    };
    if let Some(value) = saved {
        match value.as_str().map(PathBuf::from).filter(|p| p.is_absolute()) {
            Some(path) => return PluginHome { path, source: "custom", warning: None },
            None => warning = Some("已保存的插件目录无效，使用默认目录".into()),
        }
    }
    PluginHome { path: root.join("plugins"), source: "default", warning }
}

/// Saves the directory, or removes it to return to the default.
fn save(root: &Path, path: Option<&Path>) -> Result<(), String> {
    let value = path.map(|p| p.to_str().ok_or("目录名包含无法保存的字符")).transpose()?;
    settings::save(root, KEY, value)
}

pub(super) fn current(app: &AppHandle) -> Result<PluginHome, String> {
    Ok(resolve(&data_root(app)?, env_path("CLAUDE_PLUGIN_HOME")))
}

/// Switches the directory. The shipped plugins follow if the old one has them,
/// because they are otherwise only copied when the injection is enabled.
fn change(app: &AppHandle, path: Option<&Path>) -> Result<PluginHome, String> {
    let had_builtin = builtin_plugins::present(&current(app)?.path);
    save(&data_root(app)?, path)?;
    if had_builtin {
        builtin_plugins::install(app);
    }
    current(app)
}

#[tauri::command]
pub(super) async fn get_plugin_home(app: AppHandle) -> Result<PluginHome, String> {
    current(&app)
}

/// Returns `None` when the user cancels the folder picker.
#[tauri::command]
pub(super) async fn choose_plugin_home(
    app: AppHandle,
    window: WebviewWindow,
    title: String,
) -> Result<Option<PluginHome>, String> {
    let mut dialog = app.dialog().file().set_title(title).set_parent(&window);
    let start = current(&app)?.path;
    if start.is_dir() {
        dialog = dialog.set_directory(start);
    }
    let Some(picked) = dialog.blocking_pick_folder() else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    if path.join("plugin.json").is_file() {
        return Err("选中的是单个插件，请选择它的上一级目录".into());
    }
    change(&app, Some(&path)).map(Some)
}

#[tauri::command]
pub(super) async fn reset_plugin_home(app: AppHandle) -> Result<PluginHome, String> {
    change(&app, None)
}

#[tauri::command]
pub(super) async fn open_plugin_home(app: AppHandle) -> Result<(), String> {
    let path = current(&app)?.path;
    fs::create_dir_all(&path).map_err(|e| format!("无法创建插件目录，{e}"))?;
    let opener = if cfg!(target_os = "windows") {
        "explorer.exe"
    } else if cfg!(target_os = "macos") {
        "/usr/bin/open"
    } else {
        "xdg-open"
    };
    let mut child = Command::new(opener)
        .arg(&path)
        .spawn()
        .map_err(|e| format!("无法打开插件目录，{e}"))?;
    // explorer.exe reports failure even on success, so the exit code is not used.
    let _ = child.wait();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;

    fn temp_root(name: &str) -> PathBuf {
        let root = env::temp_dir().join(format!("llcc-home-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        root
    }

    #[test]
    fn saves_and_resets_without_losing_other_settings() {
        let root = temp_root("roundtrip");
        let custom = env::temp_dir().join("我的 插件");
        assert_eq!(resolve(&root, None).source, "default");

        save(&root, Some(&custom)).unwrap();
        let mut settings = load(&root).unwrap();
        settings.insert("other".into(), true.into());
        fs::write(root.join("settings.json"), serde_json::to_string(&settings).unwrap()).unwrap();
        let home = resolve(&root, None);
        assert_eq!((home.path, home.source), (custom, "custom"));
        assert_eq!(resolve(&root, Some("/from-env".into())).source, "env");

        save(&root, None).unwrap();
        assert_eq!(resolve(&root, None).path, root.join("plugins"));
        assert_eq!(load(&root).unwrap()["other"], true);
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn broken_settings_fall_back_and_are_not_overwritten() {
        let root = temp_root("broken");
        fs::create_dir_all(&root).unwrap();
        for text in ["{oops", r#"{"pluginHome":"relative"}"#, r#"{"pluginHome":7}"#] {
            fs::write(root.join("settings.json"), text).unwrap();
            let home = resolve(&root, None);
            assert_eq!(home.source, "default");
            assert!(home.warning.is_some());
        }
        fs::write(root.join("settings.json"), "{oops").unwrap();
        assert!(save(&root, None).is_err());
        assert_eq!(fs::read_to_string(root.join("settings.json")).unwrap(), "{oops");
        fs::remove_dir_all(&root).unwrap();
    }
}
