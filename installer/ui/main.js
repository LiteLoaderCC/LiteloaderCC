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

  function render(s) {
    current = s;
    toggle.checked = Boolean(s.enabled);
    path.textContent = s.installPath || "未找到安装路径";
    path.title = s.installPath || "";
    version.textContent = s.version || "";
    reveal.hidden = s.mode !== "installed" || !s.installPath;
    badge.title = [s.installedSha256, s.payloadSha256].filter(Boolean).join("\n");
    if (!s.installed) {
      show("error", "未安装", "请先安装 Claude Desktop，再重新检查。");
    } else if (s.mode === "installed") {
      if (s.signatureValid === true) {
        show("ok", "签名有效", "macOS 版暂不支持加载插件。");
      } else {
        show("error", "未通过验证", "无法确认应用签名，请检查安装来源。");
      }
    } else if (s.mode === "inPlace") {
      const state = s.enabled ? "ok" : "idle";
      const label = s.enabled ? "已启用" : "未启用";
      if (!s.elevated) {
        show(state, label, "请以管理员身份运行安装器。");
      } else if (!s.enabled && !s.payloadReady) {
        show(state, label, "缺少安装资源 app-patched.asar。");
      } else {
        show(state, label, s.enabled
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
    reveal.hidden = true;
    show("error", "检查失败", "请查看日志后重新检查。");
  }

  async function read() {
    try {
      const s = await tauri.core.invoke("get_status");
      render(s);
      if (!s.installed) append("warn", "未找到 Claude Desktop");
      else if (s.mode === "installed") {
        append(s.signatureValid ? "ok" : "warn", "Claude Desktop " + s.version +
          (s.signatureValid ? " 签名验证通过" : " 签名未通过验证"));
      } else append("info", "Claude Desktop " + s.version + " · " + badge.textContent);
    } catch (e) {
      unavailable();
      append("error", "检查失败，" + (e?.message || String(e)));
    }
  }

  async function update(enabled) {
    if (busy) return;
    const changing = typeof enabled === "boolean";
    if (changing && (toggle.disabled || current?.mode !== "inPlace")) return;
    busy = true;
    refresh.disabled = reveal.disabled = true;
    show("checking", changing ? "处理中" : "检查中", changing ? "请勿关闭窗口。" : "正在读取安装信息…");
    try {
      if (!changing) return await read();
      const action = enabled ? "启用插件加载" : "恢复原版";
      append("info", "开始" + action);
      const s = await tauri.core.invoke("set_enabled", { enabled });
      render(s);
      if (s.enabled === enabled) append("ok", action + "完成，请重启 Claude。");
      else append("warn", "实际状态与预期不符，请检查日志。");
    } catch (e) {
      append("error", "操作失败，" + (e?.message || String(e)));
      await read();
    } finally {
      busy = false;
      refresh.disabled = reveal.disabled = false;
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
    toggle.addEventListener("change", () => update(toggle.checked));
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
    await update();
  }

  init();
})();
