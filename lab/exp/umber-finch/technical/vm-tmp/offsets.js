// Read-only offset reporter for the shipped bundles. Run with the bundled node.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../../..');
const wpath = path.join(root, 'lab/unpacked/app/.vite/build/heavy-work-worker/heavyWorkWorker.js');
const spath = path.join(root, 'lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js');
const s = fs.readFileSync(wpath, 'utf8');
const w = fs.readFileSync(spath, 'utf8');
const workerNeedles = [
  'function Jde', 'async function Yde', 'return k(I,0)}', 'async function lB',
  'async function uB', 'var dB', 'oB="Anti-fraud', 'tB={String', 'nB=new Set',
  'rB=new Set', 'iB=e=>', 'cB=e.r({runMachine', 'function eB', 'const r=Buffer.from(BR',
  'BR="data:', 'function jde', 'RR=', 'zR=64', 'function Dde', 'function Ade', 'X9={claudeJsonProjection'
];
console.log('worker chars', s.length, 'lines', s.split('\n').length);
for (const t of workerNeedles) console.log(s.indexOf(t), JSON.stringify(t));
const wrapperNeedles = [
  'function re(', 'async function ne(', 'async function $(', 'async function ee(',
  'function E(', 'device_check_token', 'function Q(', 'async function te(',
  'exports.sendUmberFinch', 't.Z1.request', 'umber-finch.bin', 'sendUmberFinch=re',
  'G=/^', 'K=t.fkn', 'const D=', 'var D='
];
console.log('wrapper chars', w.length, 'lines', w.split('\n').length);
for (const t of wrapperNeedles) console.log(w.indexOf(t), JSON.stringify(t));
