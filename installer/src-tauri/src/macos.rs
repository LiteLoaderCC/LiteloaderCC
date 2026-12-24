use super::{bundle, emit_log, settings, Action, Launch, Status, Target};
use serde::{Deserialize, Serialize};
use std::{
    fs, io,
    path::{Path, PathBuf},
    process::Command,
};
use tauri::{AppHandle, Manager};

pub(super) const MODE: &str = "bundle";
const REQUIREMENT: &str = r#"-R=identifier "com.anthropic.claudefordesktop" and anchor apple generic and certificate leaf[subject.OU] = "Q6L2SF6YDW""#;
/// A separate id keeps the copy's macOS permissions apart from the original's.
const COPY_ID: &str = "com.liteloadercc.claude";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Details {
    signature_valid: Option<bool>,
    launch: Option<Launch>,
    /// The app that loads plugins.
    plugin_app: Option<PathBuf>,
    /// Claude was updated after the copy was made.
    outdated: bool,
    /// This installer has a different loader than the modified app.
    loader_outdated: bool,
}

/// Stored inside every bundle this installer modifies.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Marker {
    #[serde(flatten)]
    pub(super) launch: Launch,
    claude_version: String,
}

pub(super) struct Install {
    pub(super) original: Option<PathBuf>,
    pub(super) copy: PathBuf,
    /// Spotlight lists any folder with an app's contents, even without `.app` in its name,
    /// unless a parent folder ends in `.noindex`.
    backup: PathBuf,
}

impl Install {
    pub(super) fn locate(app: &AppHandle) -> Result<Self, String> {
        let home = app.path().home_dir().map_err(|e| e.to_string())?;
        Ok(Self {
            original: find_installation(&[
                PathBuf::from("/Applications/Claude.app"),
                home.join("Applications/Claude.app"),
            ])?,
            copy: home.join("Applications/Claude LiteLoader.app"),
            backup: settings::data_root(app)?.join("backup.noindex/Claude.original"),
        })
    }

    /// Earlier versions kept the backup in `backup`, where Spotlight showed a second Claude.
    fn hide_old_backup(&self) -> Result<(), String> {
        let Some(folder) = self.backup.parent() else {
            return Ok(());
        };
        let old = folder.with_extension("");
        if !old.join("Claude.original").exists() || folder.exists() {
            return Ok(());
        }
        fs::rename(old, folder).map_err(explain)
    }

    /// The modified app, if plugins are enabled.
    pub(super) fn active(&self) -> Result<Option<(&Path, Marker)>, String> {
        for path in self.original.iter().chain([&self.copy]) {
            if let Some(marker) = read_marker(path)? {
                return Ok(Some((path, marker)));
            }
        }
        Ok(None)
    }

    fn status(&self) -> Result<Status, String> {
        let version = self.original.as_deref().map(version).transpose()?;
        let active = self.active()?;
        Ok(Status {
            installed: self.original.is_some(),
            enabled: active.is_some(),
            install_path: self.original.as_ref().map(|p| p.display().to_string()),
            details: Details {
                signature_valid: self.original.as_deref().map(is_official).transpose()?,
                outdated: active
                    .as_ref()
                    .is_some_and(|(_, m)| Some(&m.claude_version) != version.as_ref()),
                loader_outdated: active
                    .as_ref()
                    .is_some_and(|(path, _)| !bundle::has_current_loader(path)),
                launch: active.as_ref().map(|(_, m)| m.launch),
                plugin_app: active.map(|(path, _)| path.to_owned()),
            },
            version,
        })
    }

