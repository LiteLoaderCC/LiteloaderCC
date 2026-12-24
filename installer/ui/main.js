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
  const homeButtons = [$("home-choose"), $("home-open"), $("home-reset")];

  function append(level, message) {
    const row = document.createElement("div");
    row.className = "log-line log-" + level;
    const time = document.createElement("span");
    time.className = "log-time";
    time.textContent = new Date().toTimeString().slice(0, 8);
    const text = document.createElement("span");
    text.className = "log-message";
    text.textContent = String(message ?? "");
    row.append(time, text);
    log.append(row);
    if (log.childElementCount > 500) log.firstElementChild.remove();
    log.scrollTop = log.scrollHeight;
    clear.disabled = false;
  }

  function show(state, label, description, allowToggle = false) {
    badge.dataset.state = state;
    badge.textContent = label;
    hint.textContent = description;
    toggle.disabled = !allowToggle;
  }

  function launchText({target, data}) {
    return (target === "copy" ? "独立副本" : "修改原版") + " · " +
      (data === "shared" ? "共用数据" : "独立数据");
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
    $("launch-note").textContent = (target === "copy"
      ? (data === "shared" ? "不能与原版同时运行。" : "可以与原版同时运行。")
      : "请先完全退出 Claude。需要更新时，先关闭开关恢复原版。") +
      "首次启动时请允许访问钥匙串，否则无法继续加载。";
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
      : copy ? "请打开“Claude LiteLoader”使用插件。"
      : "重启 Claude 后生效，关闭时恢复原版。";
    show(isDamaged(s) ? "error" : "ok", isDamaged(s) ? DAMAGED : DETECTED, description, true);
  }

  function render(s) {
    current = s;
    const launch = $("launch-mode");
    launch.hidden = !s.launch;
    launch.textContent = launch.title = s.launch ? launchText(s.launch) : "";
    toggle.checked = Boolean(s.enabled);
    path.textContent = s.pluginApp || s.installPath || "未找到安装路径";
    path.title = s.pluginApp || s.installPath || "";
    version.textContent = s.version || "";
    reveal.hidden = s.mode !== "bundle" || !s.installPath;
    badge.title = [s.installedSha256, s.payloadSha256].filter(Boolean).join("\n");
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

  function unavailable() {
    current = null;
    version.textContent = "";
    path.textContent = "无法读取安装信息";
    path.title = badge.title = "";
    toggle.checked = false;
    reveal.hidden = $("launch-mode").hidden = true;
    show("error", "检查失败", "请查看日志后重新检查。");
  }

  async function read() {
    try {
      const s = await tauri.core.invoke("get_status");
      render(s);
      if (!s.installed) return append("warn", "未检测到 Claude Desktop");
      if (isDamaged(s)) append("warn", "Claude Desktop " + s.version + " 可能已损坏或被修改");
      else append("ok", "已检测到 Claude Desktop " + s.version);
      if (s.enabled) append("info", "插件加载已开启" + (s.launch ? "，" + launchText(s.launch) : ""));
    } catch (e) {
      unavailable();
      append("error", "检查失败，" + (e?.message || String(e)));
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
      const action = enabled ? "开启插件加载"
        : before?.target === "copy" ? "关闭插件加载" : "恢复原版";
      append("info", "开始" + action);
      const s = await tauri.core.invoke("set_enabled", { enabled, launch });
      render(s);
      if (s.enabled === enabled) append("ok", action + (
        s.launch?.target === "copy" ? "完成，请打开 " + s.pluginApp
        : before?.target === "copy" ? "完成，副本已删除。"
        : "完成，请重启 Claude。"));
      else append("warn", "实际状态与预期不符，请检查日志。");
    } catch (e) {
      append("error", "操作失败，" + (e?.message || String(e)));
      await read();
    } finally {
      busy = false;
      refresh.disabled = reveal.disabled = false;
      // 独立数据有自己的模式设置
      if (!drawer.hidden) await claudeMode();
    }
  }

  // 展开时窗口向下长高，主界面保持原尺寸；最大化或全屏时改为压缩日志区。
  async function toggleDrawer() {
    const open = drawer.hidden;
    const main = document.querySelector("main");
    const win = tauri.window.getCurrentWindow();
    drawerToggle.disabled = true;
    // 先更新内容，展开高度才准确。
    if (open) await claudeMode();
    drawerToggle.setAttribute("aria-expanded", String(open));
    try {
      const fixed = await win.isMaximized() || await win.isFullscreen();
      const {width, height: from} = (await win.innerSize()).toLogical(await win.scaleFactor());
      main.style.flex = fixed ? "" : `0 0 ${main.offsetHeight}px`;
      drawer.hidden = false;
      const delta = drawer.offsetHeight;
      const resize = height => win.setSize(new tauri.window.LogicalSize(width, height));
      if (!open) await win.setMinSize(new tauri.window.LogicalSize(MIN_WIDTH, MIN_HEIGHT));
      if (!fixed) {
        const to = open ? from + delta : Math.max(MIN_HEIGHT, from - delta);
        const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180;
        const start = performance.now();
        for (let t = 0; t < 1;) {
          const now = await new Promise(requestAnimationFrame);
          t = duration ? Math.min(1, Math.max(0, now - start) / duration) : 1;
          await resize(Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
        }
      }
      if (open) await win.setMinSize(new tauri.window.LogicalSize(MIN_WIDTH, MIN_HEIGHT + delta));
    } catch (e) {
      append("warn", "窗口尺寸调整失败，" + String(e));
    } finally {
      drawer.hidden = !open;
      main.style.flex = "";
      drawerToggle.disabled = false;
    }
  }

  function renderHome(home) {
    const fromEnv = home.source === "env";
    $("home-source").textContent = {env: "环境变量", custom: "自定义"}[home.source] || "默认";
    $("home-path").textContent = $("home-path").title = home.path;
    $("home-hint").textContent = fromEnv
      ? "由 CLAUDE_PLUGIN_HOME 指定，需在系统中修改。"
      : "重启 Claude 后生效，已有插件不会自动移动。";
    $("home-choose").disabled = fromEnv;
    $("home-reset").hidden = home.source !== "custom";
    if (home.warning) append("warn", home.warning);
  }

  function renderMode({mode, configured, managed}) {
    $("mode-option").hidden = false;
    $("mode-hint").textContent = managed ? "由管理员统一配置，无法在这里切换。"
      : configured ? "请先退出 Claude 再切换，两边的会话分开保存。"
      : "使用三方前，请先在 Claude 中配置第三方推理。";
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
        append("ok", "Claude 已切换为" + (mode === "1p" ? "订阅" : "三方") + "模式，打开后生效。");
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

  async function homeAction(command, done) {
    const disabled = homeButtons.map(button => button.disabled);
    for (const button of homeButtons) button.disabled = true;
    let home;
    try {
      home = await tauri.core.invoke(command);
      if (home && done) append("ok", done + home.path);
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
          .catch(e => append("error", "窗口操作失败，" + String(e)));
      });
    }
    drawerToggle.addEventListener("click", toggleDrawer);
    for (const button of modeButtons) {
      button.addEventListener("click", () => {
        if (button.getAttribute("aria-pressed") !== "true") claudeMode(button.dataset.claudeMode);
      });
    }
    $("home-choose").addEventListener("click", () => homeAction("choose_plugin_home", "插件目录已改为 "));
    $("home-reset").addEventListener("click", () => homeAction("reset_plugin_home", "插件目录已恢复默认 "));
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
      append("warn", "无法订阅日志，" + String(e));
    }
    await homeAction("get_plugin_home");
    await update();
  }

  init();
})();
