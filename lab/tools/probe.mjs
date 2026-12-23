// tiny refusal-trigger probe
const API = 'http://llm.mcyyy.com:8080/v1/messages';
const KEY = process.env.OPUS_API_KEY || '';
const cases = JSON.parse((await import('node:fs')).readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
for (const c of cases) {
  const body = { model: 'claude-opus-5-6', max_tokens: c.max_tokens ?? 64, messages: [{ role: 'user', content: c.prompt }] };
  if (c.system) body.system = c.system;
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
    const j = await res.json();
    if (!res.ok) { console.log(c.name, 'HTTP', res.status, JSON.stringify(j).slice(0, 200)); continue; }
    const types = (j.content || []).map(b => b.type).join(',');
    const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('').replace(/\s+/g, ' ');
    console.log(c.name, '| stop=' + j.stop_reason, '| types=' + types, '| len=' + text.length, '|', text.slice(0, 140));
  } catch (e) { console.log(c.name, 'ERR', String(e.message || e).slice(0, 120)); }
}
