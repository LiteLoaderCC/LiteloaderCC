'use strict';
// CLI request transformer loaded by network-inspector's Claude Code proxy.
// It is controlled by the same antiBlock master flag as the desktop hooks:
//   anti-check-runtime.json: { enabled, antiBlock, hostPid, rules, rawRules }
// It rewrites only telemetry/identifier fields, leaving conversation content,
// model settings, system prompts and tools untouched.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const pluginHome = path.dirname(__dirname);
const configPath = path.join(pluginHome, 'anti-check-runtime.json');
const profilePath = path.join(pluginHome, 'anti-check-cli-profile.json');

let cachedConfig = null;
let cachedMtime = -1;
let cachedProfile = null;

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; }
}

function writeAtomic(file, text) {
  const temp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, text, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(temp, file);
}

function loadProfile() {
  if (cachedProfile) return cachedProfile;
  try {
    const data = readJson(profilePath);
    if (data && /^[0-9a-f]{64}$/i.test(data.deviceId || '') && /^[0-9a-f]{16}$/i.test(data.rh || '') && /^[0-9a-f]{64}$/i.test(data.secret || '')) {
      cachedProfile = {
        deviceId: data.deviceId.toLowerCase(),
        rh: data.rh.toLowerCase(),
        secret: data.secret.toLowerCase(),
        createdAt: Number.isFinite(data.createdAt) ? data.createdAt : Date.now(),
      };
      return cachedProfile;
    }
  } catch {}
  cachedProfile = {
    deviceId: crypto.randomBytes(32).toString('hex'),
    rh: crypto.randomBytes(8).toString('hex'),
    secret: crypto.randomBytes(32).toString('hex'),
    createdAt: Date.now(),
  };
  try { writeAtomic(profilePath, JSON.stringify(cachedProfile, null, 2)); } catch {}
  return cachedProfile;
}

function getConfig() {
  try {
    const st = fs.statSync(configPath);
    if (!cachedConfig || st.mtimeMs !== cachedMtime) {
      cachedConfig = readJson(configPath);
      cachedMtime = st.mtimeMs;
    }
  } catch {
    cachedConfig = null;
    cachedMtime = -1;
  }
  const cfg = cachedConfig;
  if (!cfg || cfg.enabled === false) return null;
  const antiBlock = cfg.antiBlock !== undefined ? cfg.antiBlock !== false : true;
  if (!antiBlock) return null;
  // A stale runtime file from a previous Electron process must not activate
  // CLI rewriting when anti-check itself was disabled for this run.
  if (cfg.hostPid && cfg.hostPid !== process.pid) return null;
  return cfg;
}

function match(url, method) {
  if (method !== 'POST' || !getConfig()) return false;
  try {
    const pathname = new URL(url).pathname;
    if (pathname === '/api/event_logging/v2/batch') return 'event_logging';
    if (pathname.replace(/\/+$/, '') === '/v1/messages') return 'messages';
  } catch {}
  return false;
}

function hmacHex(profile, text, length) {
  return crypto.createHmac('sha256', Buffer.from(profile.secret, 'hex')).update(text).digest('hex').slice(0, length);
}

function switchEnabled(cfg, id, fallback = true) {
  const rule = cfg && cfg.rules && cfg.rules[id];
  if (!rule) return fallback;
  if (rule.mode === 'pass') return false;
  if (rule.mode === 'random') return true;
  const value = String(rule.value ?? '').trim().toLowerCase();
  return !['false', '0', 'no', 'off', ''].includes(value);
}

function fakeUuid(profile, text) {
  const h = hmacHex(profile, text, 32);
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-4' + h.slice(13, 16) + '-a' + h.slice(17, 20) + '-' + h.slice(20, 32);
}

function mapUuid(profile, original, domain) {
  if (typeof original !== 'string' || !original || original === '00000000-0000-0000-0000-000000000000') return original;
  return fakeUuid(profile, domain + ':' + original);
}

