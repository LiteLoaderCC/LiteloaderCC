'use strict';
// Claude Code's privacy switches. Claude Code only reads them as environment
// variables, which its settings.json can hold. The file is the user's: it holds
// their keys too, so only these variables are changed and nothing from it is
// logged. A file that cannot be understood is left alone.

const fs = require('fs');
const os = require('os');
const path = require('path');

const SWITCHES = {
  traffic: ['CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC'], // includes the ones below
  telemetry: ['DISABLE_TELEMETRY', 'DO_NOT_TRACK'], // the same thing under two names
  errors: ['DISABLE_ERROR_REPORTING'],
  survey: ['CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY'],
  feedback: ['DISABLE_FEEDBACK_COMMAND'],
};
// Claude Code takes any value of these but an empty one as on, even "0".
const ON_WITH_ANY_VALUE = new Set([
  'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC', 'DISABLE_TELEMETRY', 'DISABLE_ERROR_REPORTING',
]);

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function isOn(env, variable) {
  const value = String(env[variable] ?? '');
  return ON_WITH_ANY_VALUE.has(variable) ? value !== '' : /^(1|true|yes|on)$/i.test(value);
}

function settingsFile() {
  return path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'settings.json');
}

function read(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return { text: '', data: {} };
  }
  let data;
  try {
    data = text.trim() ? JSON.parse(text.replace(/^\uFEFF/, '')) : {};
  } catch { // its message quotes the file
    throw new Error('settings.json is not valid JSON');
  }
  if (!isObject(data) || (data.env !== undefined && !isObject(data.env))) {
    throw new Error('settings.json has an unexpected format');
  }
  return { text, data };
}

/** Write the file in one step, in the style it had. */
function write(file, { text, data }) {
  const indent = /^([ \t]+)"/m.exec(text)?.[1] ?? '  ';
  let next = JSON.stringify(data, null, indent) + (!text || text.endsWith('\n') ? '\n' : '');
  if (text.includes('\r\n')) next = next.replaceAll('\n', '\r\n');
  if (text.startsWith('\uFEFF')) next = '\uFEFF' + next;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const target = text ? fs.realpathSync(file) : file; // keeps a link to the file
  const temp = `${target}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temp, next, { mode: text ? fs.statSync(target).mode & 0o777 : 0o600 });
    fs.renameSync(temp, target);
  } catch (e) {
    fs.rmSync(temp, { force: true });
    throw e;
  }
}

/** Which switches are on, by name. */
function getSwitches(file = settingsFile()) {
  const { env = {} } = read(file).data;
  return Object.fromEntries(Object.entries(SWITCHES).map(([name, variables]) => (
    [name, variables.some((variable) => isOn(env, variable))])));
}

function setSwitch(name, on, file = settingsFile()) {
  if (!Object.hasOwn(SWITCHES, name)) throw new Error('unknown switch');
  const current = read(file);
  const env = { ...current.data.env };
  const changed = SWITCHES[name].filter((variable) => isOn(env, variable) !== on);
  if (changed.length === 0) return;
  for (const variable of changed) {
    if (on) env[variable] = '1';
    else delete env[variable];
  }
  if (Object.keys(env).length > 0) current.data.env = env;
  else delete current.data.env;
  write(file, current);
}

/** Turn on what the user has not decided on. Returns the variables that were added. */
function applyDefaults(file = settingsFile()) {
  const current = read(file);
  const env = { ...current.data.env };
  const added = Object.values(SWITCHES)
    .filter((variables) => !variables.some((variable) => Object.hasOwn(env, variable))).flat();
  if (added.length === 0) return added;
  for (const variable of added) env[variable] = '1';
  current.data.env = env;
  write(file, current);
  return added;
}

module.exports = { applyDefaults, getSwitches, setSwitch, settingsFile };
