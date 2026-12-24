const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../../..');
const s = fs.readFileSync(path.join(root, 'lab/unpacked/app/.vite/build/heavy-work-worker/heavyWorkWorker.js'), 'utf8');
const ts = ['let r=4+n.readUInt32BE(0)', 'let {c:i,n:a}=', ',d=[void 0]', 'w=e=>{let t=h[e/4]', 'E=(e,t)=>{',
  'O=e=>{', 'k=(e,t)=>{', 'let l=[c.subarray(0,2)', 'let n=t.subarray(0,32)', 'let s=Date.now()+15e3',
  'c=(await Yde', 'M={X_NULL', 'A=e=>(t,n,r,i)', 'X_TRY:(e,t,n,r)', 'return k(I,0)', 'let o=rn()'];
for (const t of ts) console.log(s.indexOf(t), JSON.stringify(t));
