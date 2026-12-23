const fs = require('fs');
const p = 'W:/data/GithubProjects/LiteloaderCC/installer/src-tauri/resources/liteloadercc-installer.ps1';
const snipP = 'W:/data/GithubProjects/LiteloaderCC/lab/tools/shortcut-functions.ps1.txt';
let s = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
let snip = fs.readFileSync(snipP, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

const findOld = 'return [pscustomobject]@{ AppDir = $appDir; Exe = $exe; Asar = $asar; Version = [string]$pkg.Version; Location = [string]$pkg.InstallLocation }';
const findNew = 'return [pscustomobject]@{ AppDir = $appDir; Exe = $exe; Asar = $asar; Version = [string]$pkg.Version; Location = [string]$pkg.InstallLocation; Family = [string]$pkg.PackageFamilyName }';
if (!s.includes(findOld)) throw new Error('Find-Claude return line not found');
s = s.replace(findOld, () => findNew);

const marker = 'function Invoke-Enable([object]$Info) {';
if (!s.includes(marker)) throw new Error('Invoke-Enable marker not found');
if (s.includes('function Repair-DesktopShortcuts')) throw new Error('already patched');
s = s.replace(marker, () => snip + marker);

const alreadyOld = "    Write-Log 'ok' '当前已是注入状态，跳过重复写入'\n    return";
const alreadyNew = "    Write-Log 'ok' '当前已是注入状态，跳过重复写入'\n    try { Repair-DesktopShortcuts $Info } catch { Write-Log 'warn' (\"检查桌面快捷方式失败: {0}\" -f $_.Exception.Message) }\n    return";
if (!s.includes(alreadyOld)) throw new Error('already-enabled block not found');
s = s.replace(alreadyOld, () => alreadyNew);

const finalOld = "  Write-Log 'ok' (\"SHA-256 匹配: {0}…\" -f $installedHashAfter.Substring(0, 16))\n  Write-Log 'ok' '注入完成，请重启 Claude 后生效（请通过开始菜单或正常快捷方式启动）'";
const finalNew = "  Write-Log 'ok' (\"SHA-256 匹配: {0}…\" -f $installedHashAfter.Substring(0, 16))\n  try { Repair-DesktopShortcuts $Info } catch { Write-Log 'warn' (\"检查桌面快捷方式失败: {0}\" -f $_.Exception.Message) }\n  Write-Log 'ok' '注入完成，请重启 Claude 后生效（请通过开始菜单或正常快捷方式启动）'";
if (!s.includes(finalOld)) throw new Error('final block not found');
s = s.replace(finalOld, () => finalNew);

s = '\uFEFF' + s;
fs.writeFileSync(p, s, 'utf8');
console.log('patched PS, bytes', fs.statSync(p).size);