    fn enable(&self, launch: Launch, step: &dyn Fn(&str)) -> Result<(), String> {
        let original = self.original.as_deref().ok_or("未找到 Claude Desktop")?;
        if self.active()?.is_some() {
            return Err("Claude 注入已经开启，请先关闭再更换启动方式".into());
        }
        if !is_official(original)? {
            return Err("Claude 可能已损坏或被修改，请从官网重新安装".into());
        }
        let (target, id) = match launch.target {
            Target::Copy => (self.copy.as_path(), Some(COPY_ID)),
            Target::InPlace => (original, None),
        };
        match launch.target {
            Target::Copy if target.exists() => {
                return Err(format!("{} 已存在且不是由本程序生成", target.display()));
            }
            Target::Copy => {}
            Target::InPlace => ensure_closed(original)?,
        }
        let marker = Marker { launch, claude_version: version(original)? };
        let marker = serde_json::to_string(&marker).map_err(|e| e.to_string())?;

        // Build next to the target, so the final step is a rename.
        let parent = target.parent().ok_or("安装路径无效")?;
        fs::create_dir_all(parent).map_err(explain)?;
        let staging = parent.join(".claude-liteloader-staging");
        remove(&staging)?;
        let result = bundle::build(original, &staging, id, &marker, step).and_then(|_| {
            match launch.target {
                Target::Copy => fs::rename(&staging, target).map_err(explain),
                Target::InPlace => {
                    step("正在备份原版并替换");
                    ensure_closed(original)?;
                    // The installed app is official, so any older backup is obsolete.
                    remove(&self.backup)?;
                    fs::create_dir_all(self.backup.parent().unwrap()).map_err(explain)?;
                    swap(original, &staging, &self.backup)
                }
            }
        });
        if result.is_err() {
            let _ = remove(&staging);
        }
        result
    }

    fn disable(&self, step: &dyn Fn(&str)) -> Result<(), String> {
        let Some((app, marker)) = self.active()? else {
            return Ok(());
        };
        ensure_closed(app)?;
        match marker.launch.target {
            Target::Copy => {
                step("正在删除副本");
                remove(app)
            }
            Target::InPlace => {
                step("正在恢复原版");
                if !self.backup.exists() || !is_official(&self.backup)? {
                    return Err("原版备份缺失或已损坏，请重新下载安装 Claude".into());
                }
                let removed = self.backup.with_extension("removed");
                remove(&removed)?;
                swap(app, &self.backup, &removed)?;
                remove(&removed)
            }
        }
    }
}

/// Moves `current` to `aside` and `next` into its place, undoing the first move on failure.
fn swap(current: &Path, next: &Path, aside: &Path) -> Result<(), String> {
    fs::rename(current, aside).map_err(explain)?;
    fs::rename(next, current).map_err(|e| match fs::rename(aside, current) {
        Ok(()) => explain(e),
        Err(undo) => format!("{}；自动还原失败，原应用位于 {}，{undo}", explain(e), aside.display()),
    })
}

fn explain(error: io::Error) -> String {
    if error.kind() == io::ErrorKind::PermissionDenied {
        "没有修改应用的权限，请在“系统设置 › 隐私与安全性 › App 管理”中允许 LiteLoaderCC Installer".into()
    } else {
        format!("文件操作失败，{error}")
    }
}

fn remove(path: &Path) -> Result<(), String> {
    match fs::remove_dir_all(path) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(explain(e)),
        _ => Ok(()),
    }
}

pub(super) fn ensure_closed(app: &Path) -> Result<(), String> {
    let processes = output("/bin/ps", &["-axo", "comm="])?;
    let executable = app.join("Contents/MacOS/Claude");
    if processes.lines().any(|line| Path::new(line.trim()) == executable) {
        let name = app.file_stem().unwrap_or_default().to_string_lossy();
        return Err(format!("{name} 正在运行，请完全退出后再试"));
    }
    Ok(())
}

