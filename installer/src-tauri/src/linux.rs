//! Adds the loader to the Claude Desktop installed by apt. Its files belong to
//! root, so pkexec runs this program again (see `helper`) to change them.
use super::{asar, emit_log, Action, Status};
use serde::{Deserialize, Serialize};
use std::{
    env, fs,
    io::{self, BufRead, BufReader, Read},
    path::{Path, PathBuf},
    process::{Command, Stdio},
};
use tauri::AppHandle;

pub(super) const MODE: &str = "inPlace";
const HELPER_ARG: &str = "--liteloadercc-helper";

/// Same fields as on Windows, so the page treats both alike.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Details {
    backup_ready: bool,
    /// Always true: pkexec asks for the password when it is needed.
    elevated: bool,
    /// This installer has a different loader than the modified app.
    loader_outdated: bool,
}

struct Install {
    app: PathBuf,
    /// Outside of Claude's directory, which belongs to its package.
    backup: PathBuf,
}

impl Install {
    fn system() -> Self {
        Self {
            app: "/usr/lib/claude-desktop".into(),
            backup: "/var/lib/liteloadercc/app.asar.original".into(),
        }
    }

    fn archive(&self) -> PathBuf {
        self.app.join("resources/app.asar")
    }

    fn status(&self) -> Result<Status, String> {
        let archive = self.archive();
        let installed = archive.try_exists().map_err(explain)?;
        let mut status = Status {
            details: Details {
                backup_ready: self.backup.is_file(),
                elevated: true,
                loader_outdated: false,
            },
            enabled: false,
            installed,
            install_path: installed.then(|| self.app.display().to_string()),
            version: None,
        };
        if installed {
            status.version = Some(asar::version(&archive).map_err(unreadable)?);
            if let asar::State::Modified { current } = asar::state(&archive).map_err(unreadable)? {
                status.enabled = true;
                status.details.loader_outdated = !current;
            }
        }
        Ok(status)
    }

    fn enable(&self, step: &dyn Fn(&str)) -> Result<(), String> {
        let archive = self.archive();
        if asar::state(&archive).map_err(unreadable)? != asar::State::Original {
            return Ok(());
        }
        self.ensure_closed()?;
        step("正在用已安装的 Claude 生成 app.asar");
        self.replace(|staged| asar::build(&archive, staged), || {
            step("正在备份原版并替换");
            // The installed archive is an original, so any older backup is obsolete.
            fs::create_dir_all(self.backup.parent().unwrap())?;
            let partial = self.backup.with_extension("partial");
            fs::copy(&archive, &partial)?;
            fs::File::open(&partial)?.sync_all()?;
            fs::rename(partial, &self.backup)
        })
    }

    fn disable(&self, step: &dyn Fn(&str)) -> Result<(), String> {
        let archive = self.archive();
        if asar::state(&archive).map_err(unreadable)? == asar::State::Original {
            return Ok(());
        }
        self.ensure_closed()?;
        let usable = asar::state(&self.backup).is_ok_and(|state| state == asar::State::Original)
            && asar::version(&self.backup).ok() == asar::version(&archive).ok();
        if !usable {
            return Err("原版备份缺失或已损坏，请重新下载安装 Claude".into());
        }
        step("正在恢复原版");
        self.replace(|staged| fs::copy(&self.backup, staged).map(drop), || Ok(()))?;
        fs::remove_file(&self.backup).map_err(explain)
    }

    /// Writes the new archive next to the old one, so the last step is a rename and
    /// an interruption never leaves a partial archive. `before` runs right before it.
    fn replace(
        &self,
        write: impl FnOnce(&Path) -> io::Result<()>,
        before: impl FnOnce() -> io::Result<()>,
    ) -> Result<(), String> {
        let archive = self.archive();
        let staged = archive.with_extension("asar.liteloadercc");
        let result = (|| {
            write(&staged)?;
            fs::set_permissions(&staged, fs::metadata(&archive)?.permissions())?;
            fs::File::open(&staged)?.sync_all()?;
            before()?;
            fs::rename(&staged, &archive)
        })();
        if result.is_err() {
            let _ = fs::remove_file(&staged);
        }
        result.map_err(explain)
    }

    /// Users can only see their own processes, so this runs before asking for the
    /// password and once more as root.
    fn ensure_closed(&self) -> Result<(), String> {
        for process in fs::read_dir("/proc").map_err(explain)?.flatten() {
            if fs::read_link(process.path().join("exe")).is_ok_and(|exe| exe.starts_with(&self.app)) {
                let name = "Claude";
                return Err(format!("{name} 正在运行，请完全退出后再试"));
            }
        }
        Ok(())
    }
}

fn explain(error: io::Error) -> String {
    format!("文件操作失败，{error}")
}

fn unreadable(error: io::Error) -> String {
    format!("无法读取 app.asar，{error}")
}

