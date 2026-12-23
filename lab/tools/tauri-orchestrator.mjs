// Minimal read-only subagent orchestrator for the local CTF recon modules.
// Talks to the OpenAI/Anthropic-compatible proxy and exposes only list_dir / read_file / grep / finish.
import fs from 'node:fs';
import path from 'node:path';
const { jobs } = await import(process.env.JOBS_FILE || './jobs.mjs');

const API = 'http://llm.mcyyy.com:8080/v1/messages';
const KEY = process.env.OPUS_API_KEY || '';
const MODEL = 'claude-opus-5-6';
const WORK = 'W:/data/GithubProjects/LiteloaderCC/lab';
const REPORTS = path.join(WORK, 'reports');
const LOGS = path.join(WORK, 'logs');
fs.mkdirSync(REPORTS, { recursive: true });
fs.mkdirSync(LOGS, { recursive: true });

const ROOTS = [
  path.resolve('W:/data/GithubProjects/LiteloaderCC'),
  path.resolve('C:/Users/Administrator/AppData/Local/Claude-Data'),
  path.resolve('C:/Users/Administrator/AppData/Local/Claude'),
  path.resolve('C:/Users/Administrator/AppData/Local/Packages/Claude_pzs8sxrjxfjjc'),
];
const WRITE_ROOTS = [
  path.resolve('W:/data/GithubProjects/LiteloaderCC/installer'),
  path.resolve('W:/data/GithubProjects/LiteloaderCC/installer'),
];
function resolveWritable(p) {
  if (typeof p !== 'string' || !p.trim()) throw new Error('path required');
  const abs = path.resolve(p.replaceAll('/', path.sep));
  const low = abs.toLowerCase();
  const ok = WRITE_ROOTS.some(r => low === r.toLowerCase() || low.startsWith(r.toLowerCase() + path.sep));
  if (!ok) throw new Error('write path outside allowed build dirs: ' + p);
  return abs;
}
function writeFile(args) {
  const file = resolveWritable(args.path);
  if (typeof args.content !== 'string') throw new Error('content string required');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, args.content, 'utf8');
  return 'WROTE ' + args.path + ' (' + Buffer.byteLength(args.content, 'utf8') + ' bytes, ' + args.content.split('\n').length + ' lines)';
}
function resolveAllowed(p) {
  if (typeof p !== 'string' || !p.trim()) throw new Error('path required');
  const abs = path.resolve(p.replaceAll('/', path.sep));
  const low = abs.toLowerCase();
  const ok = ROOTS.some(r => low === r.toLowerCase() || low.startsWith(r.toLowerCase() + path.sep));
  if (!ok) throw new Error('path outside allowlist: ' + p);
  return abs;
}

function listDir(args) {
  const root = resolveAllowed(args.path);
  const maxDepth = Math.min(Math.max(args.depth ?? 1, 1), 3);
  const out = [];
  let count = 0;
  (function walk(dir, depth) {
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { out.push('ERR ' + e.code + ' ' + dir); return; }
    ents.sort((a, b) => (Number(b.isDirectory()) - Number(a.isDirectory())) || a.name.localeCompare(b.name));
    for (const e of ents) {
      if (count > 700) return;
      const full = path.join(dir, e.name);
      const rel = path.relative(root, full) || '.';
      if (e.isDirectory()) {
        out.push('d ' + rel + '/');
        count++;
        if (depth < maxDepth) walk(full, depth + 1);
      } else {
        let size = 0; try { size = fs.statSync(full).size; } catch {}
        out.push('f ' + size + '\t' + rel);
        count++;
      }
    }
  })(root, 1);
  if (count > 700) out.push('... truncated at 700 entries');
  return out.join('\n') || '(empty)';
}

function readFile(args) {
  const file = resolveAllowed(args.path);
  const st = fs.statSync(file);
  if (st.isDirectory()) throw new Error('is a directory: ' + args.path);
  if (st.size > 25 * 1024 * 1024) throw new Error('file too large: ' + st.size);
  const buf = fs.readFileSync(file);
  if (buf.subarray(0, 8192).includes(0)) return '[binary file, size ' + st.size + ']';
  const text = buf.toString('utf8');
  const lines = text.split(/\r?\n/);
  const start = Math.max(1, args.start_line ?? 1);
  const maxLines = Math.min(Math.max(args.max_lines ?? 120, 1), 400);
  const out = [];
  let chars = 0;
  for (let i = start - 1; i < lines.length && out.length < maxLines; i++) {
    let l = lines[i];
    if (l.length > 2400) l = l.slice(0, 2400) + ' …[line truncated]';
    out.push((i + 1) + ': ' + l);
    chars += l.length + 8;
    if (chars > 45000) { out.push('…[byte budget reached]'); break; }
  }
  return 'FILE ' + args.path + ' total_lines=' + lines.length + '\n' + out.join('\n');
}

