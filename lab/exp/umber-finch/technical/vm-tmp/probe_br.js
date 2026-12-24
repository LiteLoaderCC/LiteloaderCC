// Read-only probe of the embedded BR wasm KEM (no network, no host access).
const fs = require('fs');
const path = require('path');
const wasmPath = path.join(__dirname, 'BR-embedded.wasm');
(async () => {
  const bytes = fs.readFileSync(wasmPath);
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const e = instance.exports;
  console.log('exports:', Object.keys(e));
  console.log('memory bytes:', e.memory.buffer.byteLength);
  const io = e.io();
  console.log('io() ->', io);
  for (const len of [65, 1216]) {
    // Fill the working buffer with pseudorandom (deterministic) bytes.
    const buf = new Uint8Array(e.memory.buffer, io, 4096);
    let x = 0x12345678;
    for (let i = 0; i < len; i++) { x = (x * 1664525 + 1013904223) >>> 0; buf[i] = x & 255; }
    let r;
    try { r = e.encapsulate(); } catch (err) { r = 'THREW ' + err.message; }
    console.log('input bytes', len, '-> encapsulate() =', r);
    const out = new Uint8Array(e.memory.buffer, io, 1408);
    console.log('  first 32 output bytes:', Buffer.from(out.subarray(0, 32)).toString('hex'));
    // Re-run at offset 0 for next test.
  }
  try { console.log('public_key() ->', e.public_key()); } catch (err) { console.log('public_key threw', err.message); }
})();