/// Runs the action as root when this process was started by `elevate`, and
/// returns the exit code. The loader is embedded, so root reads no user files.
pub(super) fn helper() -> Option<i32> {
    let mut args = env::args().skip(1);
    if args.next()? != HELPER_ARG {
        return None;
    }
    let install = Install::system();
    let step = |message: &str| println!("{message}");
    let result = match args.next().as_deref() {
        Some("enable") => install.enable(&step),
        Some("disable") => install.disable(&step),
        _ => return Some(2),
    };
    Some(match result {
        Ok(()) => 0,
        Err(message) => {
            eprintln!("{message}");
            1
        }
    })
}

fn elevate(app: &AppHandle, action: &str) -> Result<(), String> {
    emit_log(app, "step", "正在等待管理员授权");
    let program = env::current_exe().map_err(explain)?;
    let mut child = Command::new("pkexec")
        .arg(program)
        .args([HELPER_ARG, action])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("无法运行 pkexec，{e}"))?;
    // The helper writes at most a few lines, so neither pipe can fill up.
    for line in BufReader::new(child.stdout.take().unwrap()).lines().map_while(Result::ok) {
        emit_log(app, "step", &line);
    }
    let mut errors = String::new();
    let _ = child.stderr.take().unwrap().read_to_string(&mut errors);
    match child.wait().map_err(explain)?.code() {
        Some(0) => Ok(()),
        // pkexec: the dialog was dismissed, or the authorization failed.
        Some(126 | 127) => Err("没有获得管理员授权，未做任何修改".into()),
        _ => Err(errors.trim().to_owned()),
    }
}

pub(super) fn run(app: &AppHandle, action: Action) -> Result<Status, String> {
    let install = Install::system();
    if !matches!(action, Action::Status) {
        install.ensure_closed()?;
    }
    match action {
        Action::Status => {}
        Action::Enable(_) => elevate(app, "enable")?,
        Action::Disable => elevate(app, "disable")?,
    }
    install.status()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    fn temp(name: &str) -> (PathBuf, Install) {
        let root = env::temp_dir().join(format!("llcc-linux-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let install = Install { app: root.join("claude"), backup: root.join("data/app.asar.original") };
        (root, install)
    }

    fn check_roundtrip(install: &Install) {
        let archive = install.archive();
        let original = fs::read(&archive).unwrap();
        let mode = fs::metadata(&archive).unwrap().permissions().mode();
        let before = install.status().unwrap();
        assert!(before.installed && !before.enabled && !before.details.backup_ready);

        install.enable(&|_| ()).unwrap();
        let status = install.status().unwrap();
        assert!(status.enabled && status.details.backup_ready && !status.details.loader_outdated);
        assert_eq!(status.version, before.version);
        assert_eq!(fs::metadata(&archive).unwrap().permissions().mode(), mode);
        assert_eq!(fs::read(&install.backup).unwrap(), original);
        // Enabling again changes nothing, so the backup stays an original.
        install.enable(&|_| ()).unwrap();
        assert_eq!(fs::read(&install.backup).unwrap(), original);

        install.disable(&|_| ()).unwrap();
        assert_eq!(fs::read(&archive).unwrap(), original);
        let status = install.status().unwrap();
        assert!(!status.enabled && !status.details.backup_ready);
        assert_eq!(fs::read_dir(archive.parent().unwrap()).unwrap().count(), 1);
    }

    #[test]
    fn enables_and_restores() {
        let (root, install) = temp("roundtrip");
        assert!(!install.status().unwrap().installed);
        fs::create_dir_all(install.archive().parent().unwrap()).unwrap();
        asar::write_sample(&install.archive());
        check_roundtrip(&install);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn keeps_the_modified_app_without_a_usable_backup() {
        let (root, install) = temp("backup");
        fs::create_dir_all(install.archive().parent().unwrap()).unwrap();
        asar::write_sample(&install.archive());
        install.enable(&|_| ()).unwrap();
        fs::write(&install.backup, "broken").unwrap();
        assert!(install.disable(&|_| ()).is_err());
        fs::remove_file(&install.backup).unwrap();
        assert!(install.disable(&|_| ()).is_err());
        assert!(install.status().unwrap().enabled);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn finds_running_processes() {
        let (_, mut install) = temp("running");
        install.ensure_closed().unwrap();
        install.app = env::current_exe().unwrap().parent().unwrap().into();
        assert!(install.ensure_closed().is_err());
    }

    /// `LITELOADERCC_ASAR=<app.asar>`, which is only read.
    #[test]
    #[ignore = "Requires the app.asar of Claude Desktop"]
    fn enables_and_restores_a_real_archive() {
        let (root, install) = temp("real");
        fs::create_dir_all(install.archive().parent().unwrap()).unwrap();
        fs::copy(env::var_os("LITELOADERCC_ASAR").unwrap(), install.archive()).unwrap();
        check_roundtrip(&install);
        fs::remove_dir_all(root).unwrap();
    }
}
