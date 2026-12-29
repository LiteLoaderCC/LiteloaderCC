# Claude Plugin Host 插件开发文档

<p align="center"><strong>简体中文</strong> · <a href="README.en.md">English</a></p>

[返回 LiteLoaderCC](../../README.md)

适用于 `claude-plugin-host` 1.3.4（实测环境：Electron 45.7.0 / Node 24.23.0）。

## 1. 工作流程

1. `resources/app/loader/plugin-loader.cjs` 先调用 `require('./plugin-host/main.cjs').init({ pluginHome })`，再加载原 launcher（`resources/app/.vite/build/launcher.js`）。
2. 宿主同步扫描插件目录，按 `id` 排序，逐个加载 `main`。此时 `app` 尚未 ready。
3. `app` 触发 `ready` 后，宿主向 `defaultSession` 注册 `runtime-preload.cjs`，然后执行各插件的 `onReady` 回调。
4. 每次 Claude 自己的页面加载时，preload 向主进程取回所有 `renderer` 脚本并依次执行。其他网页不会得到脚本和接口，见“已知限制”。

单个插件出错只会写入日志，不会阻止其他插件或原应用启动。

## 2. 目录结构

```
%APPDATA%\LiteLoaderCC\plugins\    插件目录（pluginHome）
├─ plugin-host.log                宿主日志
├─ plugin-host.json               停用的插件和各插件的设置
└─ <插件目录>/

resources/app/loader/
├─ plugin-loader.cjs              应用入口（package.json main 指向这里）
└─ plugin-host/
   ├─ main.cjs                    主进程宿主
   ├─ runtime-preload.cjs         渲染层桥接
   ├─ state-store.cjs             读写 plugin-host.json
   └─ README.md
```

### 插件目录

- 只扫描直接子目录，不递归查找。目录不存在时自动创建。
- 按目录名顺序扫描，`id` 重复时先到先得，后面的会被跳过，并在日志中记录 `duplicate id`。
- 判断重复只看 `plugin.json` 中的 `id`（区分大小写），与目录名无关。

### 内置插件

仓库根目录 `builtin-plugins/` 中的插件编译进安装器，每次开启注入时复制到插件目录。对宿主来说，它们与其他插件没有区别。

- 按 `plugin.json` 的 `version` 比较：没有安装或已安装的更旧时写入，相同或更新时不替换，安装器日志会逐个说明。因此改动内置插件后要提高 `version`。
- 写入时只覆盖内置插件自己的文件，其他文件和插件不受影响。
- 删除插件目录中的内置插件，下次开启注入时会恢复。直接修改的内容在自带版本更新时会被覆盖，要长期改动请复制一份，并换用其他目录名和 `id`。
- `login-notice` 从 1.7.0 起并入 `liteloader-home`，设置会自动迁移。插件目录里留下的旧版不再加载，可以删除。
- 新增内置插件时，在 `builtin-plugins/` 下建立与 `id` 同名的目录，再重新构建安装器。以 `.` 开头的顶层文件和目录，以及 `docs/`，不会编译进去。
- `anti-check` 有自己的[仓库](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck)，在这里是 Git 子模块。用户可以在主页里直接更新到它的新标签，不必等安装器。发布安装器前，把子模块换到新标签并提交：

  ```sh
  git submodule update --init
  git -C builtin-plugins/anti-check fetch --tags
  git -C builtin-plugins/anti-check checkout v1.2.3
  git add builtin-plugins/anti-check
  ```

### 停用插件

在 Claude 设置窗的 LiteLoaderCC 主页可以逐个开关插件，重启 Claude 后生效。停用的插件仍会列出，但 `main` 和 `renderer` 都不执行。提供主页的 `liteloader-home` 不能停用。

结果保存在 `plugin-host.json`：

```json
{
  "disabled": ["network-inspector"],
  "settings": { "devtools-plugin": { "f12": false } }
}
```

文件不存在时所有插件都启用。文件损坏时按不存在处理，原内容另存为 `plugin-host.json.bad`。请在 Claude 退出后再手动修改，否则可能被覆盖。

### 单个插件目录

```
<插件目录>/
├─ plugin.json      清单，必需
├─ icon.svg         图标，可选，由清单的 icon 指定
├─ main.cjs         主进程入口，可选，由清单的 main 指定
├─ renderer.js      渲染层脚本，可选，由清单的 renderer 指定
├─ README.md        插件说明，可选
└─ assets/          图片、样式等资源，可选
```

