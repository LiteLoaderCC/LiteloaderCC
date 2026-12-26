<h1 align="center">LiteLoaderCC</h1>

<p align="center"><a href="README.md">简体中文</a> · <strong>English</strong></p>

<p align="center">
  <img src="installer/src-tauri/icons/icon.png" alt="LiteLoaderCC" width="180" height="180">
</p>

<p align="center"><strong>Extend Claude Desktop with plugins. See what it checks on your computer.</strong></p>

<p align="center">
  <a href="#why-i-built-this">Why I built this</a> ·
  <a href="#what-claude-checks">Privacy findings</a> ·
  <a href="#get-started">Get started</a> ·
  <a href="#plugins">Plugins</a> ·
  <a href="#build-a-plugin">Developers</a> ·
  <a href="#before-you-install">Risks</a>
</p>

## Why I built this

I asked an AI assistant for help with my code. Why did it need to know my motherboard model, my graphics driver version, or how often I pressed a key in its window?

I found [five ways Claude Desktop reports data](docs/field-reference.md#desktop). The one that bothered me most was a device check called **`umber-finch`**. Part of the collection code ships in an encrypted file on your computer. The server supplies the key. In the version I examined, I couldn't find a separate setting to turn that check off.

**Fuck Claude!** I shouldn't have to read code to find out what an app checks on my own computer.

So I built **LiteLoaderCC**, an open-source plugin framework for Claude Desktop. Its [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck/blob/main/README.en.md) plugin shows the checks and the values observed locally. You can manage your own plugins in the same panel.

## What Claude checks

![Claude Desktop 20.3155.1 for Windows: one captured response requested 26 checks. In a separate offline run, 153 local queries produced a report with 136 fields.](docs/images/intro-evidence.en.svg)

The surprise for me was the **five-second input counter**. When the server requests it, the desktop app counts keyboard and mouse events in its main window for five seconds. This counter doesn't read what you type or where you move the mouse. [Read the code analysis (Chinese)](docs/desktop-privacy-guide.md#设备检查是什么).

An [offline test (Chinese)](docs/device-check-umber-finch-conclusions.md#6-离线运行内层程序) also showed queries for machine identifiers, disk models, and listening TCP ports. You can read the [field guide for Desktop, CLI, and Android](docs/field-reference.md) without installing anything.

**Coming from the video?** The filenames and line numbers on screen refer to [commit `d826989`](https://github.com/LiteLoaderCC/LiteloaderCC/tree/d82698985b7819eb05f5b5c3f8cd050687759be4).

## Get started

**[Download the latest release](https://github.com/LiteLoaderCC/LiteloaderCC/releases/latest)** · Windows and macOS (Apple silicon) · [Installer guide](installer/README.en.md) · [Before you install](#before-you-install)

The installer has its own window for status and logs. To view checks or manage plugins, open the panel inside Claude.

<table>
  <tr>
    <td width="40%"><img src="docs/images/login.png" alt="The Set up LiteLoaderCC plugins button on the sign-in screen"></td>
    <td width="60%"><img src="docs/images/panel.png" alt="The LiteLoaderCC panel shows runtime versions above the list of loaded plugins"></td>
  </tr>
  <tr>
    <td align="center">① Open the panel before signing in</td>
    <td align="center">② Check versions and manage plugins inside Claude</td>
  </tr>
</table>

1. **Open the panel.** Choose **Set up LiteLoaderCC plugins** on the sign-in screen. Already signed in? Look for **LiteLoaderCC** in Claude's settings.
2. **View device checks.** Install [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck/blob/main/README.en.md) into the plugins folder, then select **Anti Check** in the sidebar. By default, the panel shows the original values observed on your computer. It's not a record of what the server received.
3. **Manage plugins.** Return to **LiteLoaderCC** to see loaded plugins and **Check for updates**. Fully quit and reopen Claude after adding, updating, or disabling a plugin.

## Plugins

| Plugin | What it does |
| --- | --- |
| `liteloader-home` · Built in | Adds the sign-in shortcut, plugin panel, version information, and update checks. |
| [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck/blob/main/README.en.md) | Shows device checks and their original values. |
| [Network Inspector](https://github.com/LiteLoaderCC/LiteloaderCC-NetworkInspector/blob/main/README.en.md) | Shows network requests made by Claude Desktop. |
| [DevTools on F12](https://github.com/LiteLoaderCC/LiteloaderCC-Devtools/blob/main/README.en.md) | Opens Developer Tools with F12. |

[Browse the plugin directory →](https://github.com/LiteLoaderCC/plugin-list/blob/main/README.en.md)

## Build a plugin

To add a settings page, start with the [plugin developer guide](loader/plugin-host/README.en.md). The host lives in [`loader/`](loader/) and the built-in plugins in [`builtin-plugins/`](builtin-plugins/). See the [installer guide](installer/README.en.md) for platform differences and build notes.

## Before you install

LiteLoaderCC is an independent project, not affiliated with Anthropic. The installer is unsigned and modifies local application files. Plugins run with main-process privileges, so install only plugins you trust. Changing reported data may violate the service's terms. LiteLoaderCC cannot guarantee your account will remain in good standing.

## License

[AGPL-3.0](LICENSE). Claude code excerpts quoted for analysis in `docs/`, `android/`, and `lab/` belong to Anthropic and are not covered by this license. Claude is a trademark of Anthropic.