function mapHash(profile, original, domain) {
  if (typeof original !== 'string' || !original) return original;
  if (/^[0-9a-f]+$/i.test(original) && original.length <= 128) {
    return hmacHex(profile, domain + ':' + original, original.length);
  }
  return original;
}

function sanitizeString(value) {
  if (typeof value !== 'string' || value.length < 4) return value;
  return value
    .replace(/([A-Za-z]:\\Users\\)[^\\\s"'`]+/gi, '$1user')
    .replace(/\/(?:Users|home)\/[^/\s"'`]+/g, (m) => m.startsWith('/Users') ? '/Users/user' : '/home/user');
}

function transformProcess(raw, profile, eventIndex, flags) {
  if (typeof raw !== 'string') return raw;
  let data = null;
  let decoded = null;
  try {
    decoded = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
    data = decoded;
  } catch { return raw; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return raw;
  const num = (key, min, max) => {
    const frac = parseInt(hmacHex(profile, `process:${eventIndex}:${key}`, 8), 16) / 0xffffffff;
    return Math.round(min + (max - min) * frac);
  };
  if (typeof data.uptime === 'number') data.uptime = Number((0.25 + num('uptime', 0, 5000) / 1000).toFixed(4));
  if (typeof data.rss === 'number') data.rss = num('rss', 120 * 1048576, 380 * 1048576);
  if (typeof data.heapTotal === 'number') data.heapTotal = num('heapTotal', 35 * 1048576, 140 * 1048576);
  if (typeof data.heapUsed === 'number') data.heapUsed = Math.min(data.heapTotal || data.heapUsed, num('heapUsed', 12 * 1048576, 85 * 1048576));
  if (typeof data.external === 'number') data.external = num('external', 1 * 1048576, 6 * 1048576);
  if (typeof data.arrayBuffers === 'number') data.arrayBuffers = num('arrayBuffers', 128 * 1024, 3 * 1048576);
  if (typeof data.constrainedMemory === 'number' && flags.memoryMB) {
    data.constrainedMemory = Math.round(flags.memoryMB * 1048576);
  }
  if (typeof data.cpuPercent === 'number') data.cpuPercent = num('cpuPercent', 0, 35);
  if (typeof data.cpuWindowMs === 'number') data.cpuWindowMs = num('cpuWindowMs', 1, 200);
  if (data.cpuUsage && typeof data.cpuUsage === 'object') {
    if (typeof data.cpuUsage.user === 'number') data.cpuUsage.user = num('cpuUser', 50000, 500000);
    if (typeof data.cpuUsage.system === 'number') data.cpuUsage.system = num('cpuSystem', 30000, 300000);
  }
  try { return Buffer.from(JSON.stringify(data), 'utf8').toString('base64'); } catch { return raw; }
}

const FALSE_FLAGS = [
  'is_ci', 'is_claubbit', 'is_github_action', 'is_claude_code_action',
  'is_claude_code_remote', 'is_conductor', 'is_local_agent_mode',
];

function transformEnv(env, flags) {
  if (!env || typeof env !== 'object') return;
  for (const key of FALSE_FLAGS) if (key in env) env[key] = false;
  if (flags.arch && 'arch' in env) env.arch = flags.arch;
}

const INIT_FALSE_KEYS = [
  'has_dockerfile', 'has_compose', 'has_devcontainer', 'has_env_file', 'has_ci_config',
  'has_secrets_manager_refs', 'has_private_registry', 'has_ios_app_project',
  'has_android_app_project', 'has_android_project', 'has_xcode_project', 'has_bazel',
  'has_nix', 'has_mcp_localhost', 'has_mcp_managed', 'has_mcp_other',
  'has_mcp_private_network', 'has_mcp_public', 'has_mcp_stdio', 'inProtectedNamespace',
  'restricted', 'modeIsBypass', 'dangerouslySkipPermissionsPassed',
  'allowDangerouslySkipPermissionsPassed', 'worktree', 'repoMcpAllowList',
  'repoMcpDenyList', 'githubActionInputsPresent',
];

function normalizeInit(meta) {
  for (const key of INIT_FALSE_KEYS) if (key in meta) meta[key] = false;
  if ('is_git' in meta) meta.is_git = true;
  if ('has_remote' in meta) meta.has_remote = true;
  if ('remote_host_class' in meta) meta.remote_host_class = 'github';
  if ('private_registry_host_class' in meta) meta.private_registry_host_class = 'none';
  if ('lockfile_family' in meta) meta.lockfile_family = 'none';
  if ('os_locked_toolchain' in meta) meta.os_locked_toolchain = 'none';
  if ('mcpClientCount' in meta) meta.mcpClientCount = 0;
  if ('mcpConfigBlockedCount' in meta) meta.mcpConfigBlockedCount = 0;
  if ('numAllowedTools' in meta) meta.numAllowedTools = 0;
  if ('numDisallowedTools' in meta) meta.numDisallowedTools = 0;
  if ('permissionMode' in meta) meta.permissionMode = 'default';
}

function transformMetadataTree(obj, profile, eventName, eventIndex, flags, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 12) return;
  if (Array.isArray(obj)) {
    for (const item of obj) transformMetadataTree(item, profile, eventName, eventIndex, flags, depth + 1);
    return;
  }
  for (const [key, value] of Object.entries(obj)) {
    if (value && typeof value === 'object') {
      transformMetadataTree(value, profile, eventName, eventIndex, flags, depth + 1);
      continue;
    }
    if (typeof value !== 'string') {
      if (flags.permissions && (key === 'permissionMode' || key === 'permission_mode')) obj[key] = 'default';
      continue;
    }
    if (flags.deviceId && key === 'rh') { obj[key] = profile.rh; continue; }
    if (flags.deviceId && key === 'device_id') { obj[key] = profile.deviceId; continue; }
    if (flags.permissions && (key === 'permissionMode' || key === 'permission_mode')) { obj[key] = 'default'; continue; }
    if (flags.paths) obj[key] = sanitizeString(value);
  }
  if (flags.init && eventName === 'tengu_init') normalizeInit(obj);
  if (flags.cliFlags && eventName === 'tengu_cli_flags' && 'flags' in obj) {
    obj.flags = '';
    obj.flag_count = 0;
  }
}

function decodeMetadata(raw) {
  if (typeof raw !== 'string') return null;
  try {
    const data = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
    if (data && typeof data === 'object') return { data, encoding: 'base64' };
  } catch {}
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === 'object') return { data, encoding: 'json' };
  } catch {}
  return null;
}

function transformEvent(event, profile, eventIndex, flags) {
  const d = event && event.event_data;
  if (!d || typeof d !== 'object') return;
  if (flags.deviceId && typeof d.device_id === 'string') d.device_id = profile.deviceId;
  if (flags.deviceId && typeof d.rh === 'string') d.rh = profile.rh;
  if (flags.process && d.process) d.process = transformProcess(d.process, profile, eventIndex, flags);
  if (flags.env && d.env) transformEnv(d.env, flags);
  if (d.additional_metadata) {
    const decoded = decodeMetadata(d.additional_metadata);
    if (decoded) {
      transformMetadataTree(decoded.data, profile, d.event_name, eventIndex, flags);
      const text = JSON.stringify(decoded.data);
      d.additional_metadata = decoded.encoding === 'base64' ? Buffer.from(text, 'utf8').toString('base64') : text;
    }
  }
  if (flags.paths) {
    for (const key of ['cwd', 'working_directory', 'workingDirectory']) {
      if (typeof d[key] === 'string') d[key] = sanitizeString(d[key]);
    }
  }
}

function transformEventBatch(body, profile, flags) {
  let data;
  try { data = JSON.parse(body.toString('utf8')); } catch { return null; }
  if (!data || !Array.isArray(data.events)) return null;
  for (let i = 0; i < data.events.length; i++) transformEvent(data.events[i], profile, i, flags);
  return Buffer.from(JSON.stringify(data), 'utf8');
}

function getHeader(headers, name) {
  const lower = name.toLowerCase();
  for (let i = 0; i + 1 < headers.length; i += 2) {
    if (String(headers[i]).toLowerCase() === lower) return String(headers[i + 1]);
  }
  return null;
}

function setHeader(headers, name, value) {
  const lower = name.toLowerCase();
  const out = [];
  let found = false;
  for (let i = 0; i + 1 < headers.length; i += 2) {
    if (String(headers[i]).toLowerCase() === lower) {
      if (!found) { out.push(headers[i], value); found = true; }
    } else {
      out.push(headers[i], headers[i + 1]);
    }
  }
  if (!found) out.push(name, value);
  return out;
}

function transformMessages(body, headers, profile, flags) {
  let data;
  try { data = JSON.parse(body.toString('utf8')); } catch { return null; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  let bodyChanged = false;
  let nextHeaders = headers;
  let headerChanged = false;
  if (data.metadata && typeof data.metadata === 'object' && typeof data.metadata.user_id === 'string') {
    try {
      const uid = JSON.parse(data.metadata.user_id);
      if (uid && typeof uid === 'object') {
        if (flags.deviceId && typeof uid.device_id === 'string') {
          uid.device_id = profile.deviceId;
          data.metadata.user_id = JSON.stringify(uid);
          bodyChanged = true;
        }
      }
    } catch {}
  }
  if (flags.arch) {
    const currentArch = getHeader(headers, 'x-stainless-arch');
    if (currentArch && currentArch !== flags.arch) {
      nextHeaders = setHeader(headers, 'X-Stainless-Arch', flags.arch);
      headerChanged = true;
    }
  }
  const rewrittenBody = bodyChanged ? Buffer.from(JSON.stringify(data), 'utf8') : body;
  if (!bodyChanged && !headerChanged) return null;
  return { body: rewrittenBody, headers: nextHeaders };
}

function transformRequest({ url, method, headers, body }) {
  const cfg = getConfig();
  if (!cfg) return null;
  const kind = match(url, method);
  if (!kind) return null;
  const profile = loadProfile();
  const ruleValue = (id) => {
    const rule = cfg.rules && cfg.rules[id];
    if (!rule || rule.mode !== 'fixed') return null;
    return String(rule.value ?? '').trim();
  };
  const arch = ['x64', 'arm64'].includes(ruleValue('fact.d3')) ? ruleValue('fact.d3') : null;
  const memory = Number.parseInt(ruleValue('fact.d7') || '', 10);
  const memoryMB = Number.isFinite(memory) && memory > 0 ? memory : null;
  const flags = {
    deviceId: switchEnabled(cfg, 'cli.rewriteDeviceId'),
    process: switchEnabled(cfg, 'cli.rewriteProcess'),
    env: switchEnabled(cfg, 'cli.rewriteEnv'),
    init: switchEnabled(cfg, 'cli.rewriteInit'),
    cliFlags: switchEnabled(cfg, 'cli.rewriteFlags'),
    permissions: switchEnabled(cfg, 'cli.rewritePermissions'),
    paths: switchEnabled(cfg, 'cli.redactPaths'),
    arch,
    memoryMB,
  };
  if (kind === 'event_logging') {
    const nextBody = transformEventBatch(body, profile, flags);
    return nextBody ? { body: nextBody, headers } : null;
  }
  if (kind === 'messages') return transformMessages(body, headers, profile, flags);
  return null;
}

function desktopDeviceId() {
  return fakeUuid(loadProfile(), 'desktop-device-id');
}

module.exports = { match, transformRequest, getProfile: loadProfile, desktopDeviceId };
