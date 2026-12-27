'use strict';
// node --test tests/*.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createUpdater, isNewer, repositoryOf, selectFiles, writeFiles } =
  require('../builtin-plugins/liteloader-home/updates.cjs');

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('base64');
const REPOSITORY = 'someone/LiteloaderCC-sample';

/** jsDelivr with one repository; `files` are those of its newest tag. */
function fakeCdn(version, files, { corrupt } = {}) {
  const requests = [];
  const fetch = async (url) => {
    requests.push(url);
    const { host, pathname } = new URL(url);
    if (host === 'data.jsdelivr.com') {
      if (pathname.endsWith('/resolved')) return Response.json({ version });
      return Response.json({
        files: Object.entries(files).map(([name, text]) => (
          { name: `/${name}`, hash: sha256(text), size: Buffer.byteLength(text) })),
      });
    }
    const name = decodeURIComponent(pathname.split(`@${version}/`)[1]);
    if (corrupt === host || corrupt === 'all') return new Response('x'.repeat(Buffer.byteLength(files[name])));
    return new Response(files[name]);
  };
  return { fetch, requests };
}

function samplePlugin(t, version = '1.0.0') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'llcc-updates-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const manifest = { id: 'sample', version, repository: REPOSITORY };
  fs.writeFileSync(path.join(dir, 'plugin.json'), JSON.stringify(manifest));
  fs.writeFileSync(path.join(dir, 'main.cjs'), 'old');
  fs.mkdirSync(path.join(dir, 'logs'));
  fs.writeFileSync(path.join(dir, 'logs', 'mine.txt'), 'mine');
  return { id: 'sample', dir, manifest };
}

const release = (version, id = 'sample') => ({
  '.github/workflows/release.yml': 'on: push',
  'plugin.json': JSON.stringify({ id, version, repository: REPOSITORY }),
  'main.cjs': 'new',
  'view/a b.html': '<p>',
});
const read = (record, name) => fs.readFileSync(path.join(record.dir, name), 'utf8');
const quiet = { log() {} };

test('compares versions as numbers', () => {
  assert.ok(isNewer('1.10.0', '1.9.9'));
  assert.ok(!isNewer('1.2.0', '1.2.0'));
  assert.ok(!isNewer('1.1.9', '1.2.0'));
  assert.ok(!isNewer('2.0.0-beta.1', '1.0.0'));
  assert.ok(isNewer('1.0.0', 'unknown'));
});

test('reads the repository of a plugin', () => {
  const of = (repository, id = 'x') => repositoryOf({ id, manifest: { repository } });
  assert.equal(of('a/b'), 'a/b');
  assert.equal(of('https://github.com/a/b.git'), 'a/b');
  assert.equal(of('https://example.com/a/b'), null);
  assert.equal(of('../../b'), null);
  assert.equal(of(undefined), null);
  assert.equal(of(undefined, 'constructor'), null);
  assert.equal(of(undefined, 'network-inspector'), 'LiteLoaderCC/LiteloaderCC-NetworkInspector');
  assert.equal(of(undefined, 'anti-check'), 'LiteLoaderCC/LiteloaderCC-AntiCheck');
});

test('refuses file names outside the plugin', () => {
  for (const name of ['/../a', '/a/../b', '/.x/../../b', '/C:/a', '/a\\b', '/a//b', '/a.js:x', '/a.']) {
    assert.throws(() => selectFiles([{ name, hash: '', size: 1 }]), /invalid file name/, name);
  }
  assert.throws(() => selectFiles([{ name: '/a', hash: '', size: 1e9 }]), /larger than/);
});

test('finds and installs a new version, keeping other files', async (t) => {
  const record = samplePlugin(t);
  const { fetch } = fakeCdn('1.1.0', release('1.1.0'));
  const updater = createUpdater({ fetch, ...quiet });
  assert.deepEqual(await updater.check([record], false), { updates: { sample: '1.1.0' }, failed: 0 });
  assert.equal(await updater.update(record), '1.1.0');
  assert.equal(read(record, 'main.cjs'), 'new');
  assert.equal(read(record, 'view/a b.html'), '<p>');
  assert.equal(read(record, 'logs/mine.txt'), 'mine');
  assert.ok(!fs.existsSync(path.join(record.dir, '.github')));
  // The running manifest is still the old one.
  assert.deepEqual(await updater.check([record], false), { updates: {}, failed: 0 });
  await assert.rejects(updater.update(record), /already the newest/);
});