fn read_marker(app: &Path) -> Result<Option<Marker>, String> {
    match fs::read(app.join("Contents").join(bundle::MARKER)) {
        Ok(text) => serde_json::from_slice(&text)
            .map(Some)
            .map_err(|e| format!("{} 的启动设置已损坏，{e}", app.display())),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(explain(e)),
    }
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

fn is_official(app: &Path) -> Result<bool, String> {
    let check = Command::new("/usr/bin/codesign")
        .args(["--verify", "--deep", "--strict", REQUIREMENT])
        .arg(app)
        .output()
        .map_err(|e| format!("无法执行签名检查，{e}"))?;
    Ok(check.status.success())
}

fn output(program: &str, args: &[&str]) -> Result<String, String> {
    let result = Command::new(program).args(args).output().map_err(|e| e.to_string())?;
    if !result.status.success() {
        return Err(format!("{program} 执行失败"));
    }
    Ok(String::from_utf8_lossy(&result.stdout).trim().to_owned())
}

fn version(app: &Path) -> Result<String, String> {
    let plist = app.join("Contents/Info.plist");
    output(
        "/usr/bin/plutil",
        &["-extract", "CFBundleShortVersionString", "raw", &plist.to_string_lossy()],
    )
    .map_err(|_| "无法读取 Claude Desktop 版本".into())
}

#[tauri::command]
pub(super) async fn reveal_installation(app: AppHandle) -> Result<(), String> {
    let install = Install::locate(&app)?;
    let active = install.active()?.map(|(path, _)| path.to_owned());
    let path = active.or(install.original).ok_or("未找到 Claude Desktop")?;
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
    let install = Install::locate(app)?;
    install.hide_old_backup()?;
    let step = |message: &str| emit_log(app, "step", message);
    match action {
        Action::Status => {
            if install.original.is_some() {
                step("正在检测 Claude Desktop");
            }
        }
        Action::Enable(launch) => install.enable(launch, &step)?,
        Action::Disable => install.disable(&step)?,
    }
    Install::locate(app)?.status()
}

#[cfg(test)]
mod tests {
    use super::{super::Data, *};

    #[test]
    fn absent_install_has_unknown_signature() {
        let none = Path::new("/no-such-llcc-test-path");
        let install = Install { original: None, copy: none.into(), backup: none.into() };
        let status = install.status().unwrap();
        assert!(!status.enabled && !status.installed);
        assert_eq!(status.details.signature_valid, None);
        assert!(install.enable(Launch::default(), &|_| ()).is_err());
    }

    #[test]
    fn moves_an_old_backup_once() {
        let root = std::env::temp_dir().join(format!("llcc-backup-{}", std::process::id()));
        let install = Install {
            original: None,
            copy: root.join("copy"),
            backup: root.join("backup.noindex/Claude.original"),
        };
        install.hide_old_backup().unwrap();
        assert!(!root.exists());

        fs::create_dir_all(root.join("backup/Claude.original/Contents")).unwrap();
        install.hide_old_backup().unwrap();
        assert!(install.backup.join("Contents").exists() && !root.join("backup").exists());

        // A newer backup is never replaced.
        fs::create_dir_all(root.join("backup/Claude.original/old")).unwrap();
        install.hide_old_backup().unwrap();
        assert!(install.backup.join("Contents").exists() && !install.backup.join("old").exists());
        fs::remove_dir_all(&root).unwrap();
    }

    /// Uses a clone of `CLAUDE_APP`, which itself is only read. Set it to the backup when
    /// the installed app is modified.
    #[test]
    #[ignore = "Requires an official Claude.app"]
    fn enables_and_restores_both_targets() {
        let root = std::env::temp_dir().join(format!("llcc-bundle-{}", std::process::id()));
        let original = root.join("Claude.app");
        fs::create_dir_all(&root).unwrap();
        let source = std::env::var_os("CLAUDE_APP").unwrap_or("/Applications/Claude.app".into());
        let cloned = Command::new("/bin/cp")
            .arg("-Rc")
            .arg(source)
            .arg(&original)
            .status()
            .unwrap();
        assert!(cloned.success());
        let install = Install {
            original: Some(original.clone()),
            copy: root.join("copies/Claude LiteLoader.app"),
            backup: root.join("data/backup.noindex/Claude.original"),
        };

        for (target, data) in [(Target::Copy, Data::Separate), (Target::InPlace, Data::Shared)] {
            let launch = Launch { target, data };
            install.enable(launch, &|_| ()).unwrap();
            let status = install.status().unwrap();
            assert!(status.enabled && !status.details.outdated && !status.details.loader_outdated);
            assert_eq!(status.details.launch, Some(launch));
            assert_eq!(status.details.signature_valid, Some(target == Target::Copy));
            assert_eq!(install.copy.exists(), target == Target::Copy);
            assert!(install.enable(launch, &|_| ()).is_err());

            install.disable(&|_| ()).unwrap();
            let status = install.status().unwrap();
            assert!(!status.enabled && !install.copy.exists() && !install.backup.exists());
            assert_eq!(status.details.signature_valid, Some(true));
        }

        // A missing backup must leave the modified app in place.
        let launch = Launch { target: Target::InPlace, data: Data::Shared };
        install.enable(launch, &|_| ()).unwrap();
        fs::remove_dir_all(&install.backup).unwrap();
        assert!(install.disable(&|_| ()).is_err());
        assert!(install.status().unwrap().enabled);
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn failed_swap_puts_the_original_back() {
        let root = std::env::temp_dir().join(format!("llcc-swap-{}", std::process::id()));
        fs::create_dir_all(root.join("app")).unwrap();
        assert!(swap(&root.join("app"), &root.join("missing"), &root.join("aside")).is_err());
        assert!(root.join("app").exists() && !root.join("aside").exists());
        fs::remove_dir_all(&root).unwrap();
    }
}
