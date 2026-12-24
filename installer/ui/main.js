"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const badge = $("status-badge");
  const toggle = $("inject-toggle");
  const hint = $("toggle-hint");
  const path = $("info-path");
  const version = $("info-version");
  const log = $("log-panel");
  const clear = $("clear-log");
  const refresh = $("refresh");
  const reveal = $("reveal");
  const tauri = window.__TAURI__;
  let busy = false;
  let current;

  // 与 tauri.conf.json 的最小窗口尺寸一致
  const MIN_WIDTH = 420;
  const MIN_HEIGHT = 308;
  const drawer = $("advanced");
  const drawerToggle = $("advanced-toggle");
  const modeButtons = document.querySelectorAll("[data-claude-mode]");
  const proxyInput = $("proxy-address");
  let savedProxy = "";
  const languageButtons = document.querySelectorAll("[data-language]");
  const homeButtons = [$("home-choose"), $("home-open"), $("home-reset")];

  // message 是简体原文，可带 {0} 占位符；后端发来的整句也会按原文翻译。
  function append(level, message, ...args) {
    const row = document.createElement("div");
    row.className = "log-line log-" + level;
    const time = document.createElement("span");
    time.className = "log-time";
    time.textContent = new Date().toTimeString().slice(0, 8);
    const text = document.createElement("span");
    text.className = "log-message";
    i18n.set(text, message, ...args);
    row.append(time, text);
    log.append(row);
    if (log.childElementCount > 500) log.firstElementChild.remove();
    log.scrollTop = log.scrollHeight;
    clear.disabled = false;
  }

  function show(state, label, description, allowToggle = false) {
    badge.dataset.state = state;
    i18n.set(badge, label);
    i18n.set(hint, description);
    toggle.disabled = !allowToggle;
  }

  function launchText({target, data}) {
    return ["{0} · {1}", target === "copy" ? "独立副本" : "修改原版",
      data === "shared" ? "共用数据" : "独立数据"];
  }

  // macOS：选择启动模式，取消时返回 null。
  function chooseLaunch() {
    const dialog = $("launch");
    dialog.returnValue = "cancel";
    dialog.showModal();
    // 否则首个选项会带着键盘焦点框，与选中框重叠。
    $("launch-title").focus();
    return new Promise(resolve => {
      dialog.addEventListener("close", () => {
        const form = new FormData(dialog.querySelector("form"));
        resolve(dialog.returnValue === "ok" ? Object.fromEntries(form) : null);
      }, {once: true});
    });
  }

  function describeLaunch() {
    const {target, data} = Object.fromEntries(new FormData($("launch").querySelector("form")));
    i18n.set($("launch-note"), target !== "copy"
      ? "请先完全退出 Claude。需要更新时，先关闭开关恢复原版。首次启动时请允许访问钥匙串，否则无法继续加载。"
      : data === "shared"
        ? "不能与原版同时运行。首次启动时请允许访问钥匙串，否则无法继续加载。"
        : "可以与原版同时运行。首次启动时请允许访问钥匙串，否则无法继续加载。");
  }

  const DETECTED = "已检测到 Claude";
  const DAMAGED = "Claude 异常";

  // 开启时要复制或备份原版，所以被改动或损坏的 Claude 不能使用。
  const isDamaged = s => s.mode === "bundle" && !s.signatureValid && s.launch?.target !== "inPlace";

  function renderBundle(s) {
    if (!s.launch) {
      if (isDamaged(s)) show("error", DAMAGED, "Claude 可能已损坏或被修改，请从官网重新安装。");
      else show("ok", DETECTED, "开启时可选择启动方式和数据。", true);
      return;
    }
    const copy = s.launch.target === "copy";
    const description = s.outdated ? "Claude 已更新，请关闭后重新开启。"
      : s.loaderOutdated ? "加载器有新版本，请关闭后重新开启。"
      : copy ? "请打开“Claude LiteLoader”使用插件。"
      : "重启 Claude 后生效，关闭时恢复原版。";
    show(isDamaged(s) ? "error" : "ok", isDamaged(s) ? DAMAGED : DETECTED, description, true);
  }

  function render(s) {
    current = s;
    const launch = $("launch-mode");
    launch.hidden = !s.launch;
    if (s.launch) {
      i18n.set(launch, ...launchText(s.launch));
      i18n.attr(launch, "title", ...launchText(s.launch));
    }
    toggle.checked = Boolean(s.enabled);
    $("inject").classList.toggle("hacked", toggle.checked);
    if (!toggle.checked) $("inject").classList.remove("strike");
    i18n.set(path, s.pluginApp || s.installPath || "未找到安装路径");
    path.title = s.pluginApp || s.installPath || "";
    version.textContent = s.version || "";
    reveal.hidden = s.mode !== "bundle" || !s.installPath;
    badge.title = [s.installedSha256, s.payloadSha256].filter(Boolean).join("\n");
    i18n.set($("proxy-hint"), s.enabled ? "重启 Claude 后生效，留空则不使用。" : "注入后生效，留空则不使用。");
    if (!s.installed) {
      show("error", "未检测到 Claude", "请先安装 Claude Desktop，再重新检查。");
    } else if (s.mode === "bundle") {
      renderBundle(s);
    } else if (s.mode === "inPlace") {
      if (!s.elevated) {
        show("ok", DETECTED, "请以管理员身份运行安装器。");
      } else if (!s.enabled && !s.payloadReady) {
        show("ok", DETECTED, "缺少安装资源 app-patched.asar。");
      } else {
        show("ok", DETECTED, s.enabled
          ? (s.backupReady ? "关闭时将从备份恢复原版。" : "未找到原版备份，恢复可能失败。")
          : "请先退出 Claude，开启时会自动备份原版。", true);
      }
    } else {
      throw new Error("未知安装模式");
    }
  }

  // 确认开启后敲一下，火花裂开；裂开的样子由 render 设置的 hacked 保持。
  function strike() {
    const card = $("inject");
    card.classList.add("strike");
    Promise.allSettled(card.getAnimations({ subtree: true }).map(a => a.finished))
      .then(() => card.classList.remove("strike"));
  }

  function unavailable() {
    current = null;
    version.textContent = "";
    i18n.set(path, "无法读取安装信息");
    path.title = badge.title = "";
    toggle.checked = false;
    $("inject").classList.remove("hacked");
    reveal.hidden = $("launch-mode").hidden = true;
    show("error", "检查失败", "请查看日志后重新检查。");
  }

  async function read() {
    try {
      const s = await tauri.core.invoke("get_status");
      render(s);
      if (!s.installed) return append("warn", "未检测到 Claude Desktop");
      if (isDamaged(s)) append("warn", "Claude Desktop {0} 可能已损坏或被修改", s.version);
      else append("ok", "已检测到 Claude Desktop {0}", s.version);
      if (s.launch) append("info", "Claude 注入已开启，{0}", launchText(s.launch));
      else if (s.enabled) append("info", "Claude 注入已开启");
    } catch (e) {
      unavailable();
      append("error", "检查失败，{0}", e?.message || String(e));
    }
  }

  async function update(enabled, launch) {
    if (busy) return;
    const changing = typeof enabled === "boolean";
    if (changing && (toggle.disabled || !current)) return;
    busy = true;
    refresh.disabled = reveal.disabled = true;
    show("checking", changing ? "处理中" : "检查中", changing ? "请勿关闭窗口。" : "正在读取安装信息…");
    try {
      if (!changing) return await read();
      const before = current.launch;
      const copied = before?.target === "copy";
      append("info", enabled ? "开始开启 Claude 注入" : copied ? "开始关闭 Claude 注入" : "开始恢复原版");
      const s = await tauri.core.invoke("set_enabled", { enabled, launch });
      render(s);
      if (enabled && s.enabled) strike();
      if (s.enabled !== enabled) append("warn", "实际状态与预期不符，请检查日志。");
      else if (s.launch?.target === "copy") append("ok", "开启 Claude 注入完成，请打开 {0}", s.pluginApp);
      else if (enabled) append("ok", "开启 Claude 注入完成，请重启 Claude。");
      else append("ok", copied ? "关闭 Claude 注入完成，副本已删除。" : "恢复原版完成，请重启 Claude。");
    } catch (e) {
      append("error", "操作失败，{0}", e?.message || String(e));
      await read();
    } finally {
      busy = false;
      refresh.disabled = reveal.disabled = false;
      // 独立数据有自己的模式设置
      await claudeMode();
    }
  }

  // macOS：网页始终包含抽屉，收起时抽屉位于窗口底边之外，展开只改变窗口高度。
  // 网页尺寸不变就不会重排，也不会出现画面错位，原因见 drawer.rs。
  const nativeDrawer = document.documentElement.dataset.platform === "macos";
  let opened = false;
  let placed = { height: 0, visible: 0 };
  let placing = Promise.resolve();

  function placeDrawer(animate) {
    placing = placing.then(async () => {
      const main = document.querySelector("main");
      // 网页变高前先固定主界面，避免首次加入抽屉时被挤压。
      main.style.flex = `0 0 ${main.offsetHeight}px`;
      drawer.hidden = false;
      const height = drawer.offsetHeight;
      const visible = opened ? height : 0;
      const below = height - visible;
      try {
        const page = await tauri.core.invoke("set_drawer", { layout: {
          grow: visible - placed.visible,
          below,
          minWidth: MIN_WIDTH,
          minHeight: MIN_HEIGHT + visible,
          animate,
        } });
        placed = { height, visible };
        document.documentElement.style.setProperty("--below", below + "px");
        const deadline = performance.now() + 300;
        while (innerHeight !== page && performance.now() < deadline) await new Promise(requestAnimationFrame);
      } finally {
        main.style.flex = "";
        drawer.inert = !opened;
      }
    }).catch(e => append("warn", "窗口尺寸调整失败，{0}", e?.message || String(e)));
    return placing;
  }

  // Windows：窗口逐帧长高，主界面保持原尺寸；最大化时改为压缩日志区。
  async function resizeWindow(animate) {
    const main = document.querySelector("main");
    const win = tauri.window.getCurrentWindow();
    try {
      const fixed = await win.isMaximized() || await win.isFullscreen();
      const {width, height: from} = (await win.innerSize()).toLogical(await win.scaleFactor());
      main.style.flex = fixed ? "" : `0 0 ${main.offsetHeight}px`;
      drawer.hidden = false;
      const delta = drawer.offsetHeight;
      const resize = height => win.setSize(new tauri.window.LogicalSize(width, height));
      if (!opened) await win.setMinSize(new tauri.window.LogicalSize(MIN_WIDTH, MIN_HEIGHT));
      if (!fixed) {
        const to = opened ? from + delta : Math.max(MIN_HEIGHT, from - delta);
        const start = performance.now();
        for (let t = 0; t < 1;) {
          const now = await new Promise(requestAnimationFrame);
          t = animate ? Math.min(1, Math.max(0, now - start) / 180) : 1;
          await resize(Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
        }
      }
      if (opened) await win.setMinSize(new tauri.window.LogicalSize(MIN_WIDTH, MIN_HEIGHT + delta));
    } catch (e) {
      append("warn", "窗口尺寸调整失败，{0}", String(e));
    } finally {
      drawer.hidden = !opened;
      main.style.flex = "";
    }
  }

  async function toggleDrawer() {
    drawerToggle.disabled = true;
    if (!opened) await claudeMode();
    opened = !opened;
    drawerToggle.setAttribute("aria-expanded", String(opened));
    const animate = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    await (nativeDrawer ? placeDrawer(animate) : resizeWindow(animate));
    drawerToggle.disabled = false;
  }

  function renderLanguage() {
    for (const button of languageButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.language === i18n.choice));
    }
  }

  function renderHome(home) {
    const fromEnv = home.source === "env";
    i18n.set($("home-source"), {env: "环境变量", custom: "自定义"}[home.source] || "默认");
    $("home-path").textContent = $("home-path").title = home.path;
    i18n.set($("home-hint"), fromEnv
      ? "由 CLAUDE_PLUGIN_HOME 指定，需在系统中修改。"
      : "重启 Claude 后生效，已有插件不会自动移动。");
    $("home-choose").disabled = fromEnv;
    $("home-reset").hidden = home.source !== "custom";
    if (home.warning) append("warn", home.warning);
  }

  function renderMode({mode, configured, managed}) {
    $("mode-option").hidden = false;
    i18n.set($("mode-hint"), managed ? "由管理员统一配置，无法在这里切换。"
      : configured ? "请先退出 Claude 再切换，两边的会话分开保存。"
      : "使用三方前，请先在 Claude 中配置第三方推理。");
    for (const button of modeButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.claudeMode === mode));
      button.disabled = managed || !configured;
    }
  }

  // 仅 macOS 后端提供；mode 为空时只读取当前模式。
  async function claudeMode(mode) {
    if (current?.mode !== "bundle") return;
    for (const button of modeButtons) button.disabled = true;
    try {
      if (mode) {
        await tauri.core.invoke("set_claude_mode", { mode });
        append("ok", mode === "1p" ? "Claude 已切换为订阅模式，打开后生效。" : "Claude 已切换为三方模式，打开后生效。");
      }
    } catch (e) {
      append("error", e?.message || String(e));
    }
    try {
      renderMode(await tauri.core.invoke("get_claude_mode"));
    } catch (e) {
      append("warn", e?.message || String(e));
    }
  }

  // address 省略时只读取当前设置；空字符串表示关闭代理。
  async function proxy(address) {
    const saving = address !== undefined;
    try {
      const saved = await tauri.core.invoke(saving ? "set_proxy" : "get_proxy", saving ? { address } : {});
      proxyInput.value = savedProxy = (saved.address || "").replace("http://", "");
      if (!saving) return;
      if (savedProxy) append("ok", "Claude 的代理已设为 {0}，重启后生效。", savedProxy);
      else append("ok", "已关闭 Claude 的代理，重启后生效。");
      if (savedProxy && !saved.reachable) append("warn", "代理没有响应，请先启动代理软件，否则 Claude 无法联网。");
      if (current?.loaderOutdated) append("warn", "加载器有新版本，请关闭 Claude 注入后重新开启，代理才会生效。");
    } catch (e) {
      append("error", e?.message || String(e));
    } finally {
      $("proxy-save").disabled = proxyInput.value.trim() === savedProxy;
    }
  }

  async function homeAction(command, done, args) {
    const disabled = homeButtons.map(button => button.disabled);
    for (const button of homeButtons) button.disabled = true;
    let home;
    try {
      home = await tauri.core.invoke(command, args);
      if (home && done) append("ok", done, home.path);
    } catch (e) {
      append("error", e?.message || String(e));
    } finally {
      homeButtons.forEach((button, i) => { button.disabled = disabled[i]; });
      if (home) renderHome(home);
    }
  }

  async function init() {
    clear.disabled = true;
    clear.addEventListener("click", () => {
      log.replaceChildren();
      clear.disabled = true;
    });
    if (!tauri?.core || !tauri?.event) {
      unavailable();
      append("error", "请从 LiteLoaderCC 安装器打开此页面。");
      return;
    }
    for (const button of document.querySelectorAll("[data-window]")) {
      button.addEventListener("click", () => {
        tauri.window.getCurrentWindow()[button.dataset.window]()
          .catch(e => append("error", "窗口操作失败，{0}", String(e)));
      });
    }
    drawerToggle.addEventListener("click", toggleDrawer);
    for (const button of modeButtons) {
      button.addEventListener("click", () => {
        if (button.getAttribute("aria-pressed") !== "true") claudeMode(button.dataset.claudeMode);
      });
    }
    proxyInput.addEventListener("input", () => {
      $("proxy-save").disabled = proxyInput.value.trim() === savedProxy;
    });
    $("proxy-form").addEventListener("submit", event => {
      event.preventDefault();
      proxy(proxyInput.value);
    });
    for (const button of languageButtons) {
      button.addEventListener("click", () => {
        i18n.choose(button.dataset.language);
        renderLanguage();
      });
    }
    renderLanguage();
    $("home-choose").addEventListener("click", () => homeAction(
      "choose_plugin_home", "插件目录已改为 {0}", { title: i18n.t("选择插件目录") }));
    $("home-reset").addEventListener("click", () => homeAction("reset_plugin_home", "插件目录已恢复默认 {0}"));
    $("home-open").addEventListener("click", () => homeAction("open_plugin_home"));
    $("launch").addEventListener("change", describeLaunch);
    describeLaunch();
    toggle.addEventListener("change", async () => {
      const enabled = toggle.checked;
      if (!enabled || current?.mode !== "bundle") return update(enabled);
      toggle.checked = false;
      const launch = await chooseLaunch();
      if (!launch) return;
      toggle.checked = true;
      update(true, launch);
    });
    refresh.addEventListener("click", () => update());
    reveal.addEventListener("click", async () => {
      try {
        await tauri.core.invoke("reveal_installation");
      } catch (e) {
        append("error", String(e));
      }
    });
    try {
      await tauri.event.listen("log", ({payload}) => append(payload.level, payload.message));
    } catch (e) {
      append("warn", "无法订阅日志，{0}", String(e));
    }
    await homeAction("get_plugin_home");
    await proxy();
    await update();
    if (nativeDrawer) new ResizeObserver(() => placeDrawer(false)).observe(drawer);
  }

  init();
})();