宿主只读取 `plugin.json` 以及其中 `main`、`renderer` 指向的文件，`icon` 由 `liteloader-home` 读取。`README.md`、`assets/` 等不会自动加载，主进程代码可通过 `ctx.dir` 定位并读取。

## 3. plugin.json

| 字段 | 必需 | 说明 |
| --- | --- | --- |
| `id` | 是 | 唯一标识，匹配 `/^[a-z0-9._-]+$/i`。缺失、非法或重复的插件会被跳过 |
| `name` | 否 | 显示名称，默认等于 `id` |
| `version` | 否 | 版本号，默认 `0.0.0` |
| `author` | 否 | 作者，默认空字符串 |
| `repository` | 否 | GitHub 仓库，如 `owner/name`，用于检查更新，见“发布与更新” |
| `description` | 否 | 描述，默认空字符串 |
| `icon` | 否 | 插件图标，相对插件目录的路径，见下文 |
| `main` | 否 | 主进程入口，相对插件目录的路径 |
| `renderer` | 否 | 渲染层脚本，相对插件目录的路径 |

`icon`、`main` 和 `renderer` 不能指向插件目录之外。目录名不必与 `id` 相同，建议保持一致。

```json
{
  "id": "hello-world",
  "name": "Hello World",
  "version": "1.0.0",
  "description": "Sample plugin: main + pure-DOM renderer",
  "icon": "icon.svg",
  "main": "main.cjs",
  "renderer": "renderer.js"
}
```

### 图标

图标显示在 LiteLoaderCC 主页的插件卡片、插件设置页的标题和设置窗左侧的导航中。支持 `.svg`、`.png`、`.jpg`、`.jpeg` 和 `.webp`，最大 256 KB，建议用正方形。没有声明或无法读取时显示拼图图标，原因写入宿主日志。

- **单色图标**：SVG 中只要出现 `currentColor`，就只取形状，颜色跟随界面文字，深浅色主题都清晰。
- **彩色图标**：其他图片按原样显示，在卡片中会铺满图标区域。

内置插件的图标画在 20×20 的网格上，线宽 1.25，可以参考 `builtin-plugins/liteloader-home/icon.svg`。

## 4. 主进程插件

`main` 可以导出函数 `(ctx) => {}`，也可以导出带 `apply(ctx)` 方法的对象。

```js
'use strict';

module.exports = function (ctx) {
  ctx.rpc.handle('greet', (who) => ({ ok: true, greeting: 'Hello, ' + (who || 'world') + '!' }));
  ctx.onReady(() => ctx.log('app is ready'));
};
```

入口可以是异步函数，但宿主不会等待它完成。若返回的 Promise 被拒绝，插件会被标记为加载失败，已注册的 RPC 也会清空。

### ctx API

| 成员 | 说明 |
| --- | --- |
| `ctx.id` | 插件 id |
| `ctx.manifest` | 解析后的 `plugin.json` 对象 |
| `ctx.dir` | 插件目录的绝对路径 |
| `ctx.log(...args)` | 写日志，自动加 `[插件id]` 前缀 |
| `ctx.getSettings()` | 返回本插件设置的副本，没有设置时为 `{}` |
| `ctx.setSettings(patch)` | 按顶层键合并并保存，值为 `undefined` 的键会删除；返回合并后的设置 |
| `ctx.onReady(fn)` | `app` ready 后执行；若已 ready 则立即执行 |
| `ctx.on(event, cb)` | 订阅插件间共享的事件总线，返回取消订阅函数 |
| `ctx.emit(event, ...args)` | 向总线发送事件；没有监听者时返回 `false` |
| `ctx.rpc.handle(method, fn)` | 注册供渲染层调用的方法，可返回 Promise；同名注册会覆盖旧的并记录警告 |

- `onReady` 和 `on` 的回调出错时只写日志，不会抛出。
- 事件总线只在主进程内有效，不会转发到渲染层，也不会补发历史事件。请在入口函数中调用 `ctx.on`，不要放到 `onReady` 里，否则可能错过其他插件在 ready 阶段发送的事件。
- 事件名在所有插件间共享，建议使用 `插件id:事件名` 格式。
- 设置以 JSON 保存，每个插件最多 64 KB。设置页随时可能修改它，请在使用时调用 `ctx.getSettings()`，不要在启动时缓存。
- 插件可以直接 `require('electron')`；依赖 ready 的 Electron API 请放在 `onReady` 中使用。