test('asks again only when told to', async (t) => {
  const record = samplePlugin(t);
  const { fetch, requests } = fakeCdn('1.0.0', release('1.0.0'));
  const updater = createUpdater({ fetch, ...quiet });
  await updater.check([record], false);
  await updater.check([record], false);
  assert.equal(requests.length, 1);
  await updater.check([record], true);
  assert.equal(requests.length, 2);
});

test('uses the second CDN when the first one sends something else', async (t) => {
  const record = samplePlugin(t);
  const updater = createUpdater({ ...fakeCdn('1.1.0', release('1.1.0'), { corrupt: 'cdn.jsdelivr.net' }), ...quiet });
  await updater.update(record);
  assert.equal(read(record, 'main.cjs'), 'new');
});

test('leaves the plugin alone when the new version is not usable', async (t) => {
  const cases = [
    [fakeCdn('1.1.0', release('1.1.0'), { corrupt: 'all' }), /does not match its hash/],
    [fakeCdn('1.1.0', release('1.1.0', 'other')), /another plugin/],
    [fakeCdn('1.1.0', release('1.0.9')), /tag v1\.1\.0 contains version 1\.0\.9/],
    [fakeCdn('1.1.0', { 'main.cjs': 'new' }), /no plugin\.json/],
  ];
  for (const [cdn, error] of cases) {
    const record = samplePlugin(t);
    await assert.rejects(createUpdater({ ...cdn, ...quiet }).update(record), error);
    assert.equal(read(record, 'main.cjs'), 'old');
  }
});

test('does not write into a git checkout', async (t) => {
  const record = samplePlugin(t);
  fs.mkdirSync(path.join(record.dir, '.git'));
  const updater = createUpdater({ ...fakeCdn('1.1.0', release('1.1.0')), ...quiet });
  await assert.rejects(updater.update(record), /git checkout/);
});

test('counts failed checks and treats a missing repository as no version', async (t) => {
  const record = samplePlugin(t);
  const answer = (status) => createUpdater({ fetch: async () => new Response('', { status }), ...quiet });
  assert.deepEqual(await answer(503).check([record], false), { updates: {}, failed: 1 });
  assert.deepEqual(await answer(404).check([record], false), { updates: {}, failed: 0 });
});

test('restores the old files when writing fails', (t) => {
  const record = samplePlugin(t);
  // "logs" is a directory, so writing a file of that name fails.
  const files = ['main.cjs', 'added.cjs', 'logs'].map((name) => ({ name, data: Buffer.from('new') }));
  assert.throws(() => writeFiles(record.dir, files));
  assert.equal(read(record, 'main.cjs'), 'old');
  assert.ok(!fs.existsSync(path.join(record.dir, 'added.cjs')));
});

test('finds a new version of LiteLoaderCC itself', async () => {
  const { fetch, requests } = fakeCdn('1.2.0', {});
  const updater = createUpdater({ fetch, ...quiet });
  assert.deepEqual(await updater.checkLoader('1.1.0', false), { loader: '1.2.0', failed: 0 });
  assert.deepEqual(await updater.checkLoader('1.2.0', false), { loader: null, failed: 0 });
  assert.deepEqual(await updater.checkLoader('1.3.0', false), { loader: null, failed: 0 });
  assert.deepEqual(requests, ['https://data.jsdelivr.com/v1/packages/gh/LiteLoaderCC/LiteloaderCC/resolved']);
  const offline = createUpdater({ fetch: async () => { throw new Error('offline'); }, ...quiet });
  assert.deepEqual(await offline.checkLoader('1.1.0', false), { loader: null, failed: 1 });
});

// The notice compares the plugin host's version with the tag of the installer.
test('the plugin host has the version of the installer', () => {
  const text = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
  const { version } = JSON.parse(text('installer/src-tauri/tauri.conf.json'));
  assert.equal(/HOST_VERSION = '(.+?)'/.exec(text('loader/plugin-host/main.cjs'))[1], version);
});
