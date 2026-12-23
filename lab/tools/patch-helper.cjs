const fs=require('fs');
const p='W:/data/GithubProjects/LiteloaderCC/installer/src-tauri/resources/liteloadercc-installer.ps1';
let s=fs.readFileSync(p,'utf8');
const needle='  $info = Find-Claude\r\n  Update-Status $info\r\n';
const insert='  $info = Find-Claude\r\n  Update-Status $info\r\n  if ($info) {\r\n    $statusBackup = Get-BackupPaths $info\r\n    $script:Status.backupReady = (Test-Path -LiteralPath $statusBackup.Exe -PathType Leaf) -and (Test-Path -LiteralPath $statusBackup.Asar -PathType Leaf)\r\n  }\r\n';
if(!s.includes(needle)){ // try LF
  const needleLf=needle.replace(/\r\n/g,'\n'); const insertLf=insert.replace(/\r\n/g,'\n');
  if(!s.includes(needleLf)) throw new Error('needle not found');
  s=s.replace(needleLf, insertLf);
} else s=s.replace(needle, insert);
if(s.charCodeAt(0)!==0xFEFF) s='\uFEFF'+s;
fs.writeFileSync(p,s,'utf8');
console.log('patched');
