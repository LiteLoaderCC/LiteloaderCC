const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../../..');
const w = fs.readFileSync(path.join(root, 'lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js'), 'utf8');
for (const t of ['{c:h,v:g,u:_}=m', 'let s=e=>Object.fromEntries', 'let{facts:x,given:w,errors:T}=await S', '{facts:x,given:w,errors:T}', 'async function ne(', 'device_check_token', 'V=JSON.stringify({...x,h:z', 'function A(e){']) {
  console.log(w.indexOf(t), JSON.stringify(t));
}
