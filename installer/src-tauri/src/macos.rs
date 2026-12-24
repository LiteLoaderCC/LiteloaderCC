use super::{emit_log, Action, Status};
use serde::{Deserialize, Serialize};
use std::{
    path::{Path, PathBuf},
    process::Command,
};
use tauri::{AppHandle, Manager};

pub(super) const MODE: &str = "installed";
const REQUIREMENT: &str = r#"-R=identifier "com.anthropic.claudefordesktop" and anchor apple generic and certificate leaf[subject.OU] = "Q6L2SF6YDW""#;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Details {
    signature_valid: Option<bool>,
}

fn installed_path(app: &AppHandle) -> Result<Option<PathBuf>, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    find_installation(&[
        PathBuf::from("/Applications/Claude.app"),
        home.join("Applications/Claude.app"),
    ])
}

fn find_installation(paths: &[PathBuf]) -> Result<Option<PathBuf>, String> {
    for path in paths {
        if path
            .join("Contents/Info.plist")
            .try_exists()
            .map_err(|e| format!("无法访问 {}，{e}", path.display()))?
        {
            return Ok(Some(path.clone()));
        }
    }
    Ok(None)
}

fn inspect(path: Option<PathBuf>) -> Result<Status, String> {
    let mut status = Status {
        installed: path.is_some(),
        enabled: false,
        install_path: path.as_ref().map(|p| p.display().to_string()),
        version: None,
        details: Details {
            signature_valid: None,
        },
    };
    if let Some(path) = path {
        status.version = Some(version(&path)?);
        let check = Command::new("/usr/bin/codesign")
            .args(["--verify", "--deep", "--strict", REQUIREMENT])
            .arg(&path)
            .output()
            .map_err(|e| format!("无法执行签名检查，{e}"))?;
        status.details.signature_valid = Some(check.status.success());
    }
    Ok(status)
}

fn version(path: &Path) -> Result<String, String> {
    let r = Command::new("/usr/bin/plutil")
        .args(["-extract", "CFBundleShortVersionString", "raw"])
        .arg(path.join("Contents/Info.plist"))
        .output()
        .map_err(|e| e.to_string())?;
    if !r.status.success() {
        return Err("无法读取 Claude Desktop 版本".into());
    }
    Ok(String::from_utf8_lossy(&r.stdout).trim().to_owned())
}

#[tauri::command]
pub(super) async fn reveal_installation(app: AppHandle) -> Result<(), String> {
    let path = installed_path(&app)?.ok_or("未找到 Claude Desktop")?;
    let result = Command::new("/usr/bin/open")
        .arg("-R")
        .arg(path)
        .status()
        .map_err(|e| e.to_string())?;
    if !result.success() {
        return Err("访达无法定位 Claude Desktop".into());
    }
    Ok(())
}

pub(super) fn run(app: &AppHandle, action: Action) -> Result<Status, String> {
    match action {
        Action::Status => {
            let path = installed_path(app)?;
            if path.is_some() {
                emit_log(app, "step", "正在检查 Claude Desktop 的版本和签名");
            }
            inspect(path)
        }
        Action::Enable | Action::Disable => {
            Err("macOS 暂不支持插件加载，未修改 Claude Desktop".into())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn absent_install_has_unknown_signature() {
        let status = inspect(find_installation(&[]).unwrap()).unwrap();
        assert!(!status.enabled && !status.installed);
        assert_eq!(status.details.signature_valid, None);
        assert!(status.install_path.is_none());
    }

    #[test]
    #[ignore = "Requires a signed Claude.app in /Applications"]
    fn reports_local_install_without_activating_plugins() {
        let path = PathBuf::from("/Applications/Claude.app");
        let found =
            find_installation(&[PathBuf::from("/no-such-llcc-test-path"), path.clone()]).unwrap();
        assert_eq!(found, Some(path));
        let status = inspect(found).unwrap();
        assert!(status.installed && !status.enabled);
        assert_eq!(status.details.signature_valid, Some(true));
        let reply = serde_json::to_value(super::super::Response { mode: MODE, status }).unwrap();
        assert_eq!(reply["mode"], "installed");
        assert_eq!(reply["signatureValid"], true);
        assert!(reply.get("copyPath").is_none());
    }
}
