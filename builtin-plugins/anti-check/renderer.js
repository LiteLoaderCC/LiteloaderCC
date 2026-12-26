// anti-check settings page. Runs in LiteLoaderCC's isolated world on Claude pages.
(() => {
  'use strict';

  const PLUGIN_ID = 'anti-check';
  const REFRESH_TIME = 5000;
  const TEXT = {
    en: {
      settingsTitle: 'Detection and filtering',
      desktopSection: 'Desktop device check',
      desktopSectionHint: 'Fields collected and evaluated by Claude Desktop device-check: outer facts, inner native queries, given context and d39 proof.',
      umberFinchSection: 'Umber Finch module',
      umberFinchSectionHint: 'Inner encrypted wasm: given context, native queries and raw overrides.',
      cliSection: 'Claude Code CLI',
      cliSectionHint: 'Switches for rewriting Claude Code CLI telemetry and /v1/messages identifiers before they are sent.',
      enable: 'Enable Anti-block (desktop + CLI)',
      enableHint: 'One master switch for desktop device-check mocking and Claude Code CLI telemetry rewriting. Off passes everything through.',
      randomConfig: 'Generate random profile',
      randomConfigHint: 'Generates a coherent ordinary-desktop profile and stores it as fixed values, and enables the two filters. Clicking again generates another profile; values do not change between checks.',
      resetAll: 'Reset to passthrough',
      profileTitle: 'Profile',
      generated: 'Generated and saved a new profile',
      restored: 'Everything is back to passthrough',
      cardDecrypt: 'Decryption',
      stateOk: 'Full payload decrypted',
      stateWaiting: 'Waiting for key',
      stateMismatch: 'Key does not match',
      statePayloadError: 'Payload not found',
      stateUnknown: 'Checking',
      okDetail: 'wasm {wasm} · matched candidate chunk {chunk}/{count}',
      chunkNote: 'Candidate chunks are mutually exclusive; decrypting one chunk already restores the complete payload. The other chunks are not data waiting to be decrypted.',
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
      countRules: 'active rules {n}',
      keyLabel: 'Umber Finch encryption module key',
      keyDesc: '32-byte AES-256-GCM key for decrypting the umber-finch.bin payload built into Claude device checks (the first 32 bytes of a device_check_token grant). It is used only locally.',
      keyEmpty: 'No working key yet — the built-in key did not match this payload; waiting for a new grant in a device_check_token response.',
      keySourceBuiltin: 'built-in known key',
      keySourceCaptured: 'from device_check_token grant',
      keyCaptured: 'captured {time}',
      keyNote: 'Saved locally in anti-check-key.json. Do not share it.',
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
      desktopSection: '桌面端设备检查',
      desktopSectionHint: 'Claude Desktop 设备检查采集的字段：外层 facts、内层原生查询、given 上下文和 d39 证明。',
      umberFinchSection: 'Umber Finch 模块',
      umberFinchSectionHint: '内层加密 wasm：given 上下文、原生查询与高级原始覆盖。',
      cliSection: 'Claude Code CLI',
      cliSectionHint: 'Claude Code CLI 上报改写开关：遥测字段和 /v1/messages 中的设备/环境标识。',
      enable: '启用 Anti-block（桌面端 + CLI）',
      enableHint: '同时控制桌面设备检查 mock 和 Claude Code CLI 上报改写；关闭时全部透传。',
      randomConfig: '生成随机配置',
      randomConfigHint: '随机生成一套相互搭配的普通桌面环境并固定下来，同时打开两个过滤开关。再次点击会换一套；生成后每次检查不会变化。',
      resetAll: '全部恢复原样',
      profileTitle: '配置方案',
      generated: '已生成并保存新的配置',
      restored: '已全部恢复原样',
      cardDecrypt: '解密状态',
      stateOk: '完整载荷已解密',
      stateWaiting: '等待密钥',
      stateMismatch: '密钥不匹配',
      statePayloadError: '未找到加密载荷',
      stateUnknown: '检测中',
      okDetail: 'wasm {wasm} · 命中候选块 {chunk}/{count}',
      chunkNote: '候选块是互斥的，只需解密一个块就已经还原完整载荷；其余块不是等待解密的数据。',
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
      countRules: '启用规则 {n} 项',
      keyLabel: 'Umber Finch 加密模块密钥',
      keyDesc: '用于解密 Claude 设备检查内置的 umber-finch.bin 载荷的 32 字节 AES-256-GCM 密钥（device_check_token grant 的前 32 字节）。仅在本机使用，不会发送给其他插件。',
      keyEmpty: '尚无可用密钥 —— 内置已知密钥无法解密当前载荷，正在等待 device_check_token 下发新的 grant。',
      keySourceBuiltin: '内置已知密钥',
      keySourceCaptured: '来自 device_check_token grant',
      keyCaptured: '捕获于 {time}',
      keyNote: '仅保存在本机插件目录的 anti-check-key.json，不要分享。',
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
      desktopSection: '桌面端裝置檢查',
      desktopSectionHint: 'Claude Desktop 裝置檢查採集的欄位：外層 facts、內層原生查詢、given 上下文和 d39 證明。',
      umberFinchSection: 'Umber Finch 模組',
      umberFinchSectionHint: '內層加密 wasm：given 上下文、原生查詢與進階原始覆寫。',
      cliSection: 'Claude Code CLI',
      cliSectionHint: 'Claude Code CLI 上報改寫開關：遙測欄位和 /v1/messages 中的裝置/環境識別。',
      enable: '啟用 Anti-block（桌面端 + CLI）',
      enableHint: '同時控制桌面裝置檢查 mock 和 Claude Code CLI 上報改寫；關閉時全部透傳。',
      randomConfig: '產生隨機設定',
      randomConfigHint: '隨機產生一套相互搭配的普通桌面環境並固定下來，同時開啟兩個過濾開關。再次點擊會換一套；產生後每次檢查不會變化。',
      resetAll: '全部恢復原樣',
      profileTitle: '設定方案',
      generated: '已產生並儲存新的設定',
      restored: '已全部恢復原樣',
      cardDecrypt: '解密狀態',
      stateOk: '完整載荷已解密',
      stateWaiting: '等待金鑰',
      stateMismatch: '金鑰不匹配',
      statePayloadError: '找不到加密載荷',
      stateUnknown: '檢測中',
      okDetail: 'wasm {wasm} · 命中候選區塊 {chunk}/{count}',
      chunkNote: '候選區塊是互斥的，只需解密一個區塊就已經還原完整載荷；其餘區塊不是等待解密的資料。',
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
      countRules: '啟用規則 {n} 項',
      keyLabel: 'Umber Finch 加密模組金鑰',
      keyDesc: '用於解密 Claude 裝置檢查內建 umber-finch.bin 載荷的 32 位元組 AES-256-GCM 金鑰（device_check_token grant 的前 32 位元組）。僅在本機使用，不會傳送給其他外掛。',
      keyEmpty: '尚無可用金鑰 —— 內建已知金鑰無法解密目前載荷，正在等待 device_check_token 下發新的 grant。',
      keySourceBuiltin: '內建已知金鑰',
      keySourceCaptured: '來自 device_check_token grant',
      keyCaptured: '捕獲於 {time}',
      keyNote: '僅保存在本機外掛目錄的 anti-check-key.json，不要分享。',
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

      const card = (label, valueNode, detailNode) => HTML('div', {
        class: 'llcc-card',
        style: 'flex-direction:column;gap:5px;padding:11px 13px;min-width:0;',
      },
        HTML('span', { class: 'llcc-muted', style: 'font-size:11px;line-height:16px;', text: label }),
        valueNode,
        detailNode || null);
      const statusIcon = (ok) => {
        const color = ok === true ? '#3fb950' : ok === false ? '#f85149' : '#8b949e';
        const glyph = ok === true ? '✓' : ok === false ? '✕' : '…';
        return HTML('span', {
          style: 'display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;flex:none;border-radius:50%;background:' + color + '1f;color:' + color + ';font-size:12px;font-weight:700;line-height:1;',
          text: glyph,
        });
      };
      const hookChip = (label, ok, stateLabel) => HTML('span', {
        title: label + ': ' + stateLabel,
        style: 'display:inline-flex;align-items:center;gap:6px;min-height:24px;padding:2px 9px 2px 5px;border-radius:999px;background:rgba(127,127,127,.12);font-size:12px;line-height:18px;white-space:nowrap;',
      }, statusIcon(ok), HTML('span', { text: label }));
      const plainPill = (label) => HTML('span', {
        style: 'display:inline-flex;align-items:center;min-height:24px;padding:2px 9px;border-radius:999px;background:rgba(127,127,127,.12);font-size:12px;line-height:18px;white-space:nowrap;color:var(--cds-text-secondary);',
        text: label,
      });

      function header() {
        const c = state.crypto || {};
        const stats = state.stats || {};
        let statusLabel = text.stateUnknown;
        let statusOk = null;
        let statusDetail = '';
        if (c.state === 'ok') {
          statusLabel = text.stateOk;
          statusOk = true;
          statusDetail = fmt(text.okDetail, {
            chunk: (Number(c.chunkIndex) + 1) || '?',
            count: c.chunkCount || '?',
            wasm: formatBytes(c.wasmSize),
          });
        } else if (c.state === 'waiting-key') {
          statusLabel = text.stateWaiting;
          statusOk = null;
          statusDetail = text.waitingDetail;
        } else if (c.state === 'key-mismatch') {
          statusLabel = text.stateMismatch;
          statusOk = false;
          statusDetail = text.mismatchDetail;
        } else if (c.state === 'payload-error') {
          statusLabel = text.statePayloadError;
          statusOk = false;
          statusDetail = c.error || '';
        } else if (c.state === 'unknown') {
          statusLabel = text.stateUnknown;
          statusDetail = c.error || '';
        }
        const decryptCard = card(text.cardDecrypt,
          HTML('div', { style: 'display:flex;align-items:center;gap:7px;min-width:0;' },
            statusIcon(statusOk),
            HTML('strong', { style: 'font-size:14px;font-weight:600;', text: statusLabel })),
          HTML('span', { class: 'llcc-muted', style: 'font-size:12px;line-height:17px;', text: statusDetail || '—' }));

        const versionValue = c.appVersion || text.versionEmpty;
        const versionDetail = c.payloadSize
          ? fmt(text.versionDetail, { size: formatBytes(c.payloadSize), hash: (c.payloadSha256 || '').slice(0, 12) + '…' })
          : (c.payloadPath || '');
        const versionCard = card(text.cardVersion,
          HTML('strong', { style: 'font-size:14px;font-weight:600;', text: versionValue }),
          HTML('span', { class: 'llcc-muted', style: 'font-size:12px;line-height:17px;overflow-wrap:anywhere;', text: versionDetail || '—' }));

        const nativePatch = stats.workerPatch === true ? true : stats.workerPatch === false ? false : null;
        const hooksCard = card(text.cardHooks,
          HTML('div', { style: 'display:flex;flex-wrap:wrap;gap:6px 10px;' },
            hookChip(text.hookNet, stats.netHook === true, stats.netHook ? text.installed : text.missing),
            hookChip(text.hookFork, stats.forkHook === true, stats.forkHook ? text.installed : text.missing),
            hookChip(text.hookNative, nativePatch,
              nativePatch === true ? text.patched : nativePatch === false ? text.failed : text.unconfirmed)));

        const countsCard = card(text.cardCounts,
          HTML('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;' },
            plainPill(fmt(text.countFacts, { n: stats.factPatches || 0 })),
            plainPill(fmt(text.countRules, { n: Object.keys(state.rules || {}).length }))));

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
          const sourceLabel = c.keySource === 'builtin' ? text.keySourceBuiltin : text.keySourceCaptured;
          keyBody = HTML('div', { style: 'display:flex;flex-direction:column;gap:6px;min-width:0;' },
            HTML('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;' },
              HTML('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' },
                HTML('span', { class: 'llcc-name', style: 'font-size:13px;', text: text.keyLabel }),
                plainPill(sourceLabel)),
              HTML('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' },
                captured ? HTML('span', { class: 'llcc-muted', style: 'font-size:12px;', text: captured }) : null,
                ui.button(text.copyKey, async () => {
                  await claudePlugins.invoke(PLUGIN_ID, 'copyKey');
                }))),
            HTML('span', { class: 'llcc-muted', style: 'font-size:12px;line-height:18px;', text: text.keyDesc }),
            keyLines);
        } else {
          keyBody = HTML('div', { style: 'display:flex;flex-direction:column;gap:4px;min-width:0;' },
            HTML('span', { class: 'llcc-name', style: 'font-size:13px;', text: text.keyLabel }),
            HTML('span', { class: 'llcc-muted', style: 'font-size:12px;line-height:18px;', text: text.keyDesc }),
            HTML('span', { class: 'llcc-muted', style: 'font-size:12px;line-height:18px;', text: text.keyEmpty }));
        }
        const keyCard = HTML('div', { class: 'llcc-card', style: 'flex-direction:column;gap:6px;padding:11px 13px;min-width:0;' },
          keyBody,
          HTML('span', { class: 'llcc-muted', style: 'font-size:11px;line-height:16px;', text: text.keyNote }));

        return HTML('div', { style: 'display:flex;flex-direction:column;gap:10px;' },
          HTML('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;' },
            decryptCard, versionCard, hooksCard, countsCard),
          c.state === 'ok'
            ? HTML('span', { class: 'llcc-muted', style: 'font-size:11px;line-height:16px;padding:0 2px;', text: text.chunkNote })
            : null,
          keyCard);
      }

      // Created once, so that the buttons keep their focus when the page is redrawn.
      const profileResult = HTML('span', {
        role: 'status', style: 'font-size:12px;line-height:18px;color:var(--cds-text-success);',
      });
      let resultTimer = 0;
      const profileButton = (label, method, done, options) => {
        const node = ui.button(label, async () => {
          state = await claudePlugins.invoke(PLUGIN_ID, method);
          draw();
          node.focus({ preventScroll: true });
          profileResult.textContent = '✓ ' + done;
          clearTimeout(resultTimer);
          resultTimer = setTimeout(() => { profileResult.textContent = ''; }, 4000);
        }, options);
        node.style.cssText = 'justify-content:center;min-height:36px;padding:8px 16px;font-weight:600;';
        return node;
      };
      const profileCard = HTML('div', {
        class: 'llcc-card',
        style: 'flex-wrap:wrap;align-items:center;gap:14px 20px;padding:18px;border-color:color-mix(in srgb,#d97757 45%,transparent);background:color-mix(in srgb,#d97757 9%,transparent);',
      },
        HTML('div', { style: 'display:flex;flex-direction:column;gap:4px;flex:1 1 260px;min-width:0;' },
          HTML('h3', { style: 'margin:0;font-size:16px;line-height:22px;font-weight:700;', text: text.profileTitle }),
          HTML('span', { class: 'llcc-muted', style: 'font-size:12px;line-height:18px;', text: text.randomConfigHint }),
          profileResult),
        HTML('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;' },
          profileButton(text.randomConfig, 'generateRandomProfile', text.generated, { primary: true }),
          profileButton(text.resetAll, 'resetAll', text.restored)));

      let statusNode = null;
      let rawArea = null;

      function draw() {
        const next = document.createDocumentFragment();
        const add = (node) => next.append(node);
        add(profileCard);
        statusNode = header();
        add(statusNode);

        const observedFor = (item) => {
          const bucket = item.layer === 'outer'
            ? state.observed && state.observed.facts
            : item.layer === 'given'
              ? state.observed && state.observed.given
              : state.observed && state.observed.inner;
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

        const styleGroup = (node) => {
          try {
            const head = node.querySelector && node.querySelector('.llcc-section-head');
            if (head) head.style.marginBottom = '12px';
            const heading = node.querySelector && node.querySelector('.llcc-section-head h3');
            if (heading) {
              heading.style.fontSize = '16px';
              heading.style.lineHeight = '22px';
              heading.style.fontWeight = '700';
              heading.style.letterSpacing = '.01em';
            }
          } catch {}
          return node;
        };

        const addGroup = (id) => {
          const group = catalog.groups.find((g) => g.id === id);
          if (!group) return;
          const items = catalog.items.filter((item) => item.group === id);
          if (!items.length) return;
          add(styleGroup(ui.group(localize(group.title), ...items.map(itemRow))));
        };

        add(styleGroup(ui.group(text.settingsTitle,
          ui.row({ title: text.enable, description: text.enableHint },
            ui.toggle(state.antiBlock !== undefined ? state.antiBlock : state.enabled, async (on) => {
              state = await claudePlugins.invoke(PLUGIN_ID, 'setFlag', 'antiBlock', on);
            })))));

        const allGroups = catalog.groups || [];
        const desktopGroups = allGroups.filter((group) => group.platform !== 'cli');
        const cliGroups = allGroups.filter((group) => group.platform === 'cli');
        const desktopOuterGroups = desktopGroups.filter((group) => group.module !== 'umber-finch');
        const desktopFinchGroups = desktopGroups.filter((group) => group.module === 'umber-finch');
        const platformHeading = (title, hint) => HTML('div', {
          class: 'anti-check-platform-head',
          style: 'display:flex;flex-direction:column;gap:3px;padding-top:4px;',
        },
          HTML('h2', { style: 'margin:0;font-size:20px;line-height:26px;font-weight:700;letter-spacing:.01em;', text: title }),
          hint ? HTML('span', { class: 'llcc-muted', style: 'font-size:12px;line-height:18px;', text: hint }) : null);
        const moduleHeading = (title, hint) => HTML('div', {
          class: 'anti-check-module-head',
          style: 'display:flex;align-items:center;gap:8px;padding-top:2px;flex-wrap:wrap;',
        },
          HTML('span', { style: 'width:3px;height:20px;border-radius:2px;flex:none;background:var(--cds-fill-accent,#c96442);' }),
          HTML('h3', { style: 'margin:0;font-size:17px;line-height:23px;font-weight:700;letter-spacing:.01em;', text: title }),
          hint ? HTML('span', { class: 'llcc-muted', style: 'font-size:12px;line-height:18px;', text: hint }) : null);

        add(platformHeading(text.desktopSection, text.desktopSectionHint));
        for (const group of desktopOuterGroups) addGroup(group.id);
        if (desktopFinchGroups.length) {
          add(moduleHeading(text.umberFinchSection, text.umberFinchSectionHint));
          for (const group of desktopFinchGroups) addGroup(group.id);
        }

        const rawTemplate = state.rawRules && state.rawRules.length
          ? state.rawRules
          : (catalog.rawTemplate || []);
        rawArea = HTML('textarea', {
          class: 'llcc-field',
          spellcheck: 'false',
          style: 'width:min(720px,100%);height:160px;padding:8px 10px;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.45;',
        });
        rawArea.value = JSON.stringify(rawTemplate, null, 2);
        rawArea.defaultValue = rawArea.value; // to notice edits that are not saved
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
        add(styleGroup(ui.group(text.advanced, ui.row({ title: text.rawTitle, description: text.rawHint }, rawControl))));

        if (cliGroups.length) {
          add(platformHeading(text.cliSection, text.cliSectionHint));
          for (const group of cliGroups) addGroup(group.id);
        }

        container.replaceChildren(next);
      }

      draw();

      // Follow the main process while the page is shown. The rows are only drawn
      // again when that cannot interrupt someone who is editing them.
      const statusOf = (s) => JSON.stringify([s.crypto, s.stats, s.rules]);
      const rowsOf = (s) => JSON.stringify([s.observed, s.rules, s.rawRules, s.antiBlock]);
      let reading = false;
      const timer = setInterval(async () => {
        if (reading || document.visibilityState !== 'visible') return;
        reading = true;
        try {
          const before = state;
          const next = await claudePlugins.invoke(PLUGIN_ID, 'getState');
          if (state !== before) return; // changed here in the meantime
          const active = container.contains(document.activeElement) ? document.activeElement : null;
          const editing = active?.matches('input, select, textarea') || rawArea.value !== rawArea.defaultValue;
          if (rowsOf(next) !== rowsOf(state) && !editing) {
            state = next;
            draw();
            if (active?.isConnected) active.focus({ preventScroll: true });
          } else if (statusOf(next) !== statusOf(state)) {
            state = { ...state, crypto: next.crypto, stats: next.stats };
            const status = header();
            statusNode.replaceWith(status);
            statusNode = status;
          }
        } catch { /* tried again at the next turn */ } finally {
          reading = false;
        }
      }, REFRESH_TIME);
      return () => {
        clearInterval(timer);
        clearTimeout(resultTimer);
      };
    },
  });
})();
