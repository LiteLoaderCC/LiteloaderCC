//! Adds the loader to a copy of Claude's `app.asar`. Built from the installed
//! version each time, so the result always matches that Claude.
use include_dir::{include_dir, Dir};
use serde_json::{json, Map, Value};
use std::{
    fs::File,
    io::{self, Read, Seek, SeekFrom, Write},
    path::Path,
};

static LOADER: Dir = include_dir!("$CARGO_MANIFEST_DIR/../../loader");
const LOADER_ENTRY: &str = "loader/plugin-loader.cjs";
/// `plugin-loader.cjs` hands over to this file, so other layouts are rejected.
const CLAUDE_ENTRY: &str = ".vite/build/launcher.js";
/// Far more than any real header needs; guards against reading garbage.
const MAX_HEADER: u32 = 64 << 20;

#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) enum State {
    Original,
    /// `current` tells whether it contains the same loader files as this installer.
    Modified { current: bool },
}

fn invalid(message: &str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, message)
}

fn read_u32(reader: &mut impl Read) -> io::Result<u32> {
    let mut bytes = [0; 4];
    reader.read_exact(&mut bytes)?;
    Ok(u32::from_le_bytes(bytes))
}

/// Layout: u32 4, u32 header size, u32 payload size, u32 JSON length, JSON,
/// padding to 4 bytes, then the contents of all files. Offsets count from there.
struct Archive {
    file: File,
    header: Value,
    data_start: u64,
    data_length: u64,
}

impl Archive {
    fn open(path: &Path) -> io::Result<Self> {
        let mut file = File::open(path)?;
        let total = file.metadata()?.len();
        if read_u32(&mut file)? != 4 {
            return Err(invalid("app.asar 格式无法识别"));
        }
        let header_size = read_u32(&mut file)?;
        read_u32(&mut file)?;
        let json_length = read_u32(&mut file)?;
        let data_start = 8 + u64::from(header_size);
        if header_size > MAX_HEADER || data_start > total || 16 + u64::from(json_length) > data_start {
            return Err(invalid("app.asar 文件头已损坏"));
        }
        let mut text = vec![0; json_length as usize];
        file.read_exact(&mut text)?;
        let header = serde_json::from_slice(&text)?;
        Ok(Self { file, header, data_start, data_length: total - data_start })
    }

    /// The contents of a packed file; `None` if there is no such file.
    fn read(&mut self, path: &str) -> io::Result<Option<Vec<u8>>> {
        let mut entry = &self.header;
        for part in path.split('/') {
            match entry["files"].get(part) {
                Some(next) => entry = next,
                None => return Ok(None),
            }
        }
        let offset = entry["offset"].as_str().and_then(|v| v.parse::<u64>().ok());
        let (Some(offset), Some(size)) = (offset, entry["size"].as_u64()) else {
            return Ok(None);
        };
        if offset.checked_add(size).is_none_or(|end| end > self.data_length) {
            return Err(invalid("app.asar 文件头已损坏"));
        }
        let mut data = vec![0; size as usize];
        self.file.seek(SeekFrom::Start(self.data_start + offset))?;
        self.file.read_exact(&mut data)?;
        Ok(Some(data))
    }

    fn package(&mut self) -> io::Result<Value> {
        let data = self.read("package.json")?.ok_or_else(|| invalid("package.json 位置无效"))?;
        Ok(serde_json::from_slice(&data)?)
    }

    fn has_current_loader(&mut self, dir: &Dir) -> io::Result<bool> {
        for file in dir.files() {
            if self.read(&archive_path(file.path()))?.as_deref() != Some(file.contents()) {
                return Ok(false);
            }
        }
        for dir in dir.dirs() {
            if !self.has_current_loader(dir)? {
                return Ok(false);
            }
        }
        Ok(true)
    }
}

fn archive_path(path: &Path) -> String {
    format!("loader/{}", path.to_string_lossy().replace('\\', "/"))
}

pub(super) fn state(path: &Path) -> io::Result<State> {
    let mut archive = Archive::open(path)?;
    match archive.package()?["main"].as_str() {
        Some(CLAUDE_ENTRY) => Ok(State::Original),
        Some(LOADER_ENTRY) => Ok(State::Modified { current: archive.has_current_loader(&LOADER)? }),
        _ => Err(invalid("Claude 的启动入口已变化，需要更新 LiteLoaderCC")),
    }
}

#[cfg(target_os = "linux")]
pub(super) fn version(path: &Path) -> io::Result<String> {
    let package = Archive::open(path)?.package()?;
    package["version"].as_str().map(str::to_owned).ok_or_else(|| invalid("package.json 位置无效"))
}

/// Files appended behind the original ones, whose offsets stay valid that way.
struct Appended {
    start: u64,
    data: Vec<u8>,
}

impl Appended {
    /// Has no checksum: the fuse that would check it is turned off as well.
    fn add(&mut self, contents: &[u8]) -> Value {
        let offset = self.start + self.data.len() as u64;
        self.data.extend_from_slice(contents);
        json!({ "size": contents.len(), "offset": offset.to_string() })
    }