function makeMatcher(include) {
  if (!include) return () => true;
  const pats = String(include).split(',').map(s => s.trim()).filter(Boolean);
  return (name) => pats.some(g => {
    const re = new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*').replaceAll('?', '.') + '$', 'i');
    return re.test(name);
  });
}

function grep(args) {
  const root = resolveAllowed(args.path);
  const maxResults = Math.min(Math.max(args.max_results ?? 80, 1), 250);
  let re;
  try { re = new RegExp(args.pattern, args.ignore_case ? 'i' : ''); } catch (e) { throw new Error('bad regex: ' + e.message); }
  const matchName = makeMatcher(args.include);
  const hits = [];
  let scanned = 0, skippedBig = 0, truncated = false;
  const st = fs.statSync(root);
  const files = [];
  if (st.isFile()) files.push(root);
  else (function walk(dir) {
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (truncated) return;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== '.git') walk(full); }
      else if (e.isFile() && matchName(e.name)) files.push(full);
    }
  })(root);
  for (const f of files) {
    if (hits.length >= maxResults) { truncated = true; break; }
    let s; try { s = fs.statSync(f); } catch { continue; }
    if (s.size > 12 * 1024 * 1024) { skippedBig++; continue; }
    let buf; try { buf = fs.readFileSync(f); } catch { continue; }
    if (buf.subarray(0, 4096).includes(0)) continue;
    scanned++;
    const lines = buf.toString('utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!re.test(line)) continue;
      const m = re.exec(line);
      let snip;
      if (line.length <= 420) snip = line.trim();
      else { const c = m.index; snip = line.slice(Math.max(0, c - 160), c + 260).trim(); }
      hits.push(path.relative(root, f).replaceAll(path.sep, '/') + ':' + (i + 1) + ': ' + snip);
      if (hits.length >= maxResults) { truncated = true; break; }
    }
  }
  return 'scanned_files=' + scanned + ' skipped_big=' + skippedBig + ' hits=' + hits.length + (truncated ? ' (truncated)' : '') + '\n' + hits.join('\n');
}

const TOOL_SCHEMAS = [
  { name: 'list_dir', description: 'List a directory tree (max depth 3, max ~700 entries). Directories end with /; files show byte size.', input_schema: { type: 'object', properties: { path: { type: 'string' }, depth: { type: 'integer', description: '1..3, default 1' } }, required: ['path'] } },
  { name: 'read_file', description: 'Read a UTF-8 text file with 1-based line numbers. Max 400 lines and ~45KB per call. For minified lines, long lines are truncated at 2400 chars; use grep to locate offsets first.', input_schema: { type: 'object', properties: { path: { type: 'string' }, start_line: { type: 'integer' }, max_lines: { type: 'integer' } }, required: ['path'] } },
  { name: 'grep', description: 'Regex grep across text files under a path. Returns matching relative paths with line numbers. Skips binary files and files >12MB. Use include to filter basenames, e.g. "*.js,*.cjs,*.mjs,*.json".', input_schema: { type: 'object', properties: { pattern: { type: 'string' }, path: { type: 'string' }, include: { type: 'string' }, ignore_case: { type: 'boolean' }, max_results: { type: 'integer' } }, required: ['pattern', 'path'] } },
  { name: 'write_file', description: 'Create or overwrite a UTF-8 text file. Only allowed under plugin-host/ and plugins/ build directories. Provide the complete file content.', input_schema: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] } },
  { name: 'finish', description: 'Submit the final markdown report for this module and end the task. Must contain concrete file:line evidence.', input_schema: { type: 'object', properties: { report: { type: 'string' } }, required: ['report'] } },
];

