'use strict';
// Worker-side mock resolver. Kept free of Electron APIs so it can be tested in Node.
const fs = require('node:fs');
const catalog = require('./catalog.cjs');

function readConfig(file) {
  try {
    const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    const data = JSON.parse(text);
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

/** Return { matched, value } for the first raw rule or catalog item that applies. */
function resolveAsk(config, e, t) {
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
  const rules = config.rules && typeof config.rules === 'object' ? config.rules : {};
  for (const item of catalog.ITEMS) {
    if (item.layer !== 'inner') continue;
    const hit = typeof item.matches === 'function' ? item.matches(e, t) : e === item.query;
    if (!hit) continue;
    const rule = catalog.normalizeRule(rules[item.id]);
    if (rule.mode === 'pass') continue;
    try {
      return { matched: true, value: catalog.resolveItemValue(item, rule, e), via: item.id };
    } catch (err) {
      return { matched: false, error: err };
    }
  }
  return null;
}

/**
 * Wrap an `umberFinchAsk(key, query, arg)` implementation. The config file is
 * re-read when its mtime changes, so settings take effect without restarting.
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
    try {
      const config = currentConfig();
      const result = resolveAsk(config, e, t);
      if (result) {
        if (result.error) log('mock rule failed for ' + String(e).slice(0, 100) + ': ' + result.error.message);
        else return result.value;
      }
    } catch (err) {
      log('mock error: ' + (err && err.message ? err.message : String(err)));
    }
    return originalAsk.call(this, key, e, t);
  };
}

module.exports = { readConfig, resolveAsk, wrapAsk };
