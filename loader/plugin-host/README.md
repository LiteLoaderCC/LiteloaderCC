# Claude Plugin Host 插件开发文档

适用于 `claude-plugin-host` 0.1.0（实测环境：Electron 45.7.0 / Node 24.23.0）。

## 1. 工作流程

1. `resources/app/loader/plugin-loader.cjs` 先调用 `require('./plugin-host/main.cjs').init({ pluginHome })`，再加载原 launcher（`resources/app/.vite/build/launcher.js`）。
2. 宿主依次同步扫描内置插件目录和用户插件目录，合并后按 `id` 排序，逐个加载 `main`。此时 `app` 尚未 ready。
3. `app` 触发 `ready` 后，宿主向 `defaultSession` 注册 `runtime-preload.cjs`，然后执行各插件的 `onReady` 回调。
4. 每次主框架加载页面时，preload 向主进程取回所有 `renderer` 脚本并依次执行。

单个插件出错只会写入日志，不会阻止其他插件或原应用启动。

## 2. 目录结构

```
<exe 目录>/
├─ plugins/                       用户插件目录（pluginHome）
│  ├─ plugin-host.log             宿主日志
│  ├─ demo-plugin/
│  └─ hello-world/
└─ resources/app/
   └─ loader/
      ├─ plugin-loader.cjs        应用入口（package.json main 指向这里）
      └─ plugin-host/
         ├─ main.cjs              主进程宿主
         ├─ runtime-preload.cjs   渲染层桥接
         ├─ README.md
         └─ builtin-plugins/      内置插件目录（builtinHome），可选
            └─ <插件目录>/
```

### 两级插件目录

| 来源 `source` | 默认位置 | 用途 | 目录不存在时 |
| --- | --- | --- | --- |
| `builtin` | `resources/app/loader/plugin-host/builtin-plugins/` | 内置插件，随宿主分发 | 静默跳过 |
| `user` | `%APPDATA%\LiteLoaderCC\plugins\` | 用户自行安装的插件 | 自动创建 |

- 两个目录都只扫描直接子目录，不递归查找。
- 先扫描内置目录，再扫描用户目录。`id` 重复时先到先得，因此**同名 `id` 内置优先**：用户目录中的同名插件会被跳过，并在日志中记录 `duplicate id`。
- 判断重复只看 `plugin.json` 中的 `id`（区分大小写），与目录名无关。
- 来源不影响加载顺序：合并后统一按 `id` 排序，内置插件不保证先于用户插件加载。
- 两类插件的格式、API 和权限完全相同。
- 自己的插件请放在用户目录。内置目录属于宿主，更新或重装应用时可能被覆盖。

### 单个插件目录

```
<插件目录>/
├─ plugin.json      清单，必需
├─ main.cjs         主进程入口，可选，由清单的 main 指定
├─ renderer.js      渲染层脚本，可选，由清单的 renderer 指定
├─ README.md        插件说明，可选
└─ assets/          图片、样式等资源，可选
```

宿主只读取 `plugin.json` 以及其中 `main`、`renderer` 指向的文件。`README.md`、`assets/` 等不会自动加载，主进程代码可通过 `ctx.dir` 定位并读取。

## 3. plugin.json

| 字段 | 必需 | 说明 |
| --- | --- | --- |
| `id` | 是 | 唯一标识，匹配 `/^[a-z0-9._-]+$/i`。缺失、非法或重复的插件会被跳过 |
| `name` | 否 | 显示名称，默认等于 `id` |
| `version` | 否 | 版本号，默认 `0.0.0` |
| `description` | 否 | 描述，默认空字符串 |
| `main` | 否 | 主进程入口，相对插件目录的路径 |
| `renderer` | 否 | 渲染层脚本，相对插件目录的路径 |

`main` 和 `renderer` 不能指向插件目录之外。目录名不必与 `id` 相同，建议保持一致。

```json
{
  "id": "hello-world",
  "name": "Hello World",
  "version": "1.0.0",
  "description": "Second sample plugin: main + pure-DOM renderer",
  "main": "main.cjs",
  "renderer": "renderer.js"
}
```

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
| `ctx.onReady(fn)` | `app` ready 后执行；若已 ready 则立即执行 |
| `ctx.on(event, cb)` | 订阅插件间共享的事件总线，返回取消订阅函数 |
| `ctx.emit(event, ...args)` | 向总线发送事件；没有监听者时返回 `false` |
| `ctx.rpc.handle(method, fn)` | 注册供渲染层调用的方法，可返回 Promise；同名注册会覆盖旧的并记录警告 |

- `onReady` 和 `on` 的回调出错时只写日志，不会抛出。
- 事件总线只在主进程内有效，不会转发到渲染层，也不会补发历史事件。请在入口函数中调用 `ctx.on`，不要放到 `onReady` 里，否则可能错过其他插件在 ready 阶段发送的事件。
- 事件名在所有插件间共享，建议使用 `插件id:事件名` 格式。
- 插件可以直接 `require('electron')`；依赖 ready 的 Electron API 请放在 `onReady` 中使用。

## 5. 渲染层脚本

`renderer` 是普通浏览器脚本，没有 `require`，也不支持顶层 `import` / `export`。请用 IIFE 包裹，避免与其他插件的全局变量冲突。

### window.claudePlugins API

| 方法 | 返回值 |
| --- | --- |
| `ping()` | `Promise<{ ok, host, version, pid, ts, plugins }>`，`plugins` 为插件数量 |
| `getPlugins()` | `Promise<Array<{ id, name, version, description, source, builtin, loaded, rpcMethods }>>` |
| `invoke(pluginId, method, ...args)` | `Promise`，结果为对应 RPC 处理函数的返回值 |
| `log(msg)` | 无返回值，`msg` 会转为字符串，超过 4000 字符会截断 |

`getPlugins()` 中与来源有关的字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `source` | `'builtin' \| 'user'` | 插件来自内置目录还是用户目录 |
| `builtin` | `boolean` | 等价于 `source === 'builtin'` |

因 `id` 重复而被跳过的插件不会出现在结果中。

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
- 脚本在每次主框架加载时都会执行，包括 `claude-ui://` 主窗口和 `https://claude.ai` 页面。如只需在某个页面运行，请自行检查 `location`。

