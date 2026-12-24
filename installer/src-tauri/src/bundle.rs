//! Builds a plugin-enabled copy of Claude.app. The source bundle is only read.
use include_dir::{include_dir, Dir};
use serde_json::Value;
use std::{
    ffi::OsStr,
    fs::{self, File},
    io::{self, Read, Seek, SeekFrom, Write},
    path::Path,
    process::Command,
};

/// The loader is embedded, so a new Claude version only needs a rebuild of the copy.
static LOADER: Dir = include_dir!("$CARGO_MANIFEST_DIR/../../loader");
/// Relative to app.asar, so this is `Resources/loader`.
const LOADER_ENTRY: &str = "../loader/plugin-loader.cjs";
/// `plugin-loader.cjs` hands over to this file, so other layouts are rejected.
const CLAUDE_ENTRY: &str = ".vite/build/launcher.js";

/// Relative to `Contents`; read by `loader/launch-options.cjs`.
pub(super) const MARKER: &str = "Resources/liteloadercc.json";

const FUSE_SENTINEL: &[u8] = b"dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX";
const FUSE_ASAR_INTEGRITY: usize = 4;

const HELPERS: [&str; 4] = ["", " (GPU)", " (Plugin)", " (Renderer)"];
/// Entitlements that only Anthropic's provisioning profile may grant. macOS
/// refuses to launch an ad-hoc signed app that still claims them.
const RESTRICTED: [&str; 4] = [
    "com.apple.application-identifier",
    "com.apple.developer.associated-domains",
    "com.apple.developer.team-identifier",
    "keychain-access-groups",
];

fn run(program: &str, args: &[&OsStr]) -> Result<Vec<u8>, String> {
    let output = Command::new(program)
        .args(args)
        .output()
        .map_err(|e| format!("无法执行 {program}，{e}"))?;
    if !output.status.success() {
        let detail = String::from_utf8_lossy(&output.stderr);
        return Err(format!("{program} 执行失败，{}", detail.trim()));
    }
    Ok(output.stdout)
}

macro_rules! run {
    ($program:expr, $($arg:expr),+ $(,)?) => { run($program, &[$(OsStr::new($arg)),+]) };
}

fn read_u32(reader: &mut impl Read) -> io::Result<u32> {
    let mut bytes = [0; 4];
    reader.read_exact(&mut bytes)?;
    Ok(u32::from_le_bytes(bytes))
}

fn invalid(message: &str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, message)
}

/// Points `main` in the archive's package.json at the loader next to the archive.
/// The entry keeps its size, so only those bytes change and an APFS clone
/// continues to share the rest of the file with the original.
fn redirect_entry(asar: &Path) -> io::Result<()> {
    // Layout: u32 4, u32 header size, u32 payload size, u32 JSON length, JSON, padding, data.
    let mut file = File::options().read(true).write(true).open(asar)?;
    let total = file.metadata()?.len();
    if read_u32(&mut file)? != 4 {
        return Err(invalid("app.asar 格式无法识别"));
    }
    let data_start = 8 + u64::from(read_u32(&mut file)?);
    read_u32(&mut file)?;
    let json_length = u64::from(read_u32(&mut file)?);
    if data_start > total || 16 + json_length > data_start {
        return Err(invalid("app.asar 文件头已损坏"));
    }
    let mut text = vec![0; json_length as usize];
    file.read_exact(&mut text)?;
    let header: Value = serde_json::from_slice(&text)?;

    let entry = &header["files"]["package.json"];
    let offset: u64 = entry["offset"]
        .as_str()
        .and_then(|v| v.parse().ok())
        .ok_or_else(|| invalid("package.json 位置无效"))?;
    let size = entry["size"].as_u64().ok_or_else(|| invalid("package.json 大小无效"))?;
    let start = data_start + offset;
    if start + size > total {
        return Err(invalid("package.json 位置无效"));
    }
    let mut package = vec![0; size as usize];
    file.seek(SeekFrom::Start(start))?;
    file.read_exact(&mut package)?;
    let mut package: Value = serde_json::from_slice(&package)?;
    if package["main"] != CLAUDE_ENTRY {
        return Err(invalid("Claude 的启动入口已变化，需要更新 LiteLoaderCC"));
    }
    package["main"] = LOADER_ENTRY.into();
    let mut package = serde_json::to_vec(&package)?;
    if package.len() as u64 > size {
        return Err(invalid("package.json 没有足够空间写入加载器入口"));
    }
    // Trailing spaces are valid JSON.
    package.resize(size as usize, b' ');
    file.seek(SeekFrom::Start(start))?;
    file.write_all(&package)?;
    file.sync_all()
}

