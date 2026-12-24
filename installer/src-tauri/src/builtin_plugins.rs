//! Plugins shipped with the installer. They live in the plugin directory like any
//! other plugin, so changing one does not require a new `app-patched.asar`.
use super::{emit_log, plugin_home};
use include_dir::{include_dir, Dir};
use std::{fs, io, path::Path};
use tauri::AppHandle;

static PLUGINS: Dir = include_dir!("$CARGO_MANIFEST_DIR/../../builtin-plugins");

/// Overwrites the files of the shipped plugins; everything else in `home` is kept.
fn copy(home: &Path) -> io::Result<()> {
    fs::create_dir_all(home)?;
    PLUGINS.extract(home)
}

/// Runs after Claude was modified. A failure is only logged, because the
/// injection itself works without these plugins.
pub(super) fn install(app: &AppHandle) {
    let result = plugin_home::current(app)
        .and_then(|home| copy(&home.path).map_err(|e| e.to_string()));
    match result {
        Ok(()) => emit_log(app, "ok", "内置插件已复制到插件目录"),
        Err(e) => emit_log(app, "warn", &format!("无法复制内置插件，{e}")),
    }
}

/// Whether an earlier `install` used this directory.
pub(super) fn present(home: &Path) -> bool {
    PLUGINS.dirs().any(|plugin| home.join(plugin.path()).join("plugin.json").is_file())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replaces_shipped_plugins_and_keeps_the_rest() {
        let home = std::env::temp_dir().join(format!("llcc-builtin-{}", std::process::id()));
        let _ = fs::remove_dir_all(&home);
        assert!(!present(&home));
        copy(&home).unwrap();
        assert!(present(&home));

        let shipped = home.join("login-notice/renderer.js");
        let own = home.join("my-plugin/plugin.json");
        let original = fs::read(&shipped).unwrap();
        fs::write(&shipped, "outdated").unwrap();
        fs::create_dir_all(own.parent().unwrap()).unwrap();
        fs::write(&own, "mine").unwrap();
        copy(&home).unwrap();
        assert_eq!(fs::read(&shipped).unwrap(), original);
        assert_eq!(fs::read_to_string(&own).unwrap(), "mine");
        fs::remove_dir_all(&home).unwrap();
    }

    #[test]
    fn every_shipped_plugin_has_a_matching_manifest() {
        assert!(PLUGINS.dirs().count() > 0);
        for plugin in PLUGINS.dirs() {
            let manifest = plugin.get_file(plugin.path().join("plugin.json")).unwrap();
            let manifest: serde_json::Value = serde_json::from_slice(manifest.contents()).unwrap();
            assert_eq!(manifest["id"].as_str(), plugin.path().to_str());
        }
    }
}
