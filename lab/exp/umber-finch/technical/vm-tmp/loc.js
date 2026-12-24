const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../../..');
const w = fs.readFileSync(path.join(root, 'lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js'), 'utf8');
for (const t of ['var x=["d10"', 'async function S(e)', 'return{facts:s(!1),given:s(!0)', 'let {facts:x,given:w,errors:T}=await S', 'V=JSON.stringify({...x,h:z', 'var y={d1:', 'function b(){', 'let[D,O,k]=m.g&&g.includes("d129")', 'U=B&&c()?[await Q(H)]:[]', 'r:V,...P,e:T,k:U']) {
  console.log(w.indexOf(t), JSON.stringify(t));
}
