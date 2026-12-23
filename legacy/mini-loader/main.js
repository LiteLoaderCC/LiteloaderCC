// LiteLoaderCC 迷你加载器（主进程）
// 从 Resources/app/ 被加载：先装 Hook、加载插件，再把原封不动的 asar 入口当主模块启动。
const { app, ipcMain } = require("electron");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");

// 诊断日志写固定文件（无缓冲，不怕被信号中断丢日志），同时尽力写 stderr
const LOGFILE = process.env.LITELOADERCC_LOG || path.join(os.tmpdir(), "liteloadercc.log");
function llog(...a) {
  const line = a.map(String).join(" ");
  try { fs.appendFileSync(LOGFILE, line + "\n"); } catch {}
  try { process.stderr.write(line + "\n"); } catch {}
}

// app/ 目录被加载后，Electron 会把 app 路径指向 app/，这里纠正回 asar，
// 以免宿主按 app 路径解析资源时出错。
const ASAR = path.join(process.resourcesPath, "app.asar");
app.getAppPath = () => ASAR;

const PROFILE =
  process.env.LITELOADERCC_PROFILE ||
  path.join(app.getPath("userData"), "LiteLoaderCC");
const PLUGIN_DIR = path.join(PROFILE, "plugins");
llog("[LiteLoaderCC] 加载器启动, 插件目录:", PLUGIN_DIR);

// 渲染端通过 IPC 回传日志，统一写入同一文件
ipcMain.on("liteloadercc:log", (_e, msg) => llog(String(msg)));

// 1. 扫描插件（读清单失败只跳过单个插件，绝不抛出拖垮宿主）
function loadPlugins() {
  let entries = [];
  try {
    entries = fs.readdirSync(PLUGIN_DIR, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((d) => d.isDirectory())
    .map((d) => {
      const dir = path.join(PLUGIN_DIR, d.name);
      try {
        const manifest = JSON.parse(
          fs.readFileSync(path.join(dir, "manifest.json"), "utf8")
        );
        return { dir, manifest };
      } catch (e) {
        llog("[LiteLoaderCC] 插件清单无效, 跳过:", d.name, String(e));
        return null;
      }
    })
    .filter(Boolean);
}
const plugins = loadPlugins();
llog(
  "[LiteLoaderCC] 发现插件:",
  plugins.map((p) => p.manifest.slug).join(", ") || "(无)"
);

// 2. 给每个 session 注册一次 preload：天然覆盖 BrowserWindow 与 WebContentsView，
//    且不会像劫持 getPreloadScripts 那样每开一个窗口就多包一层。
//    既监听新建 session，也在 whenReady 时补注册 defaultSession（主窗口常用它）。
const PRELOAD = path.join(__dirname, "preload.js");
const registered = new WeakSet();
function registerPreload(ses) {
  if (!ses || registered.has(ses)) return;
  registered.add(ses);
  try {
    ses.registerPreloadScript({ type: "frame", id: "liteloadercc", filePath: PRELOAD });
    llog("[LiteLoaderCC] 已注册 preload 到 session");
  } catch (e) {
    llog("[LiteLoaderCC] 注册 preload 失败:", String(e));
  }
}
app.on("session-created", registerPreload);
app.whenReady().then(() => {
  try {
    const { session } = require("electron");
    registerPreload(session.defaultSession);
  } catch (e) {
    llog("[LiteLoaderCC] whenReady 注册 defaultSession 异常:", String(e));
  }
});

// 2b. 诊断：每个 webContents 创建时给其 session 补注册 preload，并打印 session 现有 preload 列表，
//     以确认我们的脚本是否被宿主的 setPreloads 清掉，以及窗口到底加载了什么 URL。
app.on("web-contents-created", (_e, wc) => {
  try {
    registerPreload(wc.session);
    const list = typeof wc.session.getPreloadScripts === "function" ? wc.session.getPreloadScripts() : [];
    llog("[wc] 创建 type=" + wc.getType() + " session-preloads=[" + list.map((s) => s.id).join(",") + "]");
  } catch (err) {
    llog("[wc] 处理异常:", String(err));
  }
  wc.on("dom-ready", () => llog("[wc] dom-ready url=" + String(wc.getURL()).slice(0, 120)));
});

// 3. 加载插件的主进程脚本，单个出错只隔离该插件
for (const p of plugins) {
  const entry = p.manifest.injects && p.manifest.injects.main;
  if (!entry) continue;
  try {
    p.main = require(path.join(p.dir, entry));
    if (typeof p.main.onLoad === "function") p.main.onLoad();
    llog("[LiteLoaderCC] 插件主进程已加载:", p.manifest.slug);
  } catch (e) {
    llog("[LiteLoaderCC] 插件主进程加载失败:", p.manifest.slug, String(e));
  }
}

// 4. 渲染进程注入请求：只给顶层主 frame 下发插件代码
ipcMain.on("liteloadercc:boot", (e) => {
  const fr = e.senderFrame;
  if (!fr || fr.parent !== null) {
    e.returnValue = [];
    return;
  }
  llog("[LiteLoaderCC] 收到 boot 请求, frame:", String(fr.url).slice(0, 100));
  e.returnValue = plugins
    .filter((p) => p.manifest.injects && p.manifest.injects.renderer)
    .map((p) => {
      try {
        return {
          slug: p.manifest.slug,
          code: fs.readFileSync(
            path.join(p.dir, p.manifest.injects.renderer),
            "utf8"
          ),
        };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
});

// 5. 最后把宿主真正的入口当作「主模块」加载（asar 原封不动，兼容 require.main 判断）
const ENTRY = path.join(ASAR, ".vite", "build", "launcher.js");
process.argv[1] = ENTRY;
llog("[LiteLoaderCC] 移交控制权给宿主入口:", ENTRY);
Module._load(ENTRY, module, true);