function execTool(name, input, state) {
  try {
    if (name === 'list_dir') return listDir(input);
    if (name === 'read_file') return readFile(input);
    if (name === 'grep') return grep(input);
    if (name === 'write_file') return writeFile(input);
    if (name === 'finish') {
      if (typeof input?.report !== 'string') throw new Error('report string required');
      state.report = input.report; state.finished = true;
      return 'report received (' + input.report.length + ' chars)';
    }
    return 'ERROR unknown tool ' + name;
  } catch (e) { return 'ERROR ' + (e?.message || String(e)); }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function callApi(body) {
  let lastErr;
  for (let attempt = 0; attempt < 7; attempt++) {
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(900000),
      });
      const text = await res.text();
      if (!res.ok) {
        const e = new Error('HTTP ' + res.status + ' ' + text.slice(0, 300));
        e.status = res.status;
        if ([403, 404, 408, 409, 425, 429, 500, 502, 503, 504, 520, 521, 522, 524, 529].includes(res.status)) { lastErr = e; await sleep(4000 * (attempt + 1)); continue; }
        throw e;
      }
      return JSON.parse(text);
    } catch (e) {
      lastErr = e;
      const msg = String(e?.message || e);
      const retriable = e?.name === 'TimeoutError' || e?.name === 'AbortError' || /fetch failed|ECONNRESET|socket|network|HTTP (403|404|408|409|425|429|5\d\d)/i.test(msg);
      if (!retriable || e?.status === 400 || e?.status === 401) throw e;
      await sleep(4000 * (attempt + 1));
    }
  }
  throw lastErr;
}

async function runJob(job) {
  const started = Date.now();
  const state = { finished: false, report: '' };
  const messages = [{ role: 'user', content: job.prompt }];
  const log = (...a) => console.log('[' + job.id + ' ' + String(Math.round((Date.now() - started) / 1000)).padStart(4) + 's] ' + a.join(' '));
  log('start');
  let finalText = '';
  for (let round = 0; round < job.max_rounds; round++) {
    let resp;
    try {
      resp = await callApi({ model: MODEL, max_tokens: job.max_tokens ?? 8192, system: job.system, tools: TOOL_SCHEMAS, messages });
    } catch (e) {
      log('API FAILED: ' + String(e?.message || e).slice(0, 500));
      break;
    }
    const content = resp.content || [];
    messages.push({ role: 'assistant', content });
    const toolUses = content.filter(b => b.type === 'tool_use');
    const texts = content.filter(b => b.type === 'text').map(b => b.text).join('\n');
    if (!toolUses.length) {
      finalText = texts || finalText;
      log('end_turn, chars=' + finalText.length + ' stop=' + resp.stop_reason);
      if (resp.stop_reason === 'max_tokens') {
        messages.push({ role: 'user', content: '继续。若已完成，请调用 finish 提交完整报告。' });
        continue;
      }
      break;
    }
    const results = [];
    for (const tu of toolUses) {
      const out = execTool(tu.name, tu.input || {}, state);
      let desc = '';
      try { desc = tu.name + ' ' + JSON.stringify(tu.input).slice(0, 180); } catch { desc = tu.name; }
      log(desc + ' -> ' + String(out).length + ' chars' + (String(out).startsWith('ERROR') ? ' !! ' + String(out).slice(0, 140) : ''));
      results.push({ type: 'tool_result', tool_use_id: tu.id, content: String(out), is_error: String(out).startsWith('ERROR') });
      if (state.finished) break;
    }
    messages.push({ role: 'user', content: results });
    if (state.finished) break;
  }
  const report = state.report || finalText || '(NO REPORT PRODUCED)';
  fs.writeFileSync(path.join(REPORTS, job.id + '.md'), report, 'utf8');
  try { fs.writeFileSync(path.join(LOGS, job.id + '.json'), JSON.stringify({ id: job.id, ok: !!state.report, elapsed_s: Math.round((Date.now() - started) / 1000), messages }, null, 1), 'utf8'); } catch {}
  log('DONE report=' + report.length + ' chars; saved reports/' + job.id + '.md');
  return { id: job.id, ok: !!state.report, chars: report.length };
}

const want = process.argv.slice(2);
const selected = jobs.filter(j => !want.length || want.includes(j.id));
const poolSize = Number(process.env.POOL || 3);
const results = [];
let idx = 0;
async function worker() {
  while (idx < selected.length) {
    const job = selected[idx++];
    results.push(await runJob(job));
  }
}
await Promise.all(Array.from({ length: Math.min(poolSize, selected.length) }, worker));
fs.writeFileSync(path.join(LOGS, '_summary-' + Date.now() + '.json'), JSON.stringify(results, null, 2), 'utf8');
console.log('ALL DONE ' + JSON.stringify(results));