/// Turns off the fuse that would reject the modified archive.
fn disable_asar_integrity(framework: &Path) -> io::Result<()> {
    let mut data = fs::read(framework)?;
    let mut found = 0;
    let mut from = 0;
    while let Some(at) = data[from..].windows(FUSE_SENTINEL.len()).position(|w| w == FUSE_SENTINEL) {
        // Sentinel, version byte, fuse count, then one ASCII digit per fuse.
        let wire = from + at + FUSE_SENTINEL.len();
        let count = *data.get(wire + 1).unwrap_or(&0) as usize;
        let index = wire + 2 + FUSE_ASAR_INTEGRITY;
        if data.get(wire) != Some(&1) || count <= FUSE_ASAR_INTEGRITY || !matches!(data.get(index), Some(b'0' | b'1')) {
            return Err(invalid("Electron 配置位格式无法识别"));
        }
        data[index] = b'0';
        found += 1;
        from = index;
    }
    if found == 0 {
        return Err(invalid("未找到 Electron 配置位"));
    }
    fs::write(framework, data)
}

fn set_plist(plist: &Path, key: &str, value: &str) -> Result<(), String> {
    run!("/usr/bin/plutil", "-replace", key, "-string", value, plist).map(drop)
}

/// Signs without the hardened runtime, whose library validation would reject
/// a mix of ad-hoc and Anthropic signatures.
fn sign(path: &Path, entitlements: Option<&Path>) -> Result<(), String> {
    match entitlements {
        Some(file) => run!("/usr/bin/codesign", "--force", "--sign", "-", "--entitlements", file, path),
        None => run!("/usr/bin/codesign", "--force", "--sign", "-", path),
    }
    .map(drop)
}

/// Writes the bundle's entitlements, without the restricted ones, to `output`.
fn save_entitlements(app: &Path, output: &Path) -> Result<(), String> {
    let xml = run!("/usr/bin/codesign", "-d", "--entitlements", "-", "--xml", app)?;
    fs::write(output, xml).map_err(|e| e.to_string())?;
    for key in RESTRICTED {
        // plutil separates key paths with dots, so literal dots are escaped.
        let _ = run!("/usr/bin/plutil", "-remove", &key.replace('.', "\\."), output);
    }
    Ok(())
}

/// Copies `source` to `app` (which must not exist) and enables plugins in the copy.
/// Whether `app` contains the same loader files as this installer.
pub(super) fn has_current_loader(app: &Path) -> bool {
    fn matches(dir: &Dir, root: &Path) -> bool {
        dir.files().all(|f| fs::read(root.join(f.path())).is_ok_and(|data| data == f.contents()))
            && dir.dirs().all(|d| matches(d, root))
    }
    matches(&LOADER, &app.join("Contents/Resources/loader"))
}

/// `marker` is stored in the bundle for the loader and for later status checks.
pub(super) fn build(
    source: &Path,
    app: &Path,
    bundle_id: Option<&str>,
    marker: &str,
    step: &dyn Fn(&str),
) -> Result<(), String> {
    let text = |e: io::Error| e.to_string();
    step("正在复制 Claude");
    // -c makes an APFS clone, which takes almost no extra space.
    run!("/bin/cp", "-Rc", source, app)?;
    let contents = app.join("Contents");
    let frameworks = contents.join("Frameworks");

    step("正在写入插件加载器");
    let resources = contents.join("Resources");
    let loader = resources.join("loader");
    fs::create_dir(&loader).and_then(|_| LOADER.extract(&loader)).map_err(text)?;
    redirect_entry(&resources.join("app.asar")).map_err(text)?;
    fs::write(contents.join(MARKER), marker).map_err(text)?;
    let framework = frameworks.join("Electron Framework.framework");
    disable_asar_integrity(&framework.join("Versions/A/Electron Framework")).map_err(text)?;

    step("正在重新签名");
    let entitlements = std::env::temp_dir().join(format!("llcc-entitlements-{}.plist", std::process::id()));
    let result = (|| {
        sign(&framework, None)?;
        for suffix in HELPERS {
            let helper = frameworks.join(format!("Claude Helper{suffix}.app"));
            save_entitlements(&helper, &entitlements)?;
            // Chromium derives its IPC name from the bundle id, so helpers must match.
            if let Some(id) = bundle_id {
                let plist = helper.join("Contents/Info.plist");
                set_plist(&plist, "CFBundleIdentifier", &format!("{id}.helper"))?;
            }
            sign(&helper, Some(&entitlements))?;
        }
        save_entitlements(app, &entitlements)?;
        if let Some(id) = bundle_id {
            set_plist(&contents.join("Info.plist"), "CFBundleIdentifier", id)?;
        }
        let _ = fs::remove_file(contents.join("embedded.provisionprofile"));
        sign(app, Some(&entitlements))
    })();
    let _ = fs::remove_file(&entitlements);
    result?;
    run!("/usr/bin/codesign", "--verify", "--deep", "--strict", app).map(drop)
}
