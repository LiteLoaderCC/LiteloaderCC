use std::{env, fs, path::Path};

/// Top-level parts of a plugin that are left out: `docs` and names with a dot.
/// A submodule's `.git` would also stop the plugin from being updated later.
fn is_left_out(name: &str) -> bool {
    name.starts_with('.') || name == "docs"
}

fn copy_dir(from: &Path, to: &Path, skip: fn(&str) -> bool) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let name = entry.file_name();
        if skip(&name.to_string_lossy()) {
            continue;
        }
        if entry.file_type().unwrap().is_dir() {
            copy_dir(&entry.path(), &to.join(&name), |_| false);
        } else {
            fs::copy(entry.path(), to.join(&name)).unwrap();
        }
    }
}

/// Collects the plugins that src/builtin_plugins.rs embeds.
fn stage_builtin_plugins() {
    let staged = Path::new(&env::var_os("OUT_DIR").unwrap()).join("builtin-plugins");
    if staged.exists() {
        fs::remove_dir_all(&staged).unwrap();
    }
    for entry in fs::read_dir("../../builtin-plugins").unwrap() {
        let entry = entry.unwrap();
        if !entry.file_type().unwrap().is_dir() {
            continue;
        }
        assert!(
            entry.path().join("plugin.json").is_file(),
            "{} has no plugin.json, run: git submodule update --init",
            entry.path().display()
        );
        copy_dir(&entry.path(), &staged.join(entry.file_name()), is_left_out);
    }
}

fn main() {
    let mut attributes = tauri_build::Attributes::new();
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        println!("cargo:rerun-if-changed=windows-manifest.xml");
        let windows = tauri_build::WindowsAttributes::new()
            .app_manifest(include_str!("windows-manifest.xml"));
        attributes = attributes.windows_attributes(windows);
    }
    // The macOS build embeds the loader (src/bundle.rs).
    println!("cargo:rerun-if-changed=../../loader");
    // Embedded on every platform (src/builtin_plugins.rs).
    println!("cargo:rerun-if-changed=../../builtin-plugins");
    stage_builtin_plugins();
    tauri_build::try_build(attributes).expect("failed to run tauri-build");
}
