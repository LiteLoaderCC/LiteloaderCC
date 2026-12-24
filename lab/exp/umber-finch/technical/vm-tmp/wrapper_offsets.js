const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../../..');
const w = fs.readFileSync(path.join(root, 'lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js'), 'utf8');
const needles = ['isDevToolsOpened', 'inspector', 'd25', 'd176', 'd177', 'hardwareKeyGetOrCreate', 'hardwareKeySign',
  'umberFinchNow', 'umberFinchStep', 'MOn().type', 'Y.store', 'configFileMode:384', 'umber-finch-3', 'umber-finch-2', 'name:"umber-finch"'];
for (const t of needles) console.log(w.indexOf(t), JSON.stringify(t));
