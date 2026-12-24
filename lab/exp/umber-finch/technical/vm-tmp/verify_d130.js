const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../../..');
const s = fs.readFileSync(path.join(root, 'lab/unpacked/app/.vite/build/index.chunk-e1eazldm.js'), 'utf8');
for (const t of ['isIssuedByKnownRoot', 'certificate-error', 'isWindowsTokenElevated', 'xin:', 'xin=', 'acn=', 'd130', 'd40:']) {
  let i = s.indexOf(t);
  console.log('---', t, i);
  if (i >= 0) console.log(s.slice(Math.max(0, i - 300), i + 300).replace(/\n/g, ' '));
}
