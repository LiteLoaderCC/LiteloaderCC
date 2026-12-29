# Claude Plugin Host: developer guide

<p align="center"><a href="README.md">简体中文</a> · <strong>English</strong></p>

[Back to LiteLoaderCC](../../README.en.md) · [First plugin](#your-first-plugin) · [Manifest](#manifest) · [Lifecycle](#lifecycle) · [API](#plugin-api) · [Updates](#releases-and-updates) · [Logs](#logs-and-troubleshooting)

This guide covers `claude-plugin-host` 1.3.4. The reference environment is Electron 45.7.0 with Node.js 24.23.0.

## Your first plugin

Start with a settings page. You only need two files and no main-process code. In the LiteLoaderCC plugins directory, create a folder named `hello-world` with these files:

```text
hello-world/
├── plugin.json
└── renderer.js
```

**`plugin.json`**

```json
{
  "id": "hello-world",
  "name": "Hello World",
  "version": "1.0.0",
  "description": "A greeting you can edit in Settings.",
  "renderer": "renderer.js"
}
```

**`renderer.js`**

```js
(() => {
  'use strict';
  const api = globalThis.claudePlugins;
  if (!api) return;
  const id = 'hello-world';

  api.registerSettingsPage(id, {
    async render(container, ui) {
      const settings = await api.getSettings(id);
      const preview = document.createElement('p');
      preview.textContent = settings.greeting || 'Hello!';

      const field = ui.text(
        { value: settings.greeting, placeholder: 'Hello!', maxLength: 80 },
        async (greeting) => {
          await api.setSettings(id, { greeting });
          preview.textContent = greeting || 'Hello!';
        }
      );

      container.append(
        ui.group('General', ui.row({ title: 'Greeting' }, field)),
        preview
      );
    },
  });
})();
```

Restart Claude, open **Settings → LiteLoaderCC**, and select **Hello World**. Type a greeting and pause briefly. The preview should change. Reopen the page to verify that the greeting was saved.

## Manifest

`plugin.json` lives at the root of each plugin folder. The folder name is independent of the ID, but keeping them identical makes the plugin easier to find.

| Key | Meaning |
| --- | --- |
| `id` | Required. Unique, case-sensitive identifier matching `/^[a-z0-9._-]+$/i`. |
| `name` | Display name. Defaults to `id`. |
| `version` | Defaults to `0.0.0`. Use `major.minor.patch` for releases. |
| `author`, `description` | Optional metadata. Each defaults to an empty string. |
| `repository` | GitHub repository in `owner/name` form for update checks. |
| `icon` | Optional path to a square SVG, PNG, JPG, JPEG, or WebP, up to 256 KB. |
| `main` | Optional CommonJS entry point, usually `main.cjs`. |
| `renderer` | Optional browser script, usually `renderer.js`. |

Paths must stay inside the plugin folder. LiteLoaderCC uses the shapes in SVG icons containing `currentColor` as a mask so the color follows the theme. Other icons retain their colors. See the [built-in home icon](../../builtin-plugins/liteloader-home/icon.svg).

The host does not load other assets automatically. Main-process code can locate bundled assets relative to `ctx.dir`.

## Lifecycle

1. **Discovery.** The host scans direct subdirectories of the plugin directory in folder-name order. For duplicate IDs, the first folder wins. Invalid or duplicate manifests are skipped and logged.
2. **Startup.** Enabled plugins load in ID order before Electron is ready. A plugin's `main` may export a function taking `ctx` or an object with an `apply(ctx)` method. The host does not await an async entry point. A rejection marks that plugin as failed and clears its RPC handlers.
3. **Ready.** The host runs `ctx.onReady` callbacks when Electron is ready. Register event listeners during startup so they don't miss events from other plugins.
4. **Page load.** The host runs renderer scripts in supported Claude top-level views, including the standalone settings window. A client-side route change does not rerun the script. If you need the DOM, check that `document.body` exists or wait for `DOMContentLoaded`.

Disabled plugins remain listed, but neither entry point runs on the next launch. The built-in `liteloader-home` plugin provides the settings panel and cannot be disabled.

### Settings pages

`liteloader-home` calls `render(container, ui)` each time the user opens a plugin page. It supplies an empty `div` and controls styled to match the host. The function can be async and may return a cleanup function to run when the user leaves.

| Member | Behavior |
| --- | --- |
| `ui.lang` | `en`, `zh-CN`, or `zh-TW`. Plugins get `en` when the home page is in Japanese. |
| `ui.group(title, ...rows)` | Creates a card. An empty title hides the heading. |
| `ui.row({ title, description }, control)` | Pairs a control with a title and optional description. |
| `ui.toggle(value, onChange)` | Reverts the switch if the callback fails. |
| `ui.select(options, value, onChange)` | Takes an array of `[value, label]` string pairs. |
| `ui.text({ value, placeholder, maxLength }, onChange)` | Saves after a short pause or when the change is committed. The default limit is 200 characters. |
| `ui.button(label, onClick, { primary })` | Prevents repeat clicks while the callback is running. Set `primary: true` to highlight the button. |

Control callbacks can return promises. Errors appear at the top of the page. Register the page independently of any chat-specific logic: the standalone settings view has no chat DOM, sign-in state, or network access. See [DevTools on F12](https://github.com/LiteLoaderCC/LiteloaderCC-Devtools/blob/main/README.en.md) for a complete example.

## Plugin API

### Main process

Use a main entry point only when the renderer and built-in controls are not enough. For example, adding `"main": "main.cjs"` to the sample manifest lets you log when the app is ready:

```js
module.exports = (ctx) => {
  ctx.onReady(() => ctx.log('Ready'));
};
```

| Member | Behavior |
| --- | --- |
| `ctx.id`, `ctx.manifest`, `ctx.dir` | Plugin ID, parsed manifest, and absolute plugin directory. |
| `ctx.log(...args)` | Logs with the plugin ID as a prefix. |
| `ctx.getSettings()` | Returns a copy of the saved settings, or `{}`. |
| `ctx.setSettings(patch)` | Merges top-level keys and returns the saved settings. Set a key to `undefined` to remove it. |
| `ctx.onReady(fn)` | Runs when ready, or immediately if already ready. |
| `ctx.on(event, callback)` | Subscribes to the shared main-process event bus. Returns an unsubscribe function. |
| `ctx.emit(event, ...args)` | Returns `false` when there are no listeners. Events are not replayed or forwarded to the renderer. |
| `ctx.rpc.handle(method, fn)` | Registers a handler that may return a promise. Reusing a method name replaces the old handler and logs a warning. |

Prefix shared events with your plugin ID, for example `hello-world:changed`. Read settings when you need them rather than caching them at startup. Each plugin can store up to 64 KB of JSON settings.

### Renderer

Use `globalThis.claudePlugins` rather than internal IPC names. A renderer is a plain browser script: no `require`, top-level `import`, or `export`. Wrap it in a function as in the example above.

| Member | Behavior |
| --- | --- |
| `ping()` | Returns a promise with host information and the plugin count. |
| `getPlugins()` | Lists discovered plugins. `enabled` describes the next launch; `loaded` describes this one. |
| `invoke(pluginId, method, ...args)` | Calls the registered RPC method and returns a promise for its result. |
| `log(message)` | Logs a string, truncated at 4,000 characters. |
| `getSettings(pluginId)`, `setSettings(pluginId, patch)` | Promise-based equivalents of the main-process settings methods. |
| `registerSettingsPage(pluginId, { render })` | Registers a page with the settings panel. |
| `settingsPages` | The map of registered pages, keyed by plugin ID. |
| `setPluginEnabled(pluginId, enabled)` | Changes whether a plugin loads on the next launch. |

### Safety

- Main-process plugins have full Node.js and Electron privileges. Install only trusted plugins and prefer renderer-only designs when possible.
- Renderer plugins share an execution environment and can access each other's settings and RPC methods. **Never store secrets in plugin settings.** Avoid logging credentials or personal data.
- Validate every argument to an RPC handler. Offer specific operations, not unrestricted command execution or file access. Arguments and results must support structured cloning.
- The page shares the DOM with plugins. Treat DOM data as untrusted, render user text with `textContent`, and clean up event listeners when a view closes.

## Releases and updates

Set `repository` in `plugin.json`, commit the files users need, and use the [shared release workflow](../../.github/workflows/plugin-release.yml). A plugin repository can call it from `.github/workflows/release.yml`:

```yaml
name: Release
on:
  push:
    tags: ['v*.*.*']
permissions:
  contents: write
jobs:
  release:
    uses: LiteLoaderCC/LiteloaderCC/.github/workflows/plugin-release.yml@main
```

Set `version` to a stable version such as `1.2.3`, commit, and push the matching tag `v1.2.3`. The workflow checks the manifest and script syntax, builds `<id>-1.2.3.zip`, and creates the release.

The updater reads **tagged repository files** through jsDelivr, not release attachments. Include runtime files in the tag and publish a new version for fixes. Don't move or reuse tags.

- The panel caches update checks for 30 minutes. **Check for updates** forces a refresh. Users choose when to install, then restart Claude.
- The panel also compares the host version with the newest LiteLoaderCC tag and links to the new installer. The loader and built-in plugins without their own repository only update that way, so raise `HOST_VERSION` in `loader/plugin-host/main.cjs` with every installer release. A test checks that both match.
- Updates require a matching plugin ID and valid file hashes. The updater rolls back failed writes. Files absent from the new version remain in place.
- The updater skips top-level dotfiles, prereleases, symlinked plugin directories, and Git checkouts. The package limit is 500 files and 20 MB total.

## Logs and troubleshooting

Plugin directory resolution: `CLAUDE_PLUGIN_HOME` first, then the absolute `pluginHome` path in LiteLoaderCC settings, then the platform default.

| Platform | Default plugin directory |
| --- | --- |
| Windows | `%APPDATA%\LiteLoaderCC\plugins` |
| macOS | `~/Library/Application Support/LiteLoaderCC/plugins` |
| Linux | `~/.config/LiteLoaderCC/plugins`, or the same folder in `XDG_CONFIG_HOME` |

Look in `<pluginHome>/plugin-host.log` for UTC timestamps and the plugin ID. Logs do not rotate automatically. The `boot` entry shows the directory in use. The host stores settings and disabled IDs in `plugin-host.json`. Quit Claude before editing this file manually. If the file is damaged, the host saves a `.bad` copy and starts with defaults.

| Symptom | What to check |
| --- | --- |
| Plugin missing | Look for `skip` or `duplicate id`. Check the folder depth and manifest. |
| Plugin listed but inactive | Check `disabled` and `failed to load`, then restart after changing the manifest, main entry, or enabled state. |
| Settings page missing | Check `renderer plugin failed` and the plugin ID used in `registerSettingsPage`. Reload the page after changing an existing renderer script. |
| Icon missing | Check `icon of <id> ignored` and verify the path, image type, and size. |

Implementation references: [main host](main.cjs), [renderer bridge](runtime-preload.cjs), and [state store](state-store.cjs).
