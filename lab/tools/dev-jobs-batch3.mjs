// Batch 3: built-in plugin folder system + F12 detached DevTools pilot plugin.
const sys = `你是一名资深 Electron / Node.js 插件系统工程师，正在完善本机 Claude Desktop 测试副本上的 LiteLoader 风格插件加载器。现有宿主已实测可用：plugin-host/main.cjs 负责发现并加载插件、注册 IPC、通过 session.registerPreloadScript 注入 runtime-preload.cjs；plugins/demo-plugin 与 plugins/hello-world 均正常。你可以使用 list_dir / read_file / grep / write_file / finish，只能写 plugin-host/ 下的文件（含 builtin-plugins/ 子目录）。不要执行命令。代码必须是可运行的 CommonJS（.cjs，Electron 45 / Node 24），不引入外部依赖。完成后调用 finish 提交中文总结。`;
const ctx = `现场路径：
- 应用代码：W:/data/ctf-work/runtime/claude/resources/app/
- 宿主源码：resources/app/plugin-host/main.cjs、runtime-preload.cjs、README.md
- 用户插件目录：W:/data/ctf-work/runtime/claude/plugins/（已含 demo-plugin、hello-world）
- 主入口：resources/app/plugin-loader.cjs 调用 require('./plugin-host/main.cjs').init({ pluginHome }) 后 require 原 launcher。`;

export const jobs = [
  {
    id: 'H6-plugin-folders',
    system: sys,
    max_rounds: 24,
    max_tokens: 12288,
    prompt: `${ctx}

你的模块：H6 建立插件文件夹体系（内置插件 + 用户插件双根目录），修改 plugin-host/main.cjs 和 plugin-host/README.md。
需求：
1) 在 PluginHost 构造函数新增 this.builtinHome = path.resolve(options.builtinHome || path.join(__dirname, 'builtin-plugins'))；this.pluginHome 保持原样（用户插件目录）。boot 日志同时打印 pluginHome 与 builtinHome。
2) 改造 discover()：按顺序扫描两个根目录 [{root:this.builtinHome, source:'builtin'}, {root:this.pluginHome, source:'user'}]。每个根只扫直接子目录；内置根不存在时静默跳过（不 mkdir 也可），用户根保持 mkdirSync recursive。每个合法 plugin.json 记录 {id, manifest, dir, source}。id 重复时先到先得：内置优先，用户目录里的同名插件跳过并写日志说明 duplicate id 已被 builtin 占用。排序仍按 id。原有“skip ... no plugin.json / invalid id / parse error”日志可保留但不要对 builtin 根不存在报错。
3) loadPlugins()：日志输出 discovered N plugin(s) (builtin=X, user=Y)；每个插件摘要日志加入 source=\${record.source}；getPlugins() 返回的每个对象增加 source 和 builtin（布尔）字段。其他现有行为、API、通道名全部保持兼容。
4) 同步更新 plugin-host/README.md：说明两级目录结构（resources/app/plugin-host/builtin-plugins/ 为内置插件，随宿主分发；<exe目录>/plugins/ 为用户插件；同名 id 内置优先）、单插件目录约定（plugin.json、main.cjs、renderer.js 以及可选的 README.md/assets 等）、getPlugins 返回的 source/builtin 字段。
5) read_file 回读确认。

finish 报告：改动摘要、目录体系说明、风险与未知。`,
  },
  {
    id: 'H7-f12-devtools-plugin',
    system: sys,
    max_rounds: 24,
    max_tokens: 12288,
    prompt: `${ctx}

你的模块：H7 编写内置插件 devtools-plugin，实现按 F12 打开独立（detached）DevTools 控制台。
请创建目录 W:/data/ctf-work/runtime/claude/resources/app/plugin-host/builtin-plugins/devtools-plugin/，写入：
1) plugin.json：{"id":"devtools-plugin","name":"DevTools on F12","version":"1.0.0","description":"Toggle a detached DevTools console for the focused Claude window with F12 (or Ctrl/Cmd+Shift+I)","main":"main.cjs"}。不要 renderer 字段。
2) main.cjs（CommonJS，module.exports = function(ctx){...}）：
   - 从 require('electron') 取 app、webContents。
   - 维护 attached = new WeakSet()；attach(wc) 对每个 webContents 只绑定一次：
       * 跳过不可用/已销毁对象；跳过 contents.getType() === 'remote' 或 getURL() 以 'devtools://' 开头（避免给 DevTools 自身再挂监听）。
       * wc.on('before-input-event', (event, input) => { ... })：仅处理 input.type === 'keyDown'，忽略 input.isAutoRepeat。命中条件：(a) input.key === 'F12' 或 input.code === 'F12'；(b) (input.control || input.meta) && input.shift && String(input.key).toLowerCase() === 'i'。命中后先 event.preventDefault()，再调用 toggle(wc, reason)。
       * 日志用 ctx.log('watching wc=' + wc.id + ' type=' + wc.getType() + ' url=' + shortUrl(wc.getURL()))。
   - toggle(wc, reason)：try/catch 包裹；wc 不存在或 isDestroyed() 时记日志返回。若 wc.isDevToolsOpened() 则 wc.closeDevTools() 并日志 'closed devtools for wc='+wc.id+' via '+reason；否则 wc.openDevTools({ mode:'detach', activate:true })，等待约 300ms 后用 setTimeout 日志 'opened detached devtools for wc='+wc.id+' via '+reason+' isOpened='+wc.isDevToolsOpened()+' url='+shortUrl(wc.getURL())（注意 setTimeout 回调里再次 try/catch，防止窗口已销毁）。如果 openDevTools 同步抛错，日志 'openDevTools failed: '+e.message。
   - 立即 app.on('web-contents-created', (_event, contents) => attach(contents))，并用 ctx.onReady(() => { try { webContents.getAllWebContents().forEach(attach); } catch(e){ ctx.log('enumerate existing webContents failed: '+e.message); } ctx.log('devtools-plugin ready: press F12 for a detached console'); }) 兜底已存在的 webContents。
   - 额外注册一个 RPC 便于脚本化/排障：ctx.rpc.handle('toggle-focused', () => { const wc = webContents.getFocusedWebContents() || webContents.getAllWebContents().find(w => !w.isDestroyed() && w.getType() !== 'remote'); if (!wc) return { ok:false, reason:'no focused webContents' }; toggle(wc, 'rpc'); return { ok:true, id:wc.id, opened:wc.isDevToolsOpened() }; })。这不会影响 F12。
   - shortUrl(u)：字符串截到 120 字符，空值返回 '(empty)'。
3) 可再写一个 README.md 简述插件用法。
注意：contextIsolation/sandbox 下网页本身收不到 F12 也不影响，因为我们在主进程用 webContents 的 before-input-event 捕获。完成后调用 finish 报告设计、预期日志、风险（如 devTools:false 的窗口无法打开等）。`,
  },
];
