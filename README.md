# LiteLoaderCC

面向 Claude Desktop（Electron）的插件加载器，思路类似 LiteLoader：在主进程入口处接管启动流程，加载插件宿主，再交还原应用入口。当前已在测试副本上跑通完整链路：

- 主进程入口注入（`loader/plugin-loader.cjs`）
- 插件宿主：内置 + 用户双目录、`plugin.json` 清单、主进程 `ctx` API、渲染层桥
- 渲染层 preload 注入：`window.claudePlugins`（`ping / getPlugins / invoke / log`）
- 示例插件：`demo-plugin`、`hello-world`
- 内置试点插件：`devtools-plugin`（`F12` / `Ctrl+Shift+I` 切换独立 DevTools 窗口）

## 仓库结构

```
loader/
├─ plugin-loader.cjs               Electron 主入口垫片
└─ plugin-host/
   ├─ main.cjs                     插件宿主核心
   ├─ runtime-preload.cjs          渲染进程 preload 桥
   ├─ README.md                    插件开发文档（清单、ctx API、渲染 API）
   └─ builtin-plugins/
      └─ devtools-plugin/          内置插件：F12 独立 DevTools
plugins/
├─ demo-plugin/                    示例插件：hello / echo RPC + 徽标
└─ hello-world/                    示例插件：greet RPC + 徽标
legacy/mini-loader/                早期原型（仅存档）
```

## 部署形态

目标应用目录（开发副本或后续安装器）：

```
<Claude 安装目录>/app/
├─ claude.exe
├─ resources/
│  ├─ app/
│  │  ├─ .vite/ ...                原应用文件
│  │  ├─ loader/                   拷贝自本仓库 loader/
│  │  └─ package.json              main 改为 "loader/plugin-loader.cjs"
│  └─ ...
└─ plugins/                        用户插件目录（可被 CLAUDE_PLUGIN_HOME 覆盖）
```

- 入口垫片通过 `process.resourcesPath` 定位原 `launcher.js`，交接前拉起插件宿主。
- 当前测试副本仍使用 `resources/app` 目录模式，因此 exe 的 Electron fuses 关掉了 `EnableEmbeddedAsarIntegrityValidation` 与 `OnlyLoadAppFromAsar`；生产形态应对原安装做最小 in-place 改造（仅关完整性校验、继续使用 asar），详见后续安装器工作。
- 环境变量：`CLAUDE_PLUGIN_HOME` 指定用户插件目录；`LITELOADERCC_LOG` 指定入口日志。

## 插件开发

详见 [loader/plugin-host/README.md](loader/plugin-host/README.md)。

最小主进程插件：

```js
module.exports = function (ctx) {
  ctx.rpc.handle('ping-plugin', () => ({ ok: true }));
  ctx.onReady(() => ctx.log('ready'));
};
```

渲染层脚本通过 `window.claudePlugins.invoke('plugin-id', 'method', ...args)` 调用主进程 RPC。

## 状态与路线

- [x] 副本上主进程注入 + 插件宿主 + 渲染桥
- [x] 内置插件目录 + F12 独立 DevTools 插件
- [ ] 重打包 `app.asar` 并以 `OnlyLoadAppFromAsar=on` 验证生产形态
- [ ] 针对原始安装目录的最小 in-place 安装器与回滚
- [ ] 插件启用/禁用、热重载、管理面板
