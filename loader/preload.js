// LiteLoaderCC 迷你加载器（preload，单文件，兼容沙箱）
// 沙箱里只有 ipcRenderer / contextBridge / webFrame 可用，不能 require 任意文件。
const { ipcRenderer, contextBridge, webFrame } = require("electron");

let boot = [];
try {
  boot = ipcRenderer.sendSync("liteloadercc:boot") || [];
} catch (e) {
  // 非注入目标 frame，直接放过
}
try {
  ipcRenderer.send("liteloadercc:log", "[preload] frame 运行, 收到插件数=" + boot.length);
} catch {}

if (boot.length) {
  // 暴露一个日志桥到主世界，插件可据此把诊断回传主进程
  try {
    contextBridge.exposeInMainWorld("__LLCC", {
      log: (m) => {
        try { ipcRenderer.send("liteloadercc:log", "[renderer] " + m); } catch {}
      },
    });
  } catch (e) {}

  try {
    // React 不像 Vue 那样「每个组件 new Proxy」，改用 React DevTools 全局钩子感知提交。
    // 必须抢在页面脚本（React）加载之前把钩子装进主世界。
    contextBridge.executeInMainWorld({
      func: () => {
        const bridge = window.__LLCC;
        const subs = new Set();
        const old = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;
        window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
          renderers: new Map(),
          supportsFiber: true,
          checkDCE() {},
          onCommitFiberUnmount() {},
          ...old,
          inject: (r) => (old && old.inject ? old.inject(r) : 1),
          onCommitFiberRoot: (id, root, ...rest) => {
            if (old && old.onCommitFiberRoot) old.onCommitFiberRoot(id, root, ...rest);
            subs.forEach((f) => {
              try {
                f(root);
              } catch (e) {}
            });
          },
        };
        window.LiteLoader = Object.freeze({
          versions: { loader: "0.1.0" },
          log: (m) => bridge && bridge.log(String(m)),
          onReactCommit: (f) => subs.add(f),
        });
        if (bridge) bridge.log("主世界钩子已安装, window.LiteLoader 就绪");
      },
    });
  } catch (e) {
    try { ipcRenderer.send("liteloadercc:log", "[preload] 注入主世界失败 " + String(e)); } catch {}
  }

  // 插件渲染脚本在主世界执行，能读到上面注入的 window.LiteLoader
  for (const { slug, code } of boot) {
    webFrame
      .executeJavaScript(`(()=>{${code}\n})();\n//# sourceURL=liteloadercc://${slug}/renderer.js`)
      .catch((e) => {
        try { ipcRenderer.send("liteloadercc:log", "[preload] 渲染脚本执行失败 " + slug + " " + String(e)); } catch {}
      });
  }
}
