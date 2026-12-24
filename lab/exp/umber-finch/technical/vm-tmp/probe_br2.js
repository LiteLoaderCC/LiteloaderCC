// Read-only probe: replicate jde()'s random-fill around the recipient public key.
const fs = require('fs');
const path = require('path');
(async () => {
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(path.join(__dirname, 'BR-embedded.wasm')), {});
  const e = instance.exports;
  const io = e.io();
  const view = new Uint8Array(e.memory.buffer, io);
  let x = 0x9e3779b9;
  for (let i = 0; i < view.length; i++) { x = (x * 1664525 + 1013904223) >>> 0; view[i] = x & 255; }
  // The shipped jde() path: pk must be X-Wing sized (1216); 64 random bytes follow it.
  console.log('encapsulate() with 1216 random pk + random tail:', e.encapsulate());
  const out = new Uint8Array(e.memory.buffer, io, 1120 + 32);
  console.log('enc(1120) prefix:', Buffer.from(out.subarray(0, 32)).toString('hex'));
  console.log('sharedSecret(32):', Buffer.from(out.subarray(1120)).toString('hex'));
})();