    fn add_dir(&mut self, dir: &Dir) -> Value {
        let mut files = Map::new();
        let name = |path: &Path| path.file_name().unwrap_or_default().to_string_lossy().into_owned();
        for dir in dir.dirs() {
            files.insert(name(dir.path()), self.add_dir(dir));
        }
        for file in dir.files() {
            files.insert(name(file.path()), self.add(file.contents()));
        }
        json!({ "files": files })
    }
}

/// Writes a plugin-enabled version of the original archive `source` to `output`.
pub(super) fn build(source: &Path, output: &Path) -> io::Result<()> {
    let mut archive = Archive::open(source)?;
    let mut package = archive.package()?;
    if package["main"] != CLAUDE_ENTRY {
        return Err(invalid("Claude 的启动入口已变化，需要更新 LiteLoaderCC"));
    }
    package["main"] = LOADER_ENTRY.into();

    let mut appended = Appended { start: archive.data_length, data: Vec::new() };
    let package = appended.add(&serde_json::to_vec_pretty(&package)?);
    let loader = appended.add_dir(&LOADER);
    let files = &mut archive.header["files"];
    files["package.json"] = package;
    files["loader"] = loader;

    let mut json = serde_json::to_vec(&archive.header)?;
    let json_length = json.len() as u32;
    json.resize(json.len().next_multiple_of(4), 0);
    let payload_size = 4 + json.len() as u32;

    let mut out = File::create(output)?;
    for value in [4, 4 + payload_size, payload_size, json_length] {
        out.write_all(&value.to_le_bytes())?;
    }
    out.write_all(&json)?;
    archive.file.seek(SeekFrom::Start(archive.data_start))?;
    io::copy(&mut archive.file, &mut out)?;
    out.write_all(&appended.data)?;
    out.sync_all()
}

#[cfg(all(test, target_os = "linux"))]
pub(super) use tests::write_sample;

#[cfg(test)]
mod tests {
    use super::*;
    use std::{env, fs, path::PathBuf};

    fn temp(name: &str) -> PathBuf {
        env::temp_dir().join(format!("llcc-asar-{}-{name}", std::process::id()))
    }

    #[cfg(target_os = "linux")]
    pub(crate) fn write_sample(path: &Path) {
        sample(path, CLAUDE_ENTRY);
    }

    /// A small archive with a file before and after package.json.
    fn sample(path: &Path, main: &str) {
        let package = json!({ "name": "claude", "version": "1.2.3", "main": main }).to_string();
        let mut files = Appended { start: 0, data: Vec::new() };
        let header = json!({ "files": {
            ".vite": { "files": { "build": { "files": { "launcher.js": files.add(b"launch()") } } } },
            "package.json": files.add(package.as_bytes()),
            "native.node": { "size": 5, "unpacked": true },
            "last.txt": files.add("末尾".as_bytes()),
        } })
        .to_string();
        let padded = header.len().next_multiple_of(4);
        let mut out = Vec::new();
        for value in [4, 8 + padded, 4 + padded, header.len()] {
            out.extend_from_slice(&(value as u32).to_le_bytes());
        }
        out.extend_from_slice(header.as_bytes());
        out.resize(16 + padded, 0);
        out.extend_from_slice(&files.data);
        fs::write(path, out).unwrap();
    }

    #[test]
    fn adds_the_loader_and_keeps_the_other_files() {
        let (source, output) = (temp("source"), temp("output"));
        sample(&source, CLAUDE_ENTRY);
        assert_eq!(state(&source).unwrap(), State::Original);
        build(&source, &output).unwrap();
        assert_eq!(state(&output).unwrap(), State::Modified { current: true });

        let mut archive = Archive::open(&output).unwrap();
        let package = archive.package().unwrap();
        assert_eq!((&package["name"], &package["main"]), (&json!("claude"), &json!(LOADER_ENTRY)));
        assert_eq!(archive.read(CLAUDE_ENTRY).unwrap().unwrap(), b"launch()");
        assert_eq!(archive.read("last.txt").unwrap().unwrap(), "末尾".as_bytes());
        assert_eq!(archive.header["files"]["native.node"]["unpacked"], true);
        assert!(archive.read("loader/plugin-host/main.cjs").unwrap().is_some());
        // Only originals are accepted, so a modified archive is never modified twice.
        assert!(build(&output, &temp("twice")).is_err());
        fs::remove_file(source).unwrap();
        fs::remove_file(output).unwrap();
    }

    #[test]
    fn detects_other_loaders_and_unknown_files() {
        let path = temp("other");
        sample(&path, LOADER_ENTRY);
        assert_eq!(state(&path).unwrap(), State::Modified { current: false });
        sample(&path, "index.js");
        assert!(state(&path).is_err());
        fs::write(&path, b"\x04\0\0\0\xff\xff\xff\xff\0\0\0\0\0\0\0\0").unwrap();
        assert!(state(&path).is_err());
        fs::remove_file(path).unwrap();
    }

    /// `LITELOADERCC_ASAR=<app.asar> cargo test -- --ignored real_archive`; the
    /// result is kept at `LITELOADERCC_ASAR_OUT`.
    #[test]
    #[ignore]
    fn real_archive() {
        let source = PathBuf::from(env::var_os("LITELOADERCC_ASAR").unwrap());
        let output = PathBuf::from(env::var_os("LITELOADERCC_ASAR_OUT").unwrap());
        build(&source, &output).unwrap();
        assert_eq!(state(&output).unwrap(), State::Modified { current: true });
    }
}
