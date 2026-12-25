// anti-check settings page. Runs in LiteLoaderCC's isolated world on Claude pages.
(() => {
  'use strict';

  const PLUGIN_ID = 'anti-check';
  const TEXT = {
    en: {
      settingsTitle: 'Detection and filtering',
      enable: 'Enable mocking',
      enableHint: 'All rules pass through when off; changes apply immediately',
      hideContext: 'Filter extra context items from the first response',
      hideContextHint: 'Removes d10, d25, d28, d31, d129, d130, d176 and d177 from the first response list (v)',
      hideAttestation: 'Filter the hardware attestation request',
      hideAttestationHint: 'Removes d39 from the first response list (v)',
      recommended: 'Recommended profile',
      recommendedHint: 'Applies a coherent ordinary-desktop profile, fixes identities once, and enables the two filters. CPU, memory, BIOS and OS values no longer change on every check.',
      randomAll: 'Randomize all',
      resetAll: 'Reset to passthrough',
      refresh: 'Refresh status',
      cardDecrypt: 'Decryption',
      stateOk: 'Decrypted',
      stateWaiting: 'Waiting for key',
      stateMismatch: 'Key does not match',
      statePayloadError: 'Payload not found',
      stateUnknown: 'Checking',
      okDetail: 'chunk {chunk}/{count} · wasm {wasm}',
      waitingDetail: 'Waiting for a device_check_token grant',
      mismatchDetail: 'No chunk authenticated; waiting for a new grant',
      cardVersion: 'Claude version',
      versionEmpty: 'unknown',
      versionDetail: 'payload {size} · sha256 {hash}',
      cardHooks: 'Hook status',
      cardCounts: 'Request processing',
      hookNet: 'net.fetch',
      hookFork: 'worker redirect',
      hookNative: 'native patch',
      installed: 'installed',
      missing: 'missing',
      patched: 'patched',
      failed: 'failed',
      unconfirmed: 'not seen yet',
      countFacts: 'outer patched {n}',
      countFiltered: 'responses filtered {n}',
      keyLabel: 'Key used for decryption',
      keyEmpty: 'Not captured yet — waiting for the grant in a device_check_token response.',
      keyCaptured: 'captured {time}',
      keyNote: 'Stored only in the local plugin folder (anti-check-key.json). Do not share it.',
      copyKey: 'Copy key',
      pass: 'Passthrough',
      random: 'Random',
      fixed: 'Manual',
      randomPlaceholder: 'New random value each time',
      notObserved: 'Real value not observed yet',
      passReadonlyHint: 'Passthrough value (read-only); switch to Manual to edit',
      advanced: 'Advanced',
      rawTitle: 'Raw query overrides (JSON)',
      rawHint: 'Array of {match, encoding, value}. match is exact or a prefix ending with *; encoding is hex, base64, utf8, utf16le or null (returns null). The template below uses real query strings; entries with an empty value do not take effect.',
      saveRaw: 'Save raw rules',
      invalidJson: 'Raw rules must be a JSON array',
    },
    'zh-CN': {
      settingsTitle: '检测与过滤',
      enable: '启用 mock',
      enableHint: '关闭时所有规则直接放行；修改即时生效',
      hideContext: '过滤第一次响应中的额外上下文项',
      hideContextHint: '从第一次响应列表 v 中移除 d10、d25、d28、d31、d129、d130、d176、d177',
      hideAttestation: '过滤硬件证明请求',
      hideAttestationHint: '从第一次响应列表 v 中移除 d39',
      recommended: '推荐配置',
      recommendedHint: '应用一套相互搭配的普通桌面环境，把身份字段固定下来，并打开两个过滤开关。CPU、内存、BIOS、系统版本等不再每次随机变化。',
      randomAll: '全部随机',
      resetAll: '全部恢复原样',
      refresh: '刷新状态',
      cardDecrypt: '解密状态',
      stateOk: '已解密',
      stateWaiting: '等待密钥',
      stateMismatch: '密钥不匹配',
      statePayloadError: '未找到加密载荷',
      stateUnknown: '检测中',
      okDetail: '块 {chunk}/{count} · wasm {wasm}',
      waitingDetail: '等待 device_check_token 响应下发 grant',
      mismatchDetail: '没有块能通过认证，等待新的 grant',
      cardVersion: 'Claude 版本',
      versionEmpty: '未知',
      versionDetail: '载荷 {size} · sha256 {hash}',
      cardHooks: 'Hook 状态',
      cardCounts: '请求处理',
      hookNet: 'net.fetch',
      hookFork: 'worker 重定向',
      hookNative: 'worker 原生补丁',
      installed: '已安装',
      missing: '未安装',
      patched: '已打补丁',
      failed: '失败',
      unconfirmed: '尚未观察到',
      countFacts: '外层改写 {n} 次',
      countFiltered: '响应过滤 {n} 次',
      keyLabel: '对应密钥',
      keyEmpty: '尚未获取 —— 等待 device_check_token 响应中的 grant 自动捕获。',
      keyCaptured: '捕获于 {time}',
      keyNote: '仅保存在本机插件目录（anti-check-key.json），不要分享。',
      copyKey: '复制密钥',
      pass: '原样',
      random: '随机',
      fixed: '手动',
      randomPlaceholder: '每次随机生成',
      notObserved: '尚未观察到原样值',
      passReadonlyHint: '原样值（只读）；切换为“手动”后可编辑',
      advanced: '高级',
      rawTitle: '原始查询覆盖（JSON）',
      rawHint: '数组，每项 {match, encoding, value}。match 写完整查询或以 * 结尾的前缀；encoding 为 hex、base64、utf8、utf16le 或 null（返回 null）。下面默认列出真实查询格式，value 留空的条目不会生效，填上值后才会保存。',
      saveRaw: '保存原始规则',
      invalidJson: '原始规则必须是 JSON 数组',
    },
    'zh-TW': {
      settingsTitle: '檢測與過濾',
      enable: '啟用 mock',
      enableHint: '關閉時所有規則直接放行；修改即時生效',
      hideContext: '過濾第一次回應中的額外上下文項目',
      hideContextHint: '從第一次回應列表 v 中移除 d10、d25、d28、d31、d129、d130、d176、d177',
      hideAttestation: '過濾硬體證明請求',
      hideAttestationHint: '從第一次回應列表 v 中移除 d39',
      recommended: '推薦設定',
      recommendedHint: '套用一套相互搭配的普通桌面環境，固定身份欄位，並開啟兩個過濾開關。CPU、記憶體、BIOS、系統版本等不再每次隨機變化。',
      randomAll: '全部隨機',
      resetAll: '全部恢復原樣',
      refresh: '重新整理狀態',
      cardDecrypt: '解密狀態',
      stateOk: '已解密',
      stateWaiting: '等待金鑰',
      stateMismatch: '金鑰不匹配',
      statePayloadError: '找不到加密載荷',
      stateUnknown: '檢測中',
      okDetail: '區塊 {chunk}/{count} · wasm {wasm}',
      waitingDetail: '等待 device_check_token 回應下發 grant',
      mismatchDetail: '沒有區塊能通過認證，等待新的 grant',
      cardVersion: 'Claude 版本',
      versionEmpty: '未知',
      versionDetail: '載荷 {size} · sha256 {hash}',
      cardHooks: 'Hook 狀態',
      cardCounts: '請求處理',
      hookNet: 'net.fetch',
      hookFork: 'worker 重新導向',
      hookNative: 'worker 原生修補',
      installed: '已安裝',
      missing: '未安裝',
      patched: '已修補',
      failed: '失敗',
      unconfirmed: '尚未觀察到',
      countFacts: '外層改寫 {n} 次',
      countFiltered: '回應過濾 {n} 次',
      keyLabel: '對應金鑰',
      keyEmpty: '尚未取得 —— 等待 device_check_token 回應中的 grant 自動捕獲。',
      keyCaptured: '捕獲於 {time}',
      keyNote: '僅保存在本機外掛目錄（anti-check-key.json），不要分享。',
      copyKey: '複製金鑰',
      pass: '原樣',
      random: '隨機',
      fixed: '手動',
      randomPlaceholder: '每次隨機產生',
      notObserved: '尚未觀察到原樣值',
      passReadonlyHint: '原樣值（唯讀）；切換為「手動」後可編輯',
      advanced: '進階',
      rawTitle: '原始查詢覆寫（JSON）',
      rawHint: '陣列，每項 {match, encoding, value}。match 寫完整查詢或以 * 結尾的前綴；encoding 為 hex、base64、utf8、utf16le 或 null（回傳 null）。下面預設列出真實查詢格式，value 留空的項目不會生效，填上值後才會儲存。',
      saveRaw: '儲存原始規則',
      invalidJson: '原始規則必須是 JSON 陣列',
    },
  };

  const HTML = (tag, attrs, ...children) => {
    const node = document.createElement(tag);
    if (attrs) for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else if (key === 'style') node.style.cssText = value;
      else if (key === 'text') node.textContent = value;
      else node.setAttribute(key, value);
    }
    for (const child of children) if (child !== null && child !== undefined) {
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  };

  const formatBytes = (bytes) => {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n < 0) return '—';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n % 1024 === 0 ? 0 : 1) + ' KB';
    return (n / 1024 / 1024).toFixed(1) + ' MB';
  };
  const fmt = (template, vars) => template.replace(/\{(\w+)\}/g, (_, key) => vars[key] === undefined ? '' : String(vars[key]));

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

      const dot = (color) => HTML('span', {
        style: 'display:inline-block;width:8px;height:8px;border-radius:50%;flex:none;background:' + color + ';box-shadow:0 0 0 3px ' + color + '22;',
      });
      const card = (label, valueNode, detailNode) => HTML('div', {
        class: 'llcc-card',
        style: 'flex-direction:column;gap:5px;padding:11px 13px;min-width:0;',
      },
        HTML('span', { class: 'llcc-muted', style: 'font-size:11px;line-height:16px;', text: label }),
        valueNode,
        detailNode || null);
      const chip = (color, label, value) => HTML('span', {
        style: 'display:inline-flex;align-items:center;gap:6px;min-height:24px;padding:2px 8px;border-radius:999px;background:rgba(127,127,127,.12);font-size:12px;line-height:18px;white-space:nowrap;',
      }, dot(color), HTML('span', { text: label }), HTML('span', { class: 'llcc-muted', text: value }));

      function header() {
        const c = state.crypto || {};
        const stats = state.stats || {};
        let statusLabel = text.stateUnknown;
        let statusColor = '#8b949e';
        let statusDetail = '';
        if (c.state === 'ok') {
          statusLabel = text.stateOk;
          statusColor = '#3fb950';
          statusDetail = fmt(text.okDetail, {
            chunk: (Number(c.chunkIndex) + 1) || '?',
            count: c.chunkCount || '?',
            wasm: formatBytes(c.wasmSize),
          });
        } else if (c.state === 'waiting-key') {
          statusLabel = text.stateWaiting;
          statusColor = '#d29922';
          statusDetail = text.waitingDetail;
        } else if (c.state === 'key-mismatch') {
          statusLabel = text.stateMismatch;
          statusColor = '#f85149';
          statusDetail = text.mismatchDetail;
        } else if (c.state === 'payload-error') {
          statusLabel = text.statePayloadError;
          statusColor = '#f85149';
          statusDetail = c.error || '';
        } else if (c.state === 'unknown') {
          statusLabel = text.stateUnknown;
          statusDetail = c.error || '';
        }
        const decryptCard = card(text.cardDecrypt,
          HTML('div', { style: 'display:flex;align-items:center;gap:7px;min-width:0;' },
            dot(statusColor),
            HTML('strong', { style: 'font-size:14px;font-weight:600;', text: statusLabel })),
          HTML('span', { class: 'llcc-muted', style: 'font-size:12px;line-height:17px;', text: statusDetail || '—' }));

        const versionValue = c.appVersion || text.versionEmpty;
        const versionDetail = c.payloadSize
          ? fmt(text.versionDetail, { size: formatBytes(c.payloadSize), hash: (c.payloadSha256 || '').slice(0, 12) + '…' })
          : (c.payloadPath || '');
        const versionCard = card(text.cardVersion,
          HTML('strong', { style: 'font-size:14px;font-weight:600;', text: versionValue }),
          HTML('span', { class: 'llcc-muted', style: 'font-size:12px;line-height:17px;overflow-wrap:anywhere;', text: versionDetail || '—' }));

        const hookColor = (ok) => ok === true ? '#3fb950' : ok === false ? '#f85149' : '#8b949e';
        const hooksCard = card(text.cardHooks,
          HTML('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;' },
            chip(hookColor(stats.netHook), text.hookNet, stats.netHook ? text.installed : text.missing),
            chip(hookColor(stats.forkHook), text.hookFork, stats.forkHook ? text.installed : text.missing),
            chip(hookColor(stats.workerPatch === true ? true : stats.workerPatch === false ? false : null),
              text.hookNative,
              stats.workerPatch === true ? text.patched : stats.workerPatch === false ? text.failed : text.unconfirmed)));

        const countsCard = card(text.cardCounts,
          HTML('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;' },
            chip('#8b949e', fmt(text.countFacts, { n: stats.factPatches || 0 }), ''),
            chip('#8b949e', fmt(text.countFiltered, { n: stats.filteredResponses || 0 }), '')));

        const keyHex = c.keyHex || null;
        const keyBase64 = c.keyBase64 || null;
        let keyBody;
        if (keyHex) {
          const keyLines = HTML('div', {
            style: 'display:flex;flex-direction:column;gap:4px;padding:9px 10px;border-radius:8px;background:rgba(127,127,127,.10);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:18px;overflow-wrap:anywhere;word-break:break-all;user-select:text;',
          },
            HTML('div', { text: 'HEX  ' + keyHex }),
            keyBase64 ? HTML('div', { class: 'llcc-muted', text: 'B64  ' + keyBase64 }) : null);
          const captured = c.keyCapturedAt ? fmt(text.keyCaptured, { time: new Date(c.keyCapturedAt).toLocaleString() }) : '';
          keyBody = HTML('div', { style: 'display:flex;flex-direction:column;gap:6px;min-width:0;' },
            HTML('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;' },
              HTML('span', { class: 'llcc-name', style: 'font-size:13px;', text: text.keyLabel }),
              HTML('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' },
                captured ? HTML('span', { class: 'llcc-muted', style: 'font-size:12px;', text: captured }) : null,
                ui.button(text.copyKey, async () => {
                  await claudePlugins.invoke(PLUGIN_ID, 'copyKey');
                }))),
            keyLines);
        } else {
          keyBody = HTML('div', { style: 'display:flex;flex-direction:column;gap:4px;min-width:0;' },
            HTML('span', { class: 'llcc-name', style: 'font-size:13px;', text: text.keyLabel }),
            HTML('span', { class: 'llcc-muted', style: 'font-size:12px;line-height:18px;', text: text.keyEmpty }));
        }
        const keyCard = HTML('div', { class: 'llcc-card', style: 'flex-direction:column;gap:6px;padding:11px 13px;min-width:0;' },
          keyBody,
          HTML('span', { class: 'llcc-muted', style: 'font-size:11px;line-height:16px;', text: text.keyNote }));

        const actions = HTML('div', { style: 'display:flex;flex-direction:column;gap:6px;padding-top:2px;' },
          HTML('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;' },
            ui.button(text.recommended, async () => {
              state = await claudePlugins.invoke(PLUGIN_ID, 'applyRecommended');
              draw();
            }),
            ui.button(text.randomAll, async () => {
              state = await claudePlugins.invoke(PLUGIN_ID, 'randomizeAll');
              draw();
            }),
            ui.button(text.resetAll, async () => {
              state = await claudePlugins.invoke(PLUGIN_ID, 'resetAll');
              draw();
            }),
            ui.button(text.refresh, async () => {
              state = await claudePlugins.invoke(PLUGIN_ID, 'refreshCrypto');
              draw();
            })),
          HTML('span', { class: 'llcc-muted', style: 'font-size:11px;line-height:16px;', text: text.recommendedHint }));

        return HTML('div', { style: 'display:flex;flex-direction:column;gap:10px;' },
          HTML('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;' },
            decryptCard, versionCard, hooksCard, countsCard),
          keyCard,
          actions);
      }

      function draw() {
        const next = document.createDocumentFragment();
        const add = (node) => next.append(node);
        add(header());

        const observedFor = (item) => {
          const bucket = item.layer === 'outer' ? state.observed && state.observed.facts : state.observed && state.observed.inner;
          return bucket ? bucket[item.id] : undefined;
        };

        const itemRow = (item) => {
          const rule = state.rules[item.id] || { mode: 'pass', value: '' };
          const observed = observedFor(item);
          const observedText = observed === undefined || observed === null ? '' : String(observed);
          const mode = rule.mode || 'pass';
          const initialValue = mode === 'pass' ? observedText : mode === 'fixed' ? (rule.value || '') : '';
          const input = ui.text({
            value: initialValue,
            placeholder: mode === 'pass'
              ? (observedText === '' ? text.notObserved : (item.placeholder || ''))
              : mode === 'random' ? text.randomPlaceholder : (item.placeholder || ''),
            maxLength: 800,
          }, async (value) => {
            const current = state.rules[item.id] || { mode: 'pass', value: '' };
            if (current.mode !== 'fixed') return;
            state = await claudePlugins.invoke(PLUGIN_ID, 'setRule', item.id, { mode: 'fixed', value });
          });
          input.style.width = '200px';
          input.readOnly = mode !== 'fixed';
          input.title = mode === 'pass' ? text.passReadonlyHint : mode === 'random' ? text.randomPlaceholder : '';
          input.setAttribute('aria-label', localize(item.title));
          if (mode !== 'fixed') input.style.opacity = '0.86';

          const select = ui.select([
            ['pass', text.pass],
            ['random', text.random],
            ['fixed', text.fixed],
          ], mode, async (nextMode) => {
            const current = state.rules[item.id] || { mode: 'pass', value: '' };
            let value = input.value;
            if (nextMode === 'fixed') {
              if (value === '') value = observedText || item.placeholder || '';
            } else {
              value = current.value || '';
            }
            try {
              state = await claudePlugins.invoke(PLUGIN_ID, 'setRule', item.id, { mode: nextMode, value });
            } catch (err) {
              draw();
              throw err;
            }
            draw();
          });
          select.style.minWidth = '96px';
          select.setAttribute('aria-label', localize(item.title) + ' mode');
          const control = HTML('div', {
            style: 'display:flex;gap:8px;align-items:center;justify-content:flex-end;flex-wrap:wrap;max-width:460px;',
          }, select, input);
          return ui.row({ title: localize(item.title), description: localize(item.description) }, control);
        };

        const addGroup = (id) => {
          const group = catalog.groups.find((g) => g.id === id);
          if (!group) return;
          const items = catalog.items.filter((item) => item.group === id);
          if (!items.length) return;
          add(ui.group(localize(group.title), ...items.map(itemRow)));
        };

        add(ui.group(text.settingsTitle,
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
            }))));

        for (const group of catalog.groups) addGroup(group.id);

        const rawTemplate = state.rawRules && state.rawRules.length
          ? state.rawRules
          : (catalog.rawTemplate || []);
        const rawArea = HTML('textarea', {
          class: 'llcc-field',
          spellcheck: 'false',
          style: 'width:min(720px,100%);height:160px;padding:8px 10px;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.45;',
        });
        rawArea.value = JSON.stringify(rawTemplate, null, 2);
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
