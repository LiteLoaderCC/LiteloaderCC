# LiteLoaderCC Installer

<p align="center"><a href="README.md">简体中文</a> · <strong>English</strong></p>

[LiteLoaderCC](../README.en.md) · [Window and settings](#window-and-settings) · [Windows](#windows) · [macOS](#macos) · [Linux](#linux) · [Build notes](#build-notes) · [Files](#files)

The installer is a separate Tauri 2 application for Windows, macOS, and Linux. It shows the detected Claude Desktop version, install location, current loader status, and a live activity log. To manage individual plugins, open **LiteLoaderCC** inside Claude instead.

> [!IMPORTANT]
> This unofficial installer changes local application files. Keep the backup for your version of Claude until you restore the original. Closing the installer alone does not undo changes.

## Window and settings

The default window is 520 × 344. Use the title bar to refresh the installation status or switch between light, dark, and system appearance. The theme is remembered. The animated logo respects reduced motion.

- **Language:** Open **Advanced** to choose English, Simplified Chinese, Traditional Chinese, Japanese, or the system default. Unsupported system languages fall back to English.
- **Plugin folder:** You can open the current folder, select another one, or restore the default. Restart Claude for changes to take effect. Changing folders does not migrate user plugins or their settings. The `CLAUDE_PLUGIN_HOME` environment variable takes precedence.
- **Network proxy:** An invalid setting may prevent startup. If the configured proxy is unavailable, connections fail rather than silently switching to a direct connection. Local addresses and independent tools may behave differently.
- **Claude mode (macOS):** Subscription and third-party deployments use different data folders. Changing this setting requires Claude to be closed. Administrator-managed deployments take precedence.

## Windows

The installer requests administrator privileges. A disabled switch can mean that Claude is missing or that the installer lacks permission. Check the status message first. The activity log keeps the latest 500 lines.

### Updates and recovery

Fully quit Claude, including its tray process, before changing installation state. Switching the loader off restores the backed-up application files for that version. It does **not** restore the original Windows file ownership or ACLs. A missing backup may require reinstalling Claude.

Claude updates install into version-specific directories. Check the detected version again after an update. Start Claude from the Start menu, its normal shortcut, or its Windows app execution alias. Launching the inner executable directly can omit the MSIX package identity.

## macOS

**First launch.** The installer's ad hoc signature lets macOS check the app bundle's integrity. It does not verify the developer's identity or provide Apple notarization.

- If macOS cannot verify the developer, review [Apple's guidance](https://support.apple.com/en-us/102445). Only if you trust the download, use **System Settings → Privacy & Security → Open Anyway** for this installer when offered.
- If macOS reports damage or malware, stop and contact the maintainers with the release version and alert text.

The installer looks in `/Applications` and then the current user's Applications folder. The released app runs on both Intel and Apple silicon.

| Choice | What it means |
| --- | --- |
| Original app | The installer keeps the original in a backup. Restore it before updating Claude. |
| Separate copy | The original stays in place. Turning the loader off removes the separate app, not its separate user data. |
| Shared data | Both apps use the same Claude data folder. Do not run them at the same time. |
| Separate data | The copy has its own Claude data folder and needs a fresh sign-in. The `~/.claude` directory is still shared. |

A modified copy does not carry Anthropic's original signature. macOS can ask again for app permissions or Keychain access, and features tied to the original entitlements may not work. Check for an unanswered macOS prompt if the window stays blank on first launch.

## Linux

The installer supports the official Claude Desktop package on Ubuntu 22.04, Debian 12, and later, on x86_64 and arm64. Install the package for your architecture, then open LiteLoaderCC Installer from the application menu:

```sh
sudo apt install ./LiteLoaderCC-Installer-*.deb
```

Claude's files belong to root, so your system asks for a password when you use the switch. The installer backs up the original `app.asar` and replaces only that file. Updating Claude through apt puts the original back; turn the loader on again afterwards. Removing the installer package does not restore Claude, so turn the loader off first. Whether a plugin works on Linux depends on the plugin.

## Build notes

The static [frontend](ui/) uses [Tauri configuration](src-tauri/tauri.conf.json) and a [Rust backend](src-tauri/src/). All platforms share the UI and log format. Platform configuration overrides the window settings, so keep the platform files and frontend dimensions consistent.

- **Windows:** Windows 10 or 11, stable Rust with MSVC, Visual Studio C++ Build Tools, WebView2, and Node.js for the pinned Tauri CLI.
- **macOS:** Rust and the Xcode command-line tools. Releases are built with `--target universal-apple-darwin`, which needs both Rust targets.
- **Linux:** Rust, Node.js, and `libwebkit2gtk-4.1-dev`. Build with `--bundles deb`.
- **UI copy:** Run `node installer/check-i18n.mjs` from the repository root after editing strings. The translations live in [ui/i18n.js](ui/i18n.js).

The [package scripts](package.json) use Tauri CLI 2.9.1. The loader and built-in plugins are embedded at build time; changing their source requires a fresh installer build. `builtin-plugins/anti-check` is a Git submodule, so run `git submodule update --init` from the repository root before the first build. The Windows executable needs its accompanying resources. Keep these together when moving a build.

## Files

| Purpose | Location |
| --- | --- |
| Windows settings and plugins | `%APPDATA%\LiteLoaderCC\` |
| Windows application backups | `%APPDATA%\LiteLoaderCC\backup\<version>\` |
| Windows shortcut backups | `%APPDATA%\LiteLoaderCC\backup\shortcuts\<timestamp>\` |
| Windows startup log | `%TEMP%\liteloadercc-loader.log` or `LITELOADERCC_LOG` |
| macOS settings and plugins | `~/Library/Application Support/LiteLoaderCC/` |
| macOS original app backup | `~/Library/Application Support/LiteLoaderCC/backup.noindex/Claude.original` |
| Linux settings and plugins | `~/.config/LiteLoaderCC/`, or the same folder in `XDG_CONFIG_HOME` |
| Linux original `app.asar` | `/var/lib/liteloadercc/app.asar.original` |
| Host log and plugin settings | `plugin-host.log` and `plugin-host.json` inside the active plugin folder |

For the full platform implementation notes, see the [Chinese reference](README.md).
