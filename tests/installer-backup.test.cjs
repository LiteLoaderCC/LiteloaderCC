'use strict';
// The backup and restore steps of the Windows installer script, on files of our own.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SCRIPT = path.join(__dirname, '../installer/src-tauri/resources/liteloadercc-installer.ps1');
const windows = process.platform === 'win32';

/** Run commands with the functions of the installer script, but not the script itself. */
function powershell(dir, commands) {
  const file = path.join(dir, 'run.ps1');
  fs.writeFileSync(file, `\ufeff$ErrorActionPreference = 'Stop'
$ast = [System.Management.Automation.Language.Parser]::ParseFile($env:LLCC_SCRIPT, [ref]$null, [ref]$null)
foreach ($f in $ast.FindAll({ $args[0] -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false)) {
  . ([scriptblock]::Create($f.Extent.Text))
}
Set-Location -LiteralPath $env:LLCC_DIR
[Environment]::CurrentDirectory = $env:LLCC_DIR
${commands}
`);
  const { PSModulePath, ...env } = process.env; // that of PowerShell 7 breaks Windows PowerShell
  const result = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], {
    encoding: 'utf8', env: { ...env, LLCC_SCRIPT: SCRIPT, LLCC_DIR: dir },
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'llcc-backup-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const data = crypto.randomBytes(3 * 1024 * 1024 + 7); // more than one buffer
  fs.writeFileSync(path.join(dir, 'source.bin'), data);
  fs.mkdirSync(path.join(dir, 'backup'));
  return { dir, data, read: (name) => fs.readFileSync(path.join(dir, name)) };
}

test('backs up and restores a file', { skip: !windows }, (t) => {
  const { dir, data, read } = folder(t);
  fs.writeFileSync(path.join(dir, 'backup', 'copy.bin.partial'), Buffer.alloc(data.length + 99)); // interrupted before
  fs.writeFileSync(path.join(dir, 'changed.bin'), Buffer.alloc(data.length + 5));
  const { status, output } = powershell(dir, `
Backup-File 'source.bin' 'backup\\copy.bin'
Copy-Stream 'backup\\copy.bin' 'changed.bin'
try { Copy-Stream 'backup\\copy.bin' 'missing.bin'; throw 'created a file' } catch [System.IO.FileNotFoundException] { }`);
  assert.equal(status, 0, output);
  assert.ok(read('backup/copy.bin').equals(data));
  assert.ok(read('changed.bin').equals(data));
  assert.deepEqual(fs.readdirSync(path.join(dir, 'backup')), ['copy.bin']);
  assert.ok(!fs.existsSync(path.join(dir, 'missing.bin')));
});

// Encrypting a file leaves a certificate in the user's profile, so only do it on CI's machines.
// Whether File.Copy of an encrypted file fails depends on the volume, so this does not assert
// that it does; it only shows that the content copy backs up such a file without encrypting it.
test('backs up an encrypted file without carrying the encryption over', { skip: !windows || !process.env.CI }, (t) => {
  const { dir, data, read } = folder(t);
  const { status, output } = powershell(dir, `
$src = (Resolve-Path 'source.bin').Path
try { [System.IO.File]::Encrypt($src) } catch { 'LLCC-SKIP Encrypt threw: ' + $_.Exception.Message; exit 0 }
if (-not ([System.IO.File]::GetAttributes($src) -band [System.IO.FileAttributes]::Encrypted)) { 'LLCC-SKIP EFS is not available here'; exit 0 }
try { [System.IO.File]::Copy($src, 'backup\\plain.bin', $true); 'File.Copy worked here' } catch { 'File.Copy failed here: ' + $_.Exception.Message }
Backup-File $src 'backup\\copy.bin'
if ([System.IO.File]::GetAttributes('backup\\copy.bin') -band [System.IO.FileAttributes]::Encrypted) { throw 'the backup is still encrypted' }`);
  t.diagnostic(output.trim());
  if (/LLCC-SKIP/.test(output)) { t.skip(output.trim()); return; }
  assert.equal(status, 0, output);
  assert.ok(read('backup/copy.bin').equals(data)); // readable, so decrypted and whole
});
