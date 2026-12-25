'use strict';
// A small software P-384 ECDSA implementation for the d39 proof hook.
// Node's crypto.sign(null, digest, ecKey) hashes with SHA-256, while the
// wrapper passes a precomputed SHA-384 digest to hardwareKeySign(); this
// module signs that digest directly and returns a DER ECDSA signature.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffeffffffff0000000000000000ffffffffn;
const N = 0xffffffffffffffffffffffffffffffffffffffffffffffffc7634d81f4372ddf581a0db248b0a77aecec196accc52973n;
const GX = 0xaa87ca22be8b05378eb1c71ef320ad746e1d3b628ba79b9859f741e082542a385502f25dbf55296c3a545e3872760ab7n;
const GY = 0x3617de4a96262c6f5d9e98bf9292dc29f8f41dbd289a147ce9da3113b5f0b8c00a60b1ce1d7e819d7a431d7c90ea0e5fn;

const mod = (a, m = P) => ((a % m) + m) % m;

function invMod(a, m = P) {
  let [oldR, r] = [mod(a, m), m];
  let [oldS, s] = [1n, 0n];
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  if (oldR !== 1n) throw new Error('not invertible');
  return mod(oldS, m);
}

// Jacobian coordinates; infinity is null.
function jDouble(point) {
  if (!point) return null;
  const [X, Y, Z] = point;
  if (Y === 0n) return null;
  const Y2 = mod(Y * Y);
  const S = mod(4n * X * Y2);
  const Z2 = mod(Z * Z);
  const M = mod(3n * (X * X - Z2 * Z2)); // a = -3 for P-384
  const X3 = mod(M * M - 2n * S);
  const Y3 = mod(M * (S - X3) - 8n * Y2 * Y2);
  const Z3 = mod(2n * Y * Z);
  return [X3, Y3, Z3];
}

function jAdd(a, b) {
  if (!a) return b;
  if (!b) return a;
  const [X1, Y1, Z1] = a;
  const [X2, Y2, Z2] = b;
  const Z1Z1 = mod(Z1 * Z1);
  const Z2Z2 = mod(Z2 * Z2);
  const U1 = mod(X1 * Z2Z2);
  const U2 = mod(X2 * Z1Z1);
  const S1 = mod(Y1 * Z2 * Z2Z2);
  const S2 = mod(Y2 * Z1 * Z1Z1);
  if (U1 === U2) {
    if (S1 !== S2) return null;
    return jDouble(a);
  }
  const H = mod(U2 - U1);
  const R = mod(S2 - S1);
  const H2 = mod(H * H);
  const H3 = mod(H2 * H);
  const X3 = mod(R * R - H3 - 2n * U1 * H2);
  const Y3 = mod(R * (U1 * H2 - X3) - S1 * H3);
  const Z3 = mod(H * Z1 * Z2);
  return [X3, Y3, Z3];
}

function scalarMul(k, point) {
  let result = null;
  let addend = [point[0], point[1], 1n];
  let e = k;
  while (e > 0n) {
    if (e & 1n) result = jAdd(result, addend);
    addend = jDouble(addend);
    e >>= 1n;
  }
  if (!result) return null;
  const zInv = invMod(result[2]);
  const zInv2 = mod(zInv * zInv);
  const zInv3 = mod(zInv2 * zInv);
  return [mod(result[0] * zInv2), mod(result[1] * zInv3)];
}

function derInteger(value) {
  let hex = value.toString(16);
  if (hex.length % 2) hex = '0' + hex;
  let bytes = Buffer.from(hex, 'hex');
  if (bytes[0] & 0x80) bytes = Buffer.concat([Buffer.from([0]), bytes]);
  return Buffer.concat([Buffer.from([0x02, bytes.length]), bytes]);
}

function derSignature(r, s) {
  const body = Buffer.concat([derInteger(r), derInteger(s)]);
  return Buffer.concat([Buffer.from([0x30, body.length]), body]);
}

function bigIntFromB64u(text) {
  return BigInt('0x' + Buffer.from(text, 'base64url').toString('hex'));
}

function importKey(privateKey, publicKey) {
  const jwk = privateKey.export({ format: 'jwk' });
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  return {
    privateKey,
    publicKey,
    spki,
    d: bigIntFromB64u(jwk.d),
    q: [bigIntFromB64u(jwk.x), bigIntFromB64u(jwk.y)],
  };
}

function generateKey() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'secp384r1' });
  return importKey(privateKey, publicKey);
}

/** Load a persisted PKCS#8 PEM key or create a new P-384 key. */
function loadOrCreateKey(file) {
  try {
    const pem = fs.readFileSync(file, 'utf8');
    const privateKey = crypto.createPrivateKey(pem);
    const publicKey = crypto.createPublicKey(privateKey);
    if (privateKey.asymmetricKeyType !== 'ec') throw new Error('not EC');
    return importKey(privateKey, publicKey);
  } catch {
    const key = generateKey();
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const temp = file + '.' + process.pid + '.tmp';
      fs.writeFileSync(temp, key.privateKey.export({ type: 'pkcs8', format: 'pem' }), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(temp, file);
    } catch {}
    return key;
  }
}

/** Sign a precomputed SHA-384 digest, returning a DER ECDSA signature. */
function signDigest(key, digest) {
  if (!Buffer.isBuffer(digest)) digest = Buffer.from(digest);
  if (!digest.length) throw new Error('empty digest');
  const z = BigInt('0x' + digest.toString('hex'));
  const G = [GX, GY];
  for (let attempt = 0; attempt < 32; attempt++) {
    const raw = crypto.randomBytes(48);
    const k = mod(BigInt('0x' + raw.toString('hex')), N - 1n) + 1n;
    const R = scalarMul(k, G);
    if (!R) continue;
    const r = mod(R[0], N);
    if (r === 0n) continue;
    const s = mod(invMod(k, N) * (z + r * key.d), N);
    if (s === 0n) continue;
    return derSignature(r, s);
  }
  throw new Error('could not sign digest');
}

module.exports = { loadOrCreateKey, signDigest, generateKey, importKey };
