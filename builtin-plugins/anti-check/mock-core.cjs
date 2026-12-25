'use strict';
// Worker-side mock resolver. Kept free of Electron APIs so it can be tested in Node.
const fs = require('node:fs');
const catalog = require('./catalog.cjs');

function readJson(file) {
  try {
    const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    const data = JSON.parse(text);
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

function readConfig(file) {
  return readJson(file);
}

function findRawRule(config, e) {
  if (!config || config.enabled === false) return null;
  const rawRules = Array.isArray(config.rawRules) ? config.rawRules : [];
  for (const raw of rawRules) {
    if (!catalog.matchesRawRule(raw, e)) continue;
    try {
      return { matched: true, value: catalog.encodeRawRule(raw), via: 'raw:' + raw.match };
    } catch (err) {
      return { matched: false, error: err };
    }
  }
  return null;
}

/** Return { matched, value } for the first raw rule or active catalog rule. */
function resolveAsk(config, e, t) {
  if (!config || config.enabled === false) return null;
  const raw = findRawRule(config, e);
  if (raw) return raw;
  const item = catalog.findInnerItem(e, t);
  if (!item) return null;
  const rules = config.rules && typeof config.rules === 'object' ? config.rules : {};
  const rule = catalog.normalizeRule(rules[item.id]);
  if (rule.mode === 'pass') return null;
  try {
    return { matched: true, value: catalog.resolveItemValue(item, rule, e), via: item.id };
  } catch (err) {
    return { matched: false, error: err };
  }
}

function recordObserved(configPath, item, result, log) {
  try {
    const text = catalog.valueFromAsk(item, result);
    if (text === undefined) return;
    const file = configPath + '.observed-inner.json';
    const data = readJson(file) || {};
    const previous = data[item.id];
    if (item.id === 'inner.vmPresence' && previous && previous.value === 'true' && text === 'false') {
      // One present service key is enough to mark the VM feature as present.
    } else {
      data[item.id] = { value: text, at: Date.now() };
    }
    const temp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(data), 'utf8');
    fs.renameSync(temp, file);
  } catch (err) {
    log('observation write failed: ' + (err && err.message ? err.message : String(err)));
  }
}

function recordObservedGiven(configPath, given, log) {
  try {
    const file = configPath + '.observed-given.json';
    const data = readJson(file) || {};
    let changed = false;
    for (const item of catalog.ITEMS) {
      if (item.layer !== 'given' || !item.givenKey || item.givenKey.startsWith('__')) continue;
      const key = item.givenKey;
      if ((key === 'd129' || key === 'k') && given.d129 === undefined) continue;
      if (!Object.prototype.hasOwnProperty.call(given, key)) continue;
      const value = given[key];
      if (value === undefined || value === null) continue;
      data[item.id] = { value: typeof value === 'boolean' ? (value ? 'true' : 'false') : String(value), at: Date.now() };
      changed = true;
    }
    if (!changed) return;
    const temp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(data), 'utf8');
    fs.renameSync(temp, file);
  } catch (err) {
    log('given observation write failed: ' + (err && err.message ? err.message : String(err)));
  }
}

/**
 * Called by worker-hook on every task message before the original worker
 * handles it. Records the original given object, then replaces selected given
 * keys while leaving the task message and first-response v list intact.
 */
function applyGivenToTask(data, configPath, log = () => {}) {
  try {
    if (!data || typeof data !== 'object' || data.task !== 'umberFinch') return data;
    const given = data.params && data.params.app && data.params.app.given;
    if (!given || typeof given !== 'object') return data;
    recordObservedGiven(configPath, given, log);
    let config = null;
    try { config = readConfig(configPath); } catch {}
    if (!config || config.enabled === false) return data;
    const rules = config.rules && typeof config.rules === 'object' ? config.rules : {};
    const d129Requested = given.d129 !== undefined;
    for (const item of catalog.ITEMS) {
      if (item.layer !== 'given' || !item.givenKey || item.givenKey.startsWith('__')) continue;
      const key = item.givenKey;
      if (key === 'd129' || key === 'k') {
        if (!d129Requested) continue;
      } else if (!Object.prototype.hasOwnProperty.call(given, key)) {
        continue;
      }
      if (key === 'b' && typeof given.b !== 'string') continue;
      const rule = catalog.normalizeRule(rules[item.id]);
      if (rule.mode === 'pass') continue;
      const value = catalog.resolveGivenValue(item, rule);
      if (value === undefined) continue;
      given[key] = value;
    }
  } catch (err) {
    log('given hook error: ' + (err && err.message ? err.message : String(err)));
  }
  return data;
}

/**
 * Wrap an `umberFinchAsk(key, query, arg)` implementation. The config file is
 * re-read when its mtime changes, so settings take effect without restarting.
 * When a query passes through, the real answer is also recorded for the UI's
 * "original value" display.
 */
function wrapAsk(originalAsk, configPath, log = () => {}) {
  if (typeof originalAsk !== 'function') throw new TypeError('originalAsk must be a function');
  let cached = null;
  let mtime = -1;
  function currentConfig() {
    try {
      const st = fs.statSync(configPath);
      if (!cached || st.mtimeMs !== mtime) {
        cached = readConfig(configPath);
        mtime = st.mtimeMs;
      }
    } catch {
      cached = null;
      mtime = -1;
    }
    return cached;
  }
  return function mockedUmberFinchAsk(key, e, t) {
    let config = null;
    let item = null;
    let rule = { mode: 'pass', value: '' };
    try {
      config = currentConfig();
      const raw = findRawRule(config, e);
      if (raw) {
        if (raw.error) log('raw rule failed for ' + String(e).slice(0, 100) + ': ' + raw.error.message);
        else return raw.value;
      }
      item = catalog.findInnerItem(e, t);
      if (item && config && config.enabled !== false) {
        const rules = config.rules && typeof config.rules === 'object' ? config.rules : {};
        rule = catalog.normalizeRule(rules[item.id]);
        if (rule.mode !== 'pass') return catalog.resolveItemValue(item, rule, e);
      }
    } catch (err) {
      log('mock error: ' + (err && err.message ? err.message : String(err)));
    }
    const original = originalAsk.call(this, key, e, t);
    if (item && rule.mode === 'pass') recordObserved(configPath, item, original, log);
    return original;
  };
}

module.exports = { readConfig, resolveAsk, wrapAsk, applyGivenToTask };