## 6. IPC 通道

以下为内部实现，插件应使用 `claudePlugins`，不要直接依赖通道名。

| 通道 | 方式 | 用途 |
| --- | --- | --- |
| `claude-plugin-host:rpc` | `invoke` / `handle` | `ping`、`getPlugins`、`plugin.invoke` |
| `claude-plugin-host:preload-ready` | `send` | preload 启动通知 |
| `claude-plugin-host:preload-log` | `send` | 渲染层日志 |
| `claude-plugin-host:get-renderer-scripts` | `sendSync` | 获取渲染层脚本 |

## 7. 日志与调试

- 宿主日志默认位于 `<pluginHome>/plugin-host.log`，同时输出到主进程控制台，时间为 UTC。
- 入口日志由 `plugin-loader.cjs` 写入环境变量 `LITELOADERCC_LOG` 指定的文件，默认是系统临时目录下的 `liteloadercc-loader.log`。
- 用户插件目录默认是 `%APPDATA%\LiteLoaderCC\plugins`（安装目录不可写时也能正常读写），按以下顺序确定：环境变量 `CLAUDE_PLUGIN_HOME`、`%APPDATA%\LiteLoaderCC\settings.json` 中的 `pluginHome`（绝对路径，可在安装器的“高级”中设置）、默认目录。macOS 以 `~/Library/Application Support/LiteLoaderCC` 代替 `%APPDATA%\LiteLoaderCC`。宿主日志会随之移动。
- 内置插件目录不受该环境变量影响，只能通过 `init({ builtinHome })` 覆盖。

```powershell
$env:CLAUDE_PLUGIN_HOME = 'D:\my-plugins'
# 然后在同一终端中启动应用
```

修改后的生效方式：

| 修改内容 | 生效方式 |
| --- | --- |
| 已有的 `renderer` 脚本 | 重新加载页面 |
| `main` 或 `plugin.json`，新增或删除插件 | 重启应用 |

常见日志：

| 日志 | 含义 |
| --- | --- |
| `boot ... pluginHome=... builtinHome=...` | 宿主启动，以及实际使用的两个插件目录 |
| `discovered N plugin(s) (builtin=X, user=Y)` | 发现的插件总数和各来源数量，不含被跳过的插件 |
| `plugin <id>: source=... loaded=...` | 单个插件的加载摘要 |
| `skip <目录>: ... (source=...)` | 清单缺失、JSON 错误，或 id 非法、重复 |
| `skip <目录>: duplicate id "<id>" already taken by builtin plugin in ...` | 用户插件与内置插件同名，已使用内置版本 |
| `scan of <来源> root ... failed: ...` | 整个插件目录无法创建或读取，另一个目录不受影响 |
| `plugin <id> failed to load: ...` | `main` 加载或执行失败 |
| `renderer script of <id> skipped: ...` | 渲染层脚本无法读取 |
| `renderer plugin failed: <id> ...` | 渲染层脚本同步执行时抛出异常 |
| `rpc ... failed ...` | RPC 调用失败，附错误堆栈 |

## 8. 已知限制

**安全**

- 插件主进程代码没有沙箱，拥有完整的 Node.js 和 Electron 权限。只安装可信插件。
- `claudePlugins` 也暴露给页面主世界，且宿主不校验调用来源。因此 `claude.ai` 等页面自身的脚本也能调用任意插件的 RPC。处理函数必须校验参数，不要提供执行命令、读写任意文件之类的通用能力。
- 渲染层日志内容由页面提供，不应视为可信数据。
- `source` / `builtin` 只表示插件所在目录，不代表经过签名或完整性校验。

**注入范围**

- preload 只注册到 `defaultSession` 以及宿主启动后新建的 session。
- preload 会在子框架中运行，但渲染层插件脚本和主世界 API 只在主框架提供。
- 单页应用的路由切换不会重新执行脚本；若页面重绘移除了插件元素，需自行用 `MutationObserver` 等方式恢复。

**执行环境**

- 渲染层脚本通过间接 `eval` 在 preload 的隔离世界执行，无法直接访问页面的 JS 变量。若窗口关闭了 `contextIsolation`，则没有这层隔离。
- 隔离世界与页面共享 DOM，插件元素可能受页面样式影响，也可能被页面读取、修改或移除。
- 所有渲染层插件共享同一个隔离世界，彼此没有隔离。

**功能**

- 没有热重载、卸载、启用/禁用开关、依赖声明和插件配置 API。
- 用户插件不能覆盖同名的内置插件；如需替换，只能移除内置插件或改用其他 `id`。
- 主进程不能通过 `ctx` 主动向渲染层推送消息。
- 日志文件不会自动轮转。
