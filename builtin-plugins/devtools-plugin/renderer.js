// The settings page of this plugin, shown below LiteLoaderCC in Claude's settings.
// main.cjs reads the values on every key press, so changes apply immediately.
(() => {
  'use strict';

  const PLUGIN_ID = 'devtools-plugin';
  const TEXT = {
    en: {
      shortcuts: 'Shortcuts',
      open: 'Open or close DevTools',
      openHint: 'For this window, in a window of its own',
      button: 'Open / close',
    },
    'zh-CN': {
      shortcuts: '快捷键',
      open: '打开或关闭 DevTools',
      openHint: '针对当前窗口，在独立窗口中打开',
      button: '打开 / 关闭',
    },
    'zh-TW': {
      shortcuts: '快速鍵',
      open: '開啟或關閉 DevTools',
      openHint: '針對目前視窗，在獨立視窗中開啟',
      button: '開啟 / 關閉',
    },
  };

  claudePlugins.registerSettingsPage(PLUGIN_ID, {
    async render(container, ui) {
      const t = TEXT[ui.lang];
      const settings = await claudePlugins.getSettings(PLUGIN_ID);
      const shortcut = (key, title) => ui.row({ title }, ui.toggle(settings[key] !== false,
        (on) => claudePlugins.setSettings(PLUGIN_ID, { [key]: on })));
      container.append(
        ui.group(t.shortcuts,
          shortcut('f12', 'F12'),
          shortcut('ctrlShiftI', 'Ctrl / Cmd + Shift + I')),
        ui.group('', ui.row({ title: t.open, description: t.openHint },
          ui.button(t.button, () => claudePlugins.invoke(PLUGIN_ID, 'toggle-focused')))));
    },
  });
})();
