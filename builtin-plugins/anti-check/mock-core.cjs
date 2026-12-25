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

module.exports = { readConfig, resolveAsk, wrapAsk };
