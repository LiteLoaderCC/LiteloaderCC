'use strict';
// Sends Claude's traffic through the proxy saved by the installer. There is no
// direct fallback: when the proxy is down, requests fail.
// Must run before the original launcher, which fixes its proxy settings early.
const http = require('http');
const { readSettings } = require('./settings.cjs');

const NO_PROXY = 'localhost,127.0.0.1,::1,.local';
const PIN = '__launchEgressProxyPin';

/** Same rules as installer/src-tauri/src/proxy.rs, which saves the address. */
function parseProxy(value) {
  if (value == null) return null;
  const url = typeof value === 'string' && URL.canParse(value) ? new URL(value) : null;
  if (!url || url.protocol !== 'http:' || !url.hostname || url.username || url.password) {
    throw new Error('invalid proxy setting');
  }
  return `http://${url.hostname}:${url.port || 80}`;
}

function applyProxy({ app }, log) {
  const proxy = parseProxy(readSettings().proxy);
  if (!proxy) return;
  log('proxy=' + proxy);

  // Chromium: pages and Electron's net module. Host names are resolved by the proxy.
  app.commandLine.appendSwitch('proxy-server', proxy);
  app.commandLine.appendSwitch('proxy-bypass-list', 'localhost;127.0.0.1;[::1];*.local');
  // WebRTC would otherwise reveal the real address over UDP.
  app.on('web-contents-created', (_event, contents) => {
    contents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  });

  // Claude Code and other child processes.
  const env = { HTTP_PROXY: proxy, HTTPS_PROXY: proxy, ALL_PROXY: proxy, NO_PROXY };
  for (const [name, value] of Object.entries(env)) {
    process.env[name] = process.env[name.toLowerCase()] = value;
  }
  // http, https and fetch in this process.
  http.setGlobalProxyFromEnv?.(process.env);

  // Claude's own fixed-proxy option (`egressProxyUrl`), which also covers the Cowork
  // VM and turns off crash uploads that bypass the proxy. It starts undefined so that
  // Claude looks up its own configuration first; an administrator's proxy is kept.
  let pin;
  Object.defineProperty(globalThis, PIN, {
    configurable: true,
    enumerable: true,
    get: () => pin,
    set: (value) => { pin = value ?? { kind: 'fixed', url: proxy }; },
  });
}

/** Title and message in the system language. */
function errorText(app) {
  const [language = ''] = app.getPreferredSystemLanguages();
  if (/^ja\b/i.test(language)) {
    return ['プロキシ設定が無効です', 'プロキシを経由しない直接接続を避けるため、Claude を起動しませんでした。LiteLoaderCC の「詳細設定」でプロキシを設定し直してください。'];
  }
  if (!/^zh\b/i.test(language)) {
    return ['Invalid proxy setting', 'Claude was not started, so that it does not bypass the proxy. Set the proxy again under “Advanced” in LiteLoaderCC.'];
  }
  return /hant|-(tw|hk|mo)\b/i.test(language)
    ? ['代理設定無效', '為避免繞過代理直接連網，Claude 沒有啟動。請在 LiteLoaderCC 的「進階」中重新設定代理。']
    : ['代理设置无效', '为避免绕过代理直接联网，Claude 没有启动。请在 LiteLoaderCC 的“高级”中重新设置代理。'];
}

module.exports = { applyProxy, errorText, parseProxy };