## 5. 渲染层脚本

`renderer` 是普通浏览器脚本，没有 `require`，也不支持顶层 `import` / `export`。请用 IIFE 包裹，避免与其他插件的全局变量冲突。

### claudePlugins API

`globalThis.claudePlugins` 只存在于渲染层插件所在的隔离世界，页面自身的脚本访问不到。在 DevTools 控制台里使用时，要先把左上角的执行上下文从 `top` 切换到 Electron 的隔离环境。

| 方法 | 返回值 |
| --- | --- |
| `ping()` | `Promise<{ ok, host, version, pid, ts, plugins }>`，`plugins` 为插件数量 |
| `getPlugins()` | `Promise<Array<{ id, name, version, description, enabled, loaded, rpcMethods }>>`，`enabled` 为下次启动时是否启用 |
| `invoke(pluginId, method, ...args)` | `Promise`，结果为对应 RPC 处理函数的返回值 |
| `log(msg)` | 无返回值，`msg` 会转为字符串，超过 4000 字符会截断 |
| `getSettings(pluginId)` | `Promise`，结果为该插件的设置，没有设置时为 `{}` |
| `setSettings(pluginId, patch)` | `Promise`，规则与 `ctx.setSettings` 相同 |
| `registerSettingsPage(pluginId, { render })` | 无返回值，为插件注册设置页，见下文 |
| `setPluginEnabled(pluginId, enabled)` | `Promise`，启用或停用插件，重启后生效 |
| `settingsPages` | 已注册的设置页，`Map<pluginId, { render }>` |

因 `id` 重复而被跳过的插件不会出现在 `getPlugins()` 的结果中。

```js
(function () {
  'use strict';
  const api = globalThis.claudePlugins;
  if (!api) return;

  api.invoke('hello-world', 'greet', 'renderer')
    .then((r) => api.log(r.greeting))
    .catch((e) => api.log('greet failed ' + e.message));
})();
```

- RPC 参数和返回值必须能被结构化克隆，不能传递函数或 DOM 节点。
- 脚本执行时 `document.body` 可能还不存在，操作 DOM 前请先判断，并用 `DOMContentLoaded` 兜底。
- 脚本只在 Claude 自己页面的主框架里执行：`https://claude.ai`、第三方模式的 `app://localhost`，以及自带窗口 `claude-ui://bundle`。如只需在某个页面运行，请自行检查 `location`。

### 设置页

插件可以选择提供自己的设置页。注册后，Claude 设置窗左侧的 LiteLoaderCC 右边会出现展开箭头，展开后列出这些插件；主页的插件卡片上也会出现设置按钮。

```js
(() => {
  'use strict';
  const ID = 'hello-world';

  claudePlugins.registerSettingsPage(ID, {
    async render(container, ui) {
      const settings = await claudePlugins.getSettings(ID);
      container.append(ui.group('General',
        ui.row({ title: 'Greeting', description: 'Shown at startup' },
          ui.text({ value: settings.greeting, placeholder: 'Hello' },
            (greeting) => claudePlugins.setSettings(ID, { greeting }))),
        ui.row({ title: 'Loud' },
          ui.toggle(settings.loud, (loud) => claudePlugins.setSettings(ID, { loud })))));
    },
  });
})();
```

`render` 在每次打开该页时执行，可以是异步函数，也可以返回一个在离开页面时调用的清理函数。`container` 是空的 `div`，可以放入任意 DOM 元素。`ui` 提供与主页风格一致的控件，都返回 DOM 元素：

| 成员 | 说明 |
| --- | --- |
| `ui.lang` | 界面语言：`en`、`zh-CN` 或 `zh-TW`；主页为日语时传入 `en` |
| `ui.group(title, ...rows)` | 一张卡片，`title` 为空字符串时不显示标题 |
| `ui.row({ title, description }, control)` | 一行设置，`description` 可省略 |
| `ui.toggle(value, onChange)` | 开关；`onChange` 失败时会拨回原位 |
| `ui.select(options, value, onChange)` | 下拉框，`options` 为 `[值, 显示文字]` 数组 |
| `ui.text({ value, placeholder, maxLength }, onChange)` | 文本框，停止输入约 0.4 秒后触发；`maxLength` 默认 200 |
| `ui.button(label, onClick, { primary })` | 按钮，`primary: true` 为醒目的主按钮；`onClick` 完成前不会重复触发 |

