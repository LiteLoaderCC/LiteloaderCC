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
    tauri_build::try_build(attributes).expect("failed to run tauri-build");
}
