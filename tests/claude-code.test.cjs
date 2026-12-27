'use strict';
// node --test tests/*.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { applyDefaults, getSwitches, setSwitch } = require('../builtin-plugins/liteloader-home/claude-code.cjs');

const TELEMETRY = 'DISABLE_TELEMETRY';
const TRAFFIC = 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC';
const ALL = [TRAFFIC, TELEMETRY, 'DO_NOT_TRACK', 'DISABLE_ERROR_REPORTING',
  'CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY', 'DISABLE_FEEDBACK_COMMAND'];
const NAMES = ['traffic', 'telemetry', 'errors', 'survey', 'feedback'];
const every = (on) => Object.fromEntries(NAMES.map((name) => [name, on]));

function settings(t, text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'llcc-claude-code-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, '.claude', 'settings.json');
  if (text !== undefined) {
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, text);
  }
  return { file, text: () => fs.readFileSync(file, 'utf8'), names: () => fs.readdirSync(path.dirname(file)) };
}

test('creates the file with every switch on', (t) => {
  const s = settings(t);
  assert.deepEqual(getSwitches(s.file), every(false));
  assert.equal(fs.existsSync(s.file), false);
  assert.deepEqual(applyDefaults(s.file), ALL);
  assert.deepEqual(JSON.parse(s.text()), { env: Object.fromEntries(ALL.map((name) => [name, '1'])) });
  assert.deepEqual(getSwitches(s.file), every(true));
  assert.deepEqual(s.names(), ['settings.json']);
});

test('changes nothing else, and switching off restores the file', (t) => {
  for (const original of [
    '{\n  "model": "opus",\n  "env": {\n    "ANTHROPIC_AUTH_TOKEN": "secret"\n  },\n  "hooks": {}\n}\n',
    '{\r\n\t"env": {\r\n\t\t"ANTHROPIC_AUTH_TOKEN": "secret"\r\n\t}\r\n}',
    '\uFEFF{\n    "permissions": {\n        "allow": [\n            "Bash(ls)"\n        ]\n    }\n}\n',
  ]) {
    const s = settings(t, original);
    applyDefaults(s.file);
    assert.notEqual(s.text(), original);
    setSwitch('telemetry', false, s.file);
    assert.deepEqual(getSwitches(s.file), { ...every(true), telemetry: false });
    for (const name of NAMES) setSwitch(name, false, s.file);
    assert.equal(s.text(), original);
  }
});

test('the defaults respect what the user has set', (t) => {
  const s = settings(t, JSON.stringify({ env: {
    [TELEMETRY]: '', [TRAFFIC]: '0', DISABLE_FEEDBACK_COMMAND: '0', DISABLE_ERROR_REPORTING: 'false',
  } }));
  assert.deepEqual(applyDefaults(s.file), ['CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY']);
  assert.deepEqual(applyDefaults(s.file), []);
  // "0" only means off to some of them.
  assert.deepEqual(getSwitches(s.file),
    { traffic: true, telemetry: false, errors: true, survey: true, feedback: false });
  setSwitch('telemetry', true, s.file);
  assert.equal(JSON.parse(s.text()).env[TELEMETRY], '1');
});

test('leaves a file it cannot read alone, without quoting it', (t) => {
  for (const text of ['{ "env": { "ANTHROPIC_AUTH_TOKEN": "secret", } }', '[]', '{"env":["secret"]}']) {
    const s = settings(t, text);
    for (const run of [() => applyDefaults(s.file), () => getSwitches(s.file), () => setSwitch('traffic', true, s.file)]) {
      assert.throws(run, (e) => /settings\.json/.test(e.message) && !e.message.includes('secret'));
    }
    assert.equal(s.text(), text);
  }
  assert.throws(() => setSwitch('toString', true, settings(t).file), /unknown switch/);
});
