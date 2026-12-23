// Batch 2: refinement after the first live run of the plugin host.
const sys = `你是一名资深 Electron / Node.js 插件系统工程师，正在继续完善本机 Claude Desktop 测试副本上的 LiteLoader 风格插件加载器。第一版已实测成功：主进程宿主加载了 demo-plugin，session.registerPreloadScript 注入生效，preload 在 claude-ui://bundle/main_window/index.html 和 https://claude.ai/login 两个主框架都执行了 renderer 脚本，RPC ping/plugin.invoke 返回正常，徽标已加入页面。
你可以使用 list_dir / read_file / grep / write_file / finish。只能写入 plugin-host/ 与 plugins/ 两个构建目录；不要执行命令、不要改其他路径。代码必须是可运行的 CommonJS（.cjs，Electron 45 / Node 24），不引入外部依赖。完成后调用 finish 提交中文总结。`;

const ctx = `现场路径：
- 应用代码：W:/data/ctf-work/runtime/claude/resources/app/
- 主进程宿主：resources/app/plugin-host/main.cjs（现有版本请先 read_file）
- 渲染层 preload：resources/app/plugin-host/runtime-preload.cjs
- 插件目录：W:/data/ctf-work/runtime/claude/plugins/（现有 demo-plugin）
- 实测日志：W:/data/ctf-work/runtime/claude/plugins/plugin-host.log
- 入口：resources/app/plugin-loader.cjs 调用 require('./plugin-host/main.cjs').init({pluginHome}) 后 require 原 launcher。`;

export const jobs = [
  {
    id: 'H4-log-hygiene',
    system: sys,
    max_rounds: 20,
    max_tokens: 12288,
    prompt: `${ctx}

你的模块：H4 日志卫生与协议边界收紧（修改 plugin-host/main.cjs 与 plugin-host/runtime-preload.cjs）。
实测发现的问题：宿主对每个 iframe 都记录 preload ready，hCaptcha 等第三方 iframe 带几 KB 的 URL 查询串，把 plugin-host.log 刷得极长。
请做以下改动（保持现有对外 API、通道名、行为兼容）：
1) main.cjs 的 preload-ready 处理：仅当 info.isMainFrame === true 时写详细日志；非主框架不逐条写日志（可完全忽略）。主框架的 href 仍要记录，但最长 200 字符，超出加 '…'。同时 preloadLog 的单条消息截断到 800 字符以内。可以新增内部 helper shortText(value, max)。
2) runtime-preload.cjs：保持现有功能与已验证可用的 eval 方案不变（实测 eval 在隔离世界可执行，不要改成未验证的 API）。仅做协议边界收紧：非主框架尽早 return，不要发送 preload-ready、不暴露 API、不取脚本；主框架发送 preload-ready 后再执行后面的逻辑。异常仍通过 LOG_CHANNEL 上报，绝不能抛给 Electron。注意保持 globalThis.claudePlugins = api 与 contextBridge.exposeInMainWorld('claudePlugins', api)。
3) 回读两个文件确认。
finish 报告：改动点、未改动项、任何风险。`,
  },
  {
    id: 'H5-second-plugin-docs',
    system: sys,
    max_rounds: 24,
    max_tokens: 12288,
    prompt: `${ctx}

你的模块：H5 第二个示例插件 + 插件开发文档。
任务：
1) 新建 W:/data/ctf-work/runtime/claude/plugins/hello-world/ 目录，写：
   - plugin.json：{"id":"hello-world","name":"Hello World","version":"1.0.0","description":"Second sample plugin: main + pure-DOM renderer","main":"main.cjs","renderer":"renderer.js"}
   - main.cjs（CommonJS，module.exports = function(ctx){...}）：ctx.log('hello-world main loaded')；ctx.rpc.handle('greet', (who) => ({ ok:true, greeting:'Hello, '+(who||'world')+'!', plugin:'hello-world', ts:Date.now() }))；ctx.onReady(() => { ctx.log('hello-world ready'); ctx.emit('hello-world:ready', { at: Date.now() }); })。
   - renderer.js（普通浏览器 JS，会被 preload 在隔离世界 eval；用 globalThis.claudePlugins）：api.log('hello-world renderer starting at '+location.href)；api.invoke('hello-world','greet','plugin host').then(r=>api.log('hello-world greet result '+JSON.stringify(r))).catch(e=>api.log('hello-world greet failed '+e.message))；api.getPlugins().then(list=>api.log('hello-world sees plugins: '+list.map(p=>p.id).join(','))).catch(...)；给页面加一个小的左下角徽标 div#claude-plugin-hello-badge，文本 '👋 Hello World 插件已加载' 或纯英文 'Hello World plugin loaded'，固定 position:fixed;left:12px;bottom:12px;z-index:2147483646;padding:4px 8px;border-radius:6px;background:#2563eb;color:#fff;font:11px/1.3 sans-serif; 仅在 document.body 存在时插入，DOMContentLoaded 兜底，全程 try/catch。注意它会在 claude-ui 主窗口和 claude.ai 登录页都运行一次，这属于预期。
2) 写插件作者文档 W:/data/ctf-work/runtime/claude/resources/app/plugin-host/README.md（中文）：目录结构、plugin.json 字段、main 插件 ctx API（id、manifest、dir、log、onReady、on、emit、rpc.handle）、renderer 脚本可用的 window.claudePlugins API（ping、getPlugins、invoke、log）、IPC 通道名、日志位置、调试方法（CLAUDE_PLUGIN_HOME 环境变量）、当前已知限制（仅 defaultSession 与后续新建 session；eval 在隔离世界执行；插件代码与页面共享 DOM 等）。内容以现有代码为准，先 read_file main.cjs 和 runtime-preload.cjs。
完成后 read_file 回读确认。finish 报告：写了哪些文件、预期日志、风险。`,
  },
];
