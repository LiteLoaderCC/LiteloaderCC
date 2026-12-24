const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../../..');
const s = fs.readFileSync(path.join(root, 'lab/unpacked/app/.vite/build/heavy-work-worker/heavyWorkWorker.js'), 'utf8');
const ts = ['n=t.subarray(0,32)', 's=Date.now()+15e3', 'l=[c.subarray(0,2)', 'await a()', 'Buffer.concat(l).toString("base64url")',
  'let t=Buffer.from(e.grant', 'c=(await Yde', 'w=e=>{', 's=Date.now()', 'return k(I,0)'];
for (const t of ts) console.log(s.indexOf(t), JSON.stringify(t));
