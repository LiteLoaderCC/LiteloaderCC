"use strict";

(() => {
  const MAX_LOG_LINES = 500;
  const LOG_LEVELS = ["info", "step", "ok", "warn", "error"];

  const badge = document.getElementById("status-badge");
  const versionText = document.getElementById("info-version");
  const pathText = document.getElementById("info-path");
  const toggle = document.getElementById("inject-toggle");
  const toggleLabel = document.getElementById("toggle-label");
  const toggleReason = document.getElementById("toggle-reason");
  const logPanel = document.getElementById("log-panel");
  const clearButton = document.getElementById("clear-log");

  let isBusy = false;
  let currentStatus = null;

  function appendLog(level, message) {
    const safeLevel = LOG_LEVELS.includes(level) ? level : "info";
    const line = document.createElement("div");
    line.className = `log-line log-${safeLevel}`;

    const time = document.createElement("span");
    time.className = "log-time";
    const now = new Date();
    const clock = [now.getHours(), now.getMinutes(), now.getSeconds()]
      .map((part) => String(part).padStart(2, "0"))
      .join(":");
    time.textContent = `[${clock}]`;

    const text = document.createElement("span");
    text.className = "log-message";
    text.textContent = String(message ?? "");

    line.append(time, text);
    logPanel.append(line);
    while (logPanel.childElementCount > MAX_LOG_LINES) {
      logPanel.firstElementChild.remove();
    }
    logPanel.scrollTop = logPanel.scrollHeight;
  }

  // Tauri 命令失败时 reject 的值可能是字符串、Error 或序列化对象。
  function errorText(error) {
    if (typeof error === "string") return error;
    if (error && typeof error.message === "string") return error.message;
    try {
      return JSON.stringify(error) ?? String(error);
    } catch {
      return String(error);
    }
  }

  function setBadge(state, text) {
    badge.dataset.state = state;
    badge.textContent = text;
  }

  function setReason(text) {
    toggleReason.textContent = text;
    toggleReason.hidden = !text;
  }

  // 返回禁用开关的原因；空字符串表示可以操作。
  function blockedReason(status) {
    if (!status.installed) return "未检测到已安装的 Claude Desktop。";
    if (!status.elevated) return "需要管理员权限，请右键以管理员身份运行本程序。";
    // 恢复原版只依赖备份，因此已注入时缺少 payload 不应阻止关闭。
    if (!status.payloadReady && !status.enabled) {
      return "缺少注入资源 app-patched.asar，无法开启注入。";
    }
    return "";
  }

  function renderStatus(status) {
    currentStatus = status;
    const reason = blockedReason(status);

    if (!status.installed) {
      setBadge("error", "未安装");
    } else if (status.enabled) {
      setBadge("enabled", "已注入");
    } else {
      setBadge("disabled", "未注入");
    }

    badge.title = [
      status.installedSha256 && `当前 app.asar SHA-256: ${status.installedSha256}`,
      status.payloadSha256 && `payload SHA-256: ${status.payloadSha256}`,
    ].filter(Boolean).join("\n");

    versionText.textContent = status.version || "-";
    pathText.textContent = status.installPath || "-";
    pathText.title = status.installPath || "";

    toggle.checked = Boolean(status.enabled);
    toggle.disabled = Boolean(reason);

    if (reason) {
      toggleLabel.textContent = status.enabled ? "已注入（暂不可操作）" : "暂不可用";
      setReason(reason);
    } else {
      toggleLabel.textContent = status.enabled ? "已注入，点按关闭" : "开启注入";
      setReason(status.enabled && !status.backupReady
        ? "未找到当前版本的原版备份，关闭注入可能会失败。"
        : "");
    }
  }

  function renderUnavailable(reason) {
    setBadge("error", "状态未知");
    toggle.checked = Boolean(currentStatus?.enabled);
    toggle.disabled = true;
    toggleLabel.textContent = "暂不可用";
    setReason(reason);
  }

  async function loadStatus() {
    setBadge("checking", "检测中");
    toggle.disabled = true;
    try {
      renderStatus(await window.__TAURI__.core.invoke("get_status"));
      return true;
    } catch (error) {
      appendLog("error", `读取状态失败：${errorText(error)}`);
      renderUnavailable("无法读取当前状态，请查看日志后重新打开本程序。");
      return false;
    }
  }

  async function handleToggle() {
    if (isBusy) return;
    isBusy = true;

    const enabled = toggle.checked;
    const action = enabled ? "注入" : "恢复原版";
    toggle.disabled = true;
    setBadge("busy", "处理中");
    toggleLabel.textContent = "正在处理...";
    setReason("");
    appendLog("info", `开始${action}，请勿关闭窗口...`);

    try {
      const status = await window.__TAURI__.core.invoke("set_enabled", { enabled });
      renderStatus(status);
      if (Boolean(status.enabled) === enabled) {
        appendLog("ok", `${action}完成，请从开始菜单或快捷方式重启 Claude。`);
      } else {
        appendLog("warn", `${action}已执行，但检测到的状态与预期不符，请查看日志。`);
      }
    } catch (error) {
      appendLog("error", `${action}失败：${errorText(error)}`);
      // 失败可能发生在中途，以后端重新检测的结果为准。
      await loadStatus();
    } finally {
      isBusy = false;
    }
  }

  async function init() {
    clearButton.addEventListener("click", () => logPanel.replaceChildren());
    toggle.addEventListener("change", handleToggle);

    if (!window.__TAURI__?.core || !window.__TAURI__?.event) {
      appendLog("error", "未检测到 Tauri 运行环境，请通过安装器程序打开本页面。");
      renderUnavailable("Tauri 接口不可用。");
      return;
    }

    try {
      await window.__TAURI__.event.listen("log", (event) => {
        appendLog(event.payload.level, event.payload.message);
      });
    } catch (error) {
      appendLog("error", `订阅后端日志失败：${errorText(error)}`);
    }

    appendLog("info", "安装器就绪，正在读取状态...");
    await loadStatus();
  }

  init();
})();
