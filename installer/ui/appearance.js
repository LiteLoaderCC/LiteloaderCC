"use strict";

(() => {
  const root = document.documentElement;
  root.dataset.platform = ["Windows", "Linux"].find(name => navigator.userAgent.includes(name))?.toLowerCase() ?? "macos";
  const key = "liteloadercc.appearance";
  const LABELS = { system: "跟随系统", light: "浅色", dark: "深色" };
  const dark = matchMedia("(prefers-color-scheme: dark)");
  let mode = "system";
  try {
    const saved = localStorage.getItem(key);
    if (saved === "light" || saved === "dark") mode = saved;
  } catch {}

  function paint() {
    root.dataset.mode = mode;
    root.dataset.theme = mode === "system" ? (dark.matches ? "dark" : "light") : mode;
  }
  paint();
  dark.addEventListener("change", paint);

  function setupTheme() {
    const picker = document.getElementById("appearance");
    const menu = document.getElementById("themes");
    const options = menu.querySelectorAll("button");
    function apply() {
      paint();
      for (const option of options) {
        option.setAttribute("aria-pressed", String(option.value === mode));
        if (option.value === mode) i18n.attr(picker, "title", "外观 · {0}", LABELS[mode]);
      }
      window.__TAURI__?.app?.setTheme(mode === "system" ? null : mode)
        .catch(error => console.warn("窗口外观同步失败", error));
    }
    menu.addEventListener("click", event => {
      const option = event.target.closest("button");
      if (!option) return;
      mode = option.value;
      menu.hidePopover();
      apply();
      try {
        if (mode === "system") localStorage.removeItem(key);
        else localStorage.setItem(key, mode);
      } catch {}
    });
    apply();
  }

  document.addEventListener("DOMContentLoaded", setupTheme, { once: true });
})();
