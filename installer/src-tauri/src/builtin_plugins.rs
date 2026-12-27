//! Plugins shipped with the installer. They live in the plugin directory like any
//! other plugin and are not part of the modified Claude.
use super::{emit_log, plugin_home};
use include_dir::{include_dir, Dir};
use serde_json::Value;
use std::{fs, io, path::Path};
use tauri::AppHandle;

// Collected from the repository's builtin-plugins/ by build.rs.
static PLUGINS: Dir = include_dir!("$OUT_DIR/builtin-plugins");

/// What happened to one shipped plugin. Versions are as written in plugin.json.
#[derive(Debug, PartialEq)]
enum Outcome {
    Added { version: String },
    Updated { from: String, version: String },
    /// The installed one is as new as the shipped one, or newer.
    Kept { installed: String, version: String },
}

/// `1.2.3` as numbers; anything after a `-` or `+` is ignored.
fn parse_version(text: &str) -> Option<[u64; 3]> {
    let core = text.split(['-', '+']).next()?;
    let mut numbers = core.split('.').map(|n| n.parse().ok());
    let version = [numbers.next()??, numbers.next()??, numbers.next()??];
    numbers.next().is_none().then_some(version)
}

fn version_of(manifest: &[u8]) -> Option<String> {
    let text = manifest.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(manifest);
    let manifest: Value = serde_json::from_slice(text).ok()?;
    Some(manifest["version"].as_str()?.to_owned())
}

/// Writes one shipped plugin unless the installed one is at least as new. An
/// installed plugin without a readable version counts as outdated. Files that
/// are not part of the shipped plugin are kept.
fn copy_plugin(plugin: &Dir, home: &Path) -> io::Result<Outcome> {
    let manifest = plugin.path().join("plugin.json");
    let version = plugin
        .get_file(&manifest)
        .and_then(|file| version_of(file.contents()))
        .unwrap_or_default();
    let installed = match fs::read(home.join(&manifest)) {
        Ok(text) => Some(version_of(&text).unwrap_or_else(|| "?".into())),
        Err(e) if e.kind() == io::ErrorKind::NotFound => None,
        Err(e) => return Err(e),
    };
    if let Some(installed) = &installed {
        if parse_version(installed).is_some_and(|v| Some(v) >= parse_version(&version)) {
            return Ok(Outcome::Kept { installed: installed.clone(), version });
        }
    }
    fs::create_dir_all(home.join(plugin.path()))?;
    plugin.extract(home)?;
    Ok(match installed {
        Some(from) => Outcome::Updated { from, version },
        None => Outcome::Added { version },
    })
}

/// Runs after Claude was modified. A failure is only logged, because the
/// injection itself works without these plugins.
pub(super) fn install(app: &AppHandle) {
    let home = match plugin_home::current(app) {
        Ok(home) => home.path,
        Err(e) => return emit_log(app, "warn", &format!("无法复制内置插件，{e}")),
    };
    for plugin in PLUGINS.dirs() {
        let id = plugin.path().display();
        match copy_plugin(plugin, &home) {
            Ok(Outcome::Added { version }) => {
                emit_log(app, "ok", &format!("已安装内置插件 {id} {version}"))
            }
            Ok(Outcome::Updated { from, version }) => {
                emit_log(app, "ok", &format!("已更新内置插件 {id}，{from} → {version}"))
            }
            Ok(Outcome::Kept { installed, version }) => emit_log(
                app,
                "info",
                &format!("未替换插件 {id}，已安装 {installed}，安装器自带 {version}"),
            ),
            Err(e) => emit_log(app, "warn", &format!("无法复制内置插件 {id}，{e}")),
        }
    }
}

/// Whether an earlier `install` used this directory.
pub(super) fn present(home: &Path) -> bool {
    PLUGINS.dirs().any(|plugin| home.join(plugin.path()).join("plugin.json").is_file())
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &str = "liteloader-home";

    fn write_version(home: &Path, version: &str) {
        let manifest = format!(r#"{{ "id": "{ID}", "version": "{version}" }}"#);
        fs::write(home.join(ID).join("plugin.json"), manifest).unwrap();
        fs::write(home.join(ID).join("renderer.js"), "installed").unwrap();
    }

    #[test]
    fn replaces_only_older_plugins_and_keeps_the_rest() {
        let home = std::env::temp_dir().join(format!("llcc-builtin-{}", std::process::id()));
        let _ = fs::remove_dir_all(&home);
        assert!(!present(&home));
        let plugin = PLUGINS.get_dir(ID).unwrap();
        let shipped = plugin.get_file(format!("{ID}/renderer.js")).unwrap().contents();
        let manifest = plugin.get_file(format!("{ID}/plugin.json")).unwrap().contents();
        let version = version_of(manifest).unwrap();
        let renderer = home.join(ID).join("renderer.js");

        let added = Outcome::Added { version: version.clone() };
        assert_eq!(copy_plugin(plugin, &home).unwrap(), added);
        assert!(present(&home));
        assert_eq!(fs::read(&renderer).unwrap(), shipped);

        // The same version and newer ones stay as they are.
        for installed in [version.as_str(), "999.0.0"] {
            write_version(&home, installed);
            let kept = Outcome::Kept { installed: installed.into(), version: version.clone() };
            assert_eq!(copy_plugin(plugin, &home).unwrap(), kept);
            assert_eq!(fs::read_to_string(&renderer).unwrap(), "installed");
        }

        // Older ones and those without a usable version are replaced.
        let own = home.join(ID).join("notes.txt");
        fs::write(&own, "mine").unwrap();
        for installed in ["0.0.1", "broken"] {
            write_version(&home, installed);
            let updated = Outcome::Updated { from: installed.into(), version: version.clone() };
            assert_eq!(copy_plugin(plugin, &home).unwrap(), updated);
            assert_eq!(fs::read(&renderer).unwrap(), shipped);
        }
        assert_eq!(fs::read_to_string(&own).unwrap(), "mine");
        fs::remove_dir_all(&home).unwrap();
    }

    #[test]
    fn compares_versions_as_numbers() {
        assert!(parse_version("1.10.0") > parse_version("1.9.9"));
        assert_eq!(parse_version("1.2.3-beta.1"), Some([1, 2, 3]));
        for text in ["", "1.2", "1.2.3.4", "v1.2.3"] {
            assert_eq!(parse_version(text), None, "{text}");
        }
    }

    #[test]
    fn every_shipped_plugin_has_a_matching_manifest() {
        for id in [ID, "anti-check"] {
            assert!(PLUGINS.get_dir(id).is_some(), "{id}");
        }
        for plugin in PLUGINS.dirs() {
            for entry in plugin.entries() {
                let name = entry.path().file_name().unwrap().to_str().unwrap();
                assert!(!name.starts_with('.') && name != "docs", "{}", entry.path().display());
            }
            let manifest = plugin.get_file(plugin.path().join("plugin.json")).unwrap();
            let manifest: Value = serde_json::from_slice(manifest.contents()).unwrap();
            assert_eq!(manifest["id"].as_str(), plugin.path().to_str());
            assert!(parse_version(manifest["version"].as_str().unwrap()).is_some());
        }
    }
}
