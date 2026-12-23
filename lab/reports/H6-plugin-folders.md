# H6 插件文件夹体系（内置 + 用户双根目录）

代码和文档已改完，并已用 `read_file` 回读确认。按要求没有执行命令，**改动尚未经过语法检查或实际启动验证**。

## 改动摘要

**`plugin-host/main.cjs`**
- `main.cjs:105-106`：新增 `this.builtinHome`，默认 `plugin-host/builtin-plugins`，可用 `init({ builtinHome })` 覆盖。`pluginHome` 不变。
- `main.cjs:143-145`：boot 日志同时打印 `pluginHome` 和 `builtinHome`。
- `main.cjs:207-252`：`discover()` 先扫内置根，再扫用户根，单根扫描拆到新方法 `scanRoot()`。
  - 只扫直接子目录，记录为 `{ id, manifest, dir, source }`，结果仍按 id 排序。
  - 内置根不存在时静默跳过；用户根仍会自动创建。
  - id 重复时先到先得，日志为 `duplicate id "x" already taken by builtin plugin in <dir>`（`main.cjs:244`）。
- `main.cjs:257-267`：输出 `discovered N plugin(s) (builtin=X, user=Y)`，每个插件的摘要加入 `source=`。
- `main.cjs:347-348`：`getPlugins()` 增加 `source` 和布尔字段 `builtin`。

IPC 通道名、RPC 分发、`ctx` API、preload 注册和 `module.exports = { init }` 均未改。

**`plugin-host/README.md`**
- 第 14-57 行：两级目录、内置优先规则、单插件目录约定。
- 第 125-136 行：`getPlugins()` 的新字段。
- 第 165-206、223 行：目录覆盖方式、新日志格式和相关限制。

**需求之外的两处行为变化**
- 单个根目录创建或读取失败时只记日志，另一个根继续扫描（`main.cjs:214-221`）。以前用户目录失败会中断整个 plugins 阶段。
- 所有 `skip` 日志末尾增加 `(source=...)`，摘要中 `source=` 位于 `name=` 之前。按旧格式精确匹配日志的脚本需要调整。

## 目录体系

| source | 位置 | 说明 |
| --- | --- | --- |
| `builtin` | `resources/app/plugin-host/builtin-plugins/` | 随宿主分发，同名 id 优先 |
| `user` | `<exe 目录>/plugins/` | 用户插件，可用 `CLAUDE_PLUGIN_HOME` 改位置 |

单个插件目录：`plugin.json` 必需；`main.cjs`、`renderer.js`、`README.md`、`assets/` 可选。

## 风险与未知

- **内置目录里已有 `devtools-plugin`**：它不是本模块创建的，在我开始时的目录列表中还不存在，写入后回读时才出现。下次启动会自动加载它，F12 或 Ctrl/Cmd+Shift+I 可开关 DevTools。
- **页面可调用它的 RPC**：该插件注册了 `toggle-focused`（`builtin-plugins/devtools-plugin/main.cjs:96`）。宿主不校验调用来源，因此 `claude.ai` 页面脚本也能开关 DevTools。这是宿主的既有限制，如不需要该 RPC，建议移除。
- **内置优先不等于先加载**：合并后统一按 id 排序，内置插件可能晚于用户插件加载。
- **id 区分大小写**：`Foo` 和 `foo` 视为两个插件，与原行为一致。
- **用户无法覆盖内置插件**：目前也没有禁用开关。
- **更新影响**：应用更新或重装可能覆盖 `resources/app`，包括内置插件。

## 建议验证

重启应用后查看 `plugins/plugin-host.log`。按当前文件，预期如下：
1. boot 行包含 `builtinHome=`。
2. 出现 `discovered 3 plugin(s) (builtin=1, user=2)`。
3. `devtools-plugin` 为 `source=builtin`，`demo-plugin` 和 `hello-world` 为 `source=user`，三者均为 `loaded=true`。
4. 在用户目录临时放一个 id 为 `devtools-plugin` 的插件并重启，应出现 `duplicate id` 日志，总数仍为 3。
