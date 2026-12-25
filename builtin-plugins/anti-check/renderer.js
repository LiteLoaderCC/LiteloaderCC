// anti-check settings page. Runs in LiteLoaderCC's isolated world on Claude pages.
(() => {
  'use strict';

  const PLUGIN_ID = 'anti-check';
  const TEXT = {
    en: {
      enable: 'Enable mocking',
      enableHint: 'All rules are passed through when off; changes apply immediately',
      hideContext: 'Filter extra context items from the first response',
      hideContextHint: 'Removes d10, d25, d28, d31, d129, d130, d176 and d177 from the first response list (v)',
      hideAttestation: 'Filter the hardware attestation request',
      hideAttestationHint: 'Removes d39 from the first response list (v)',
      randomAll: 'Randomize all',
      resetAll: 'Reset to passthrough',
      status: 'Status',
      statusHint: 'Hooks are installed when the plugin loads; restart Claude after installing the plugin',
      statusLine: 'net.fetch hook: {net}; worker redirect: {fork}; worker native patch: {native}; patched outer requests: {facts}; filtered responses: {filtered}',
      installed: 'installed',
      missing: 'not installed',
      patched: 'patched',
      failed: 'failed',
      unconfirmed: 'not seen yet',
      refresh: 'Refresh status',
      pass: 'Passthrough',
      random: 'Random',
      fixed: 'Manual',
      randomPlaceholder: 'New random value each time',
      advanced: 'Advanced',
      rawTitle: 'Raw query overrides (JSON)',
      rawHint: 'Array of {match, encoding, value}. match is exact or a prefix ending with *; encoding is hex, base64, utf8, utf16le or null (returns null). Raw rules run before the fields above.',
      saveRaw: 'Save raw rules',
      invalidJson: 'Raw rules must be a JSON array',
      statusRefresh: 'Refresh status',
    },
    'zh-CN': {
      enable: '启用 mock',
      enableHint: '关闭时所有规则直接放行；修改即时生效',
      hideContext: '过滤第一次响应中的额外上下文项',
      hideContextHint: '从第一次响应列表 v 中移除 d10、d25、d28、d31、d129、d130、d176、d177',
      hideAttestation: '过滤硬件证明请求',
      hideAttestationHint: '从第一次响应列表 v 中移除 d39',
      randomAll: '全部随机',
      resetAll: '全部恢复原样',
      status: '状态',
      statusHint: '插件加载时安装 hook；安装插件后需要重启 Claude',
      statusLine: 'net.fetch hook：{net}；worker 重定向：{fork}；worker 原生补丁：{native}；已修改外层请求 {facts} 次；已过滤响应 {filtered} 次',
      installed: '已安装',
      missing: '未安装',
      patched: '已打补丁',
      failed: '失败',
      unconfirmed: '尚未观察到',
      refresh: '刷新状态',
      pass: '原样',
      random: '随机',
      fixed: '手动',
      randomPlaceholder: '每次随机生成',
      advanced: '高级',
      rawTitle: '原始查询覆盖（JSON）',
      rawHint: '数组，每项 {match, encoding, value}。match 写完整查询或以 * 结尾的前缀；encoding 为 hex、base64、utf8、utf16le 或 null（返回 null）。原始规则优先于上面的字段。',
      saveRaw: '保存原始规则',
      invalidJson: '原始规则必须是 JSON 数组',
      statusRefresh: '刷新状态',
    },
    'zh-TW': {
      enable: '啟用 mock',
      enableHint: '關閉時所有規則直接放行；修改即時生效',
      hideContext: '過濾第一次回應中的額外上下文項目',
      hideContextHint: '從第一次回應列表 v 中移除 d10、d25、d28、d31、d129、d130、d176、d177',
      hideAttestation: '過濾硬體證明請求',
      hideAttestationHint: '從第一次回應列表 v 中移除 d39',
      randomAll: '全部隨機',
      resetAll: '全部恢復原樣',
      status: '狀態',
      statusHint: '外掛載入時安裝 hook；安裝外掛後需要重新啟動 Claude',
      statusLine: 'net.fetch hook：{net}；worker 重新導向：{fork}；worker 原生修補：{native}；已修改外層請求 {facts} 次；已過濾回應 {filtered} 次',
      installed: '已安裝',
      missing: '未安裝',
      patched: '已修補',
      failed: '失敗',
      unconfirmed: '尚未觀察到',
      refresh: '重新整理狀態',
      pass: '原樣',
      random: '隨機',
      fixed: '手動',
      randomPlaceholder: '每次隨機產生',
      advanced: '進階',
      rawTitle: '原始查詢覆寫（JSON）',
      rawHint: '陣列，每項 {match, encoding, value}。match 寫完整查詢或以 * 結尾的前綴；encoding 為 hex、base64、utf8、utf16le 或 null（回傳 null）。原始規則優先於上面的欄位。',
      saveRaw: '儲存原始規則',
      invalidJson: '原始規則必須是 JSON 陣列',
      statusRefresh: '重新整理狀態',
    },
  };

  const HTML = (tag, attrs, ...children) => {
    const node = document.createElement(tag);
    if (attrs) for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else if (key === 'style') node.style.cssText = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('data-')) node.setAttribute(key, value);
      else node.setAttribute(key, value);
    }
    for (const child of children) if (child !== null && child !== undefined) {
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  };

  claudePlugins.registerSettingsPage(PLUGIN_ID, {
    async render(container, ui) {
      const lang = ui.lang || 'zh-CN';
      const text = TEXT[lang] || TEXT.en;
      const localize = (value) => {
        if (!value) return '';
        if (typeof value === 'string') return value;
        return lang.startsWith('zh') ? value.zh : value.en;
      };
      let catalog;
      let state;
      try {
        [catalog, state] = await Promise.all([
          claudePlugins.invoke(PLUGIN_ID, 'getCatalog'),
          claudePlugins.invoke(PLUGIN_ID, 'getState'),
        ]);
      } catch (err) {
        container.append(HTML('div', { class: 'llcc-muted', text: 'anti-check: ' + (err && err.message ? err.message : err) }));
        return;
      }

      const statusText = () => text.statusLine
        .replace('{net}', state.stats.netHook ? text.installed : text.missing)
        .replace('{fork}', state.stats.forkHook ? text.installed : text.missing)
        .replace('{native}', state.stats.workerPatch === true ? text.patched
          : state.stats.workerPatch === false ? text.failed : text.unconfirmed)
        .replace('{facts}', String(state.stats.factPatches || 0))
        .replace('{filtered}', String(state.stats.filteredResponses || 0));

      function draw() {
        const next = document.createDocumentFragment();
        const add = (node) => next.append(node);

        const addGroup = (id) => {
          const group = catalog.groups.find((g) => g.id === id);
          if (!group) return;
          const items = catalog.items.filter((item) => item.group === id);
          if (!items.length) return;
          const rows = items.map((item) => itemRow(item));
          add(ui.group(localize(group.title), ...rows));
        };

        const itemRow = (item) => {
          const rule = state.rules[item.id] || { mode: 'pass', value: '' };
          const input = ui.text({
            value: rule.value || '',
            placeholder: item.placeholder || '',
            maxLength: 500,
          }, async (value) => {
            const current = state.rules[item.id] || { mode: 'pass', value: '' };
            if (current.mode !== 'fixed') return;
            state = await claudePlugins.invoke(PLUGIN_ID, 'setRule', item.id, { mode: 'fixed', value });
          });
          input.style.width = '180px';
          input.disabled = rule.mode !== 'fixed';
          input.placeholder = rule.mode === 'random' ? text.randomPlaceholder : (item.placeholder || '');
          input.setAttribute('aria-label', localize(item.title));
          const select = ui.select([
            ['pass', text.pass],
            ['random', text.random],
            ['fixed', text.fixed],
          ], rule.mode, async (mode) => {
            const current = state.rules[item.id] || { mode: 'pass', value: '' };
            let value = input.value;
            if (mode === 'fixed' && value === '' && item.placeholder) {
              value = item.placeholder;
            } else if (value === '' && current.value) {
              value = current.value;
            }
            try {
              state = await claudePlugins.invoke(PLUGIN_ID, 'setRule', item.id, { mode, value });
            } catch (err) {
              draw();
              throw err;
            }
            draw();
          });
          select.style.minWidth = '104px';
          select.setAttribute('aria-label', localize(item.title) + ' mode');
          const control = HTML('div', {
            style: 'display:flex;gap:8px;align-items:center;justify-content:flex-end;flex-wrap:wrap;max-width:440px;',
          }, select, input);
          return ui.row({ title: localize(item.title), description: localize(item.description) }, control);
        };

        // General controls and status.
        const statusControl = HTML('div', { style: 'display:flex;flex-direction:column;gap:8px;align-items:flex-end;max-width:460px;' },
          HTML('div', { class: 'llcc-muted', style: 'font-size:12px;text-align:right;', text: statusText() }),
          HTML('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;' },
            ui.button(text.randomAll, async () => {
              state = await claudePlugins.invoke(PLUGIN_ID, 'randomizeAll');
              draw();
            }),
            ui.button(text.resetAll, async () => {
              state = await claudePlugins.invoke(PLUGIN_ID, 'resetAll');
              draw();
            }),
            ui.button(text.refresh, async () => {
              state = await claudePlugins.invoke(PLUGIN_ID, 'getState');
              draw();
            })));
        add(ui.group('anti-check',
          ui.row({ title: text.enable, description: text.enableHint },
            ui.toggle(state.enabled, async (on) => {
              state = await claudePlugins.invoke(PLUGIN_ID, 'setFlag', 'enabled', on);
            })),
          ui.row({ title: text.hideContext, description: text.hideContextHint },
            ui.toggle(state.hideContext, async (on) => {
              state = await claudePlugins.invoke(PLUGIN_ID, 'setFlag', 'hideContext', on);
            })),
          ui.row({ title: text.hideAttestation, description: text.hideAttestationHint },
            ui.toggle(state.hideAttestation, async (on) => {
              state = await claudePlugins.invoke(PLUGIN_ID, 'setFlag', 'hideAttestation', on);
            })),
          ui.row({ title: text.status, description: text.statusHint },
            statusControl)));

        for (const group of catalog.groups) addGroup(group.id);

        // Raw query overrides.
        const rawArea = HTML('textarea', {
          class: 'llcc-field',
          placeholder: '[\n  {\n    "match": "f|kernel32|IsProcessorFeaturePresent|21|0|",\n    "encoding": "hex",\n    "value": "00000000000000000000000000000000"\n  }\n]',
          spellcheck: 'false',
          style: 'width:min(720px,100%);height:140px;padding:8px 10px;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.45;',
        });
        rawArea.value = JSON.stringify(state.rawRules || [], null, 2);
        const rawControl = HTML('div', {
          style: 'display:flex;flex-direction:column;gap:8px;align-items:flex-end;width:min(720px,100%);',
        }, rawArea, HTML('div', { style: 'display:flex;justify-content:flex-end;' },
          ui.button(text.saveRaw, async () => {
            let parsed;
            try { parsed = JSON.parse(rawArea.value || '[]'); } catch { throw new Error(text.invalidJson); }
            if (!Array.isArray(parsed)) throw new Error(text.invalidJson);
            state = await claudePlugins.invoke(PLUGIN_ID, 'setRawRules', parsed);
            draw();
          })));
        add(ui.group(text.advanced, ui.row({ title: text.rawTitle, description: text.rawHint }, rawControl)));

        container.replaceChildren(next);
      }

      draw();
    },
  });
})();
