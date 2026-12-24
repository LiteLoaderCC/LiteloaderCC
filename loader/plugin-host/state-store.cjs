'use strict';
/**
 * What the user chose for the plugins, kept in one JSON file:
 *   { "disabled": ["<id>"], "settings": { "<id>": { ... } } }
 */
const fs = require('fs');

const MAX_SETTINGS_BYTES = 64 * 1024; // per plugin

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

class StateStore {
  constructor(file, log) {
    this.file = file;
    this.log = log;
    this.disabled = new Set();
    this.settings = new Map(); // plugin id -> plain object
  }

  /** A missing or damaged file means defaults; a damaged one is kept as *.bad. */
  load() {
    let text;
    try {
      text = fs.readFileSync(this.file, 'utf8').replace(/^\uFEFF/, '');
    } catch (e) {
      if (e.code !== 'ENOENT') this.log(`cannot read ${this.file}: ${e.message}`);
      return;
    }
    try {
      const data = JSON.parse(text);
      if (!isObject(data)) throw new Error('expected an object');
      if (Array.isArray(data.disabled)) this.disabled = new Set(data.disabled);
      if (isObject(data.settings)) {
        this.settings = new Map(Object.entries(data.settings).filter(([, value]) => isObject(value)));
      }
    } catch (e) {
      this.log(`ignoring damaged ${this.file}: ${e.message}`);
      try { fs.copyFileSync(this.file, this.file + '.bad'); } catch { /* only a courtesy */ }
    }
  }

  /** Write the new state first, so that memory never gets ahead of the file. */
  save(disabled, settings) {
    const data = { disabled: [...disabled].sort(), settings: Object.fromEntries(settings) };
    const temp = this.file + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', 'utf8');
    fs.renameSync(temp, this.file); // never leaves a half-written file
    this.disabled = disabled;
    this.settings = settings;
  }

  isDisabled(id) {
    return this.disabled.has(id);
  }

  setDisabled(id, disabled) {
    const next = new Set(this.disabled);
    if (disabled) next.add(id);
    else next.delete(id);
    this.save(next, this.settings);
  }

  /** A copy, so that callers cannot change the stored values. */
  getSettings(id) {
    return structuredClone(this.settings.get(id) || {});
  }

  /** Merge top-level keys; a key set to undefined is removed. Returns the result. */
  setSettings(id, patch) {
    if (!isObject(patch)) throw new TypeError('settings must be an object');
    const text = JSON.stringify({ ...this.settings.get(id), ...patch });
    if (Buffer.byteLength(text) > MAX_SETTINGS_BYTES) throw new Error('settings are too large');
    this.save(this.disabled, new Map(this.settings).set(id, JSON.parse(text)));
    return this.getSettings(id);
  }
}

module.exports = { StateStore };