`onChange` 和 `onClick` 可以返回 `Promise`，出错时页面顶部会显示错误信息。设置页由 `liteloader-home` 显示，没有该插件时注册不会有任何效果。完整示例见 [`devtools-plugin`](https://github.com/LiteLoaderCC/LiteloaderCC-Devtools/blob/main/README.md)。

登录页登录按钮下方的入口会在独立窗口中显示同样的设置页，方便在登录前使用。这个窗口的地址是 `app://localhost/liteloadercc`，`renderer` 脚本也会在其中执行，需要注意：

- 注册设置页的代码不要放在只匹配 `https://claude.ai` 的判断之后，否则窗口里看不到该设置页。
- 窗口里没有 Claude 的页面、样式类和登录状态，也不能访问网络。请使用 `ui` 控件和 `--cds-*` 颜色变量，其他数据通过 RPC 从主进程获取。

## 6. 发布与更新

在 `plugin.json` 中写上 `repository` 后，LiteLoaderCC 主页会检查新版本，并在插件卡片上显示“更新到 vX”按钮。更新由用户点击，不会自动安装，重启 Claude 后生效。

### 发布新版本

1. 把 `plugin.json` 的 `version` 改为新版本号，格式固定为 `1.2.3`，然后提交。
2. 推送同名标签 `v1.2.3`。标签与 `version` 不一致时，打包和更新都会失败。
3. GitHub Actions 检查清单和脚本语法，打包成 `<id>-1.2.3.zip` 并创建 Release。

插件仓库只需要这一个文件，保存为 `.github/workflows/release.yml`：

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

已发布的标签不要移动或重用：jsDelivr 会永久缓存每个版本的文件，有问题请发布新的版本号。

### 更新过程

- 版本号和文件来自 jsDelivr。它读取的是仓库里的 Git 标签，不是 Release 附件，所以构建产物需要提交到仓库。
- 打开主页时检查一次，30 分钟内不重复；点“检查更新”会立即重查。新标签通常几分钟后可见，请求只包含仓库名。
- 主页还会比较宿主版本和 LiteLoaderCC 最新的标签，有新版时在顶部提示下载安装器。没有独立仓库的内置插件和加载器只随安装器更新，所以发布安装器时要同时提高 `loader/plugin-host/main.cjs` 的 `HOST_VERSION`，测试会检查两者一致。
- 每个文件都校验 jsDelivr 给出的 SHA-256，新版的 `id` 必须相同。写入失败时恢复旧文件。
- 只覆盖新版包含的文件，插件自己生成的文件会保留；新版删掉的文件也会留下。以 `.` 开头的顶层文件和目录不安装。
- 上限为 500 个文件、共 20 MB。预发布版本（如 `1.2.3-beta`）不会提示。
- 插件目录是链接或 Git 仓库时不更新，请在原处拉取。
- 更新直接来自作者的标签，不经过 [plugin-list](https://github.com/LiteLoaderCC/plugin-list) 的收录检查。

## 7. IPC 通道

以下为内部实现，插件应使用 `claudePlugins`，不要直接依赖通道名。

| 通道 | 方式 | 用途 |
| --- | --- | --- |
| `claude-plugin-host:rpc` | `invoke` / `handle` | `ping`、`getPlugins`、`plugin.invoke`、`plugin.setEnabled`、`settings.get`、`settings.set` |
| `claude-plugin-host:preload-ready` | `send` | preload 启动通知 |
| `claude-plugin-host:preload-log` | `send` | 渲染层日志 |
| `claude-plugin-host:get-renderer-scripts` | `sendSync` | 获取渲染层脚本 |

## 8. 日志与调试

- 宿主日志默认位于 `<pluginHome>/plugin-host.log`，同时输出到主进程控制台，时间为 UTC。
- 入口日志由 `plugin-loader.cjs` 写入环境变量 `LITELOADERCC_LOG` 指定的文件，默认是系统临时目录下的 `liteloadercc-loader.log`。
- 插件目录默认是 `%APPDATA%\LiteLoaderCC\plugins`（安装目录不可写时也能正常读写），按以下顺序确定：环境变量 `CLAUDE_PLUGIN_HOME`、`%APPDATA%\LiteLoaderCC\settings.json` 中的 `pluginHome`（绝对路径，可在安装器的“高级”中设置）、默认目录。macOS 以 `~/Library/Application Support/LiteLoaderCC` 代替 `%APPDATA%\LiteLoaderCC`，Linux 使用 `~/.config/LiteLoaderCC`（或 `XDG_CONFIG_HOME` 下的同名目录）。宿主日志会随之移动。

```powershell
$env:CLAUDE_PLUGIN_HOME = 'D:\my-plugins'
# 然后在同一终端中启动应用
```

修改后的生效方式：

| 修改内容 | 生效方式 |
| --- | --- |
| 已有的 `renderer` 脚本 | 重新加载页面 |
| `main` 或 `plugin.json`，新增、删除或开关插件 | 重启应用 |

常见日志：

| 日志 | 含义 |
| --- | --- |
| `boot ... pluginHome=...` | 宿主启动，以及实际使用的插件目录 |
| `discovered N plugin(s)` | 发现的插件总数，不含被跳过的插件 |
| `plugin <id>: ... loaded=...` | 单个插件的加载摘要 |
| `plugin <id>: disabled` | 插件已停用，没有加载 |
| `ignoring damaged ...plugin-host.json: ...` | 状态文件损坏，所有插件按启用处理 |
| `skip <目录>: ...` | 清单缺失、JSON 错误，或 id 非法、重复 |
| `skip <目录>: duplicate id "<id>" already taken by ...` | `id` 重复，已使用先扫描到的插件 |
| `stage "plugins" failed: ...` | 插件目录无法创建或读取，没有加载任何插件 |
| `plugin <id> failed to load: ...` | `main` 加载或执行失败 |
| `renderer script of <id> skipped: ...` | 渲染层脚本无法读取 |
| `skip <id>: now part of ...` | 该插件已并入另一个插件，旧目录可以删除 |
| `[liteloader-home] updated <id> from ...` | 插件已更新，重启后生效 |
| `[liteloader-home] update check of <id> failed: ...` | 无法从 jsDelivr 取得版本 |
| `icon of <id> ignored: ...` | 图标路径、格式或大小不符合要求，或文件无法读取 |
| `renderer plugin failed: <id> ...` | 渲染层脚本同步执行时抛出异常 |
| `rpc ... failed ...` | RPC 调用失败，附错误堆栈 |
| `rpc refused: ...` | 拒绝了不属于 Claude 的页面发来的调用 |

## 9. 已知限制

**安全**

- 插件主进程代码没有沙箱，拥有完整的 Node.js 和 Electron 权限。只安装可信插件。
- 宿主按发送方主框架的网址校验每次调用，只接受 `https://claude.ai`、`app://localhost` 和 `claude-ui://bundle`。内置浏览器里的网页等其他来源拿不到脚本和接口，直接调用 RPC 也会被拒绝。
- 处理函数仍应校验参数，不要提供执行命令、读写任意文件之类的通用能力：所有渲染层插件都能调用彼此的 RPC。
- 渲染层日志内容由页面提供，不应视为可信数据。

**注入范围**

- preload 只注册到 `defaultSession` 以及宿主启动后新建的 session。
- preload 会在子框架中运行，但渲染层插件脚本和 `claudePlugins` 只在主框架提供。
- 单页应用的路由切换不会重新执行脚本；若页面重绘移除了插件元素，需自行用 `MutationObserver` 等方式恢复。

**执行环境**

- 渲染层脚本通过间接 `eval` 在 preload 的隔离世界执行，无法直接访问页面的 JS 变量。若窗口关闭了 `contextIsolation`，则没有这层隔离。
- 隔离世界与页面共享 DOM，插件元素可能受页面样式影响，也可能被页面读取、修改或移除。
- 所有渲染层插件共享同一个隔离世界，彼此没有隔离，也能读写彼此的设置。不要在设置中保存密钥。

**功能**

- 没有热重载、卸载和依赖声明。
- 主进程不能通过 `ctx` 主动向渲染层推送消息。
- 日志文件不会自动轮转。
