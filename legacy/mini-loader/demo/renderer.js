// 示例插件：渲染进程侧（在主世界执行）
const L = window.LiteLoader;
if (L && L.log) L.log("[demo] renderer 执行, 类型=" + typeof L);
if (L && L.onReactCommit) {
  let once = false;
  L.onReactCommit((root) => {
    if (once) return;
    once = true;
    const f = root && root.current && root.current.child;
    const name = (f && f.type && (f.type.name || f.type.displayName)) || (f && f.type);
    L.log("[demo] 捕获首个 React 提交, 根组件=" + name);
  });
}
