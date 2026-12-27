param(
  [Parameter(Mandatory = $true)][ValidateSet('status', 'enable', 'disable')][string]$Action,
  [string]$PayloadFile = '',
  [Parameter(Mandatory = $true)][string]$StatusFile
)

$ErrorActionPreference = 'Stop'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
try {
  [Console]::OutputEncoding = $utf8NoBom
  $OutputEncoding = $utf8NoBom
} catch { }

$script:Sentinel = 'dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX'
$script:Status = [ordered]@{
  installed        = $false
  installPath      = $null
  version          = $null
  backupReady      = $false
  elevated         = $false
  installedSha256  = $null
}

function Write-Log([string]$Level, [string]$Message) {
  $clean = ($Message -replace "`r?`n", ' ').Trim()
  [Console]::Out.WriteLine($Level + '|' + $clean)
  [Console]::Out.Flush()
}

function Save-Status {
  try {
    $json = $script:Status | ConvertTo-Json -Depth 4 -Compress
    $dir = Split-Path -Parent $StatusFile
    if ($dir -and -not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($StatusFile, $json, $utf8NoBom)
  } catch { }
}

function Test-Admin {
  try {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    $p = New-Object Security.Principal.WindowsPrincipal($id)
    return $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
  } catch { return $false }
}

function Get-Sha256([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $null }
  return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

function Find-Claude {
  try {
    $pkg = Get-AppxPackage -Name Claude -ErrorAction Stop |
      Sort-Object { try { [version]$_.Version } catch { [version]'0.0' } } -Descending |
      Select-Object -First 1
  } catch { return $null }
  if (-not $pkg -or -not $pkg.InstallLocation) { return $null }
  $appDir = Join-Path $pkg.InstallLocation 'app'
  $exe = Join-Path $appDir 'claude.exe'
  $asar = Join-Path $appDir 'resources\app.asar'
  if (-not (Test-Path -LiteralPath $exe)) { return $null }
  if (-not (Test-Path -LiteralPath $asar)) { return $null }
  return [pscustomobject]@{ AppDir = $appDir; Exe = $exe; Asar = $asar; Version = [string]$pkg.Version; Location = [string]$pkg.InstallLocation; Family = [string]$pkg.PackageFamilyName }
}

function Update-Status([object]$Info) {
  if (-not $Info) {
    $script:Status.installed = $false
    $script:Status.installPath = $null
    $script:Status.version = $null
    return
  }
  $script:Status.installed = $true
  $script:Status.installPath = $Info.AppDir
  $script:Status.version = $Info.Version
  $script:Status.installedSha256 = Get-Sha256 $Info.Asar
}

function Get-BackupPaths([object]$Info) {
  $root = Join-Path $env:APPDATA 'LiteLoaderCC'
  $dir = Join-Path $root (Join-Path 'backup' $Info.Version)
  return [pscustomobject]@{
    Root = $root
    Dir  = $dir
    Exe  = (Join-Path $dir 'claude.exe')
    Asar = (Join-Path $dir 'app.asar')
    Log  = (Join-Path $dir 'original-size.json')
  }
}

# Renamed only when complete, so an interrupted copy never counts as a backup.
# Copies the contents only: Windows keeps the files of some Store apps encrypted,
# and File.Copy fails where the copy cannot be encrypted as well.
function Backup-File([string]$Source, [string]$Dest) {
  $partial = $Dest + '.partial'
  Copy-Stream $Source $partial 'Create'
  if ((Get-Sha256 $partial) -ne (Get-Sha256 $Source)) { throw ("备份文件与原版不一致: {0}" -f $Dest) }
  Move-Item -LiteralPath $partial -Destination $Dest -Force
}

function Assert-ClaudeClosed([object]$Info) {
  $running = Get-Process -Name claude -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -and $_.Path.StartsWith($Info.AppDir + '\', [System.StringComparison]::OrdinalIgnoreCase) }
  if ($running) { throw ("{0} 正在运行，请完全退出后再试" -f 'Claude') }
}

# By default overwrites the contents of an existing file, which keeps its permissions.
function Copy-Stream([string]$Source, [string]$Dest, [System.IO.FileMode]$Mode = 'Open') {
  $in = [System.IO.File]::Open($Source, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read)
  try {
    $out = [System.IO.File]::Open($Dest, $Mode, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
    try {
      $out.SetLength(0)
      $in.CopyTo($out, 1048576)
      $out.Flush()
    } finally { $out.Dispose() }
  } finally { $in.Dispose() }
}

function Grant-AdminWrite([string]$Path) {
  $name = Split-Path -Leaf $Path
  & takeown.exe /F $Path /A *> $null
  $takeCode = $LASTEXITCODE
  if ($takeCode -ne 0) {
    Write-Log 'warn' ("takeown 返回 {0}（{1}），继续尝试授权" -f $takeCode, $name)
  }
  & icacls.exe $Path /grant '*S-1-5-32-544:F' *> $null
  if ($LASTEXITCODE -ne 0) {
    throw ("icacls 授权失败: {0} (exit {1})" -f $Path, $LASTEXITCODE)
  }
  Write-Log 'info' ("已确认管理员可写: {0}" -f $name)
}

function Invoke-ConfigureStoredFlag([string]$ExePath) {
  $bytes = [System.IO.File]::ReadAllBytes($ExePath)
  $text = [System.Text.Encoding]::ASCII.GetString($bytes)
  $first = $text.IndexOf($script:Sentinel, [System.StringComparison]::Ordinal)
  if ($first -lt 0) { throw '未在 claude.exe 中找到 Electron fuse 标记' }
  $last = $text.LastIndexOf($script:Sentinel, [System.StringComparison]::Ordinal)
  $positions = if ($first -eq $last) { @($first) } else { @($first, $last) }
  $changed = $false
  foreach ($pos in $positions) {
    $wire = $pos + $script:Sentinel.Length
    if ($bytes[$wire] -ne 1) { throw ("fuse wire 版本异常: 0x{0:X2}" -f $bytes[$wire]) }
    $wireLen = [int]$bytes[$wire + 1]
    if ($wireLen -lt 6) { throw ("fuse wire 长度不足: {0}" -f $wireLen) }
    $wireStart = $wire + 2
    $old = [char]$bytes[$wireStart + 4]
    $onlyAsar = [char]$bytes[$wireStart + 5]
    if ($old -eq '0') {
      Write-Log 'info' ("配置位 EnableEmbeddedAsarIntegrityValidation 已是 Disabled (wire={0})" -f $wireLen)
    } elseif ($old -eq '1') {
      $bytes[$wireStart + 4] = [byte][char]'0'
      $changed = $true
      Write-Log 'step' ("配置位 EnableEmbeddedAsarIntegrityValidation: Enabled(1) -> Disabled(0)；OnlyLoadAppFromAsar 保持 {0}" -f $onlyAsar)
    } else {
      throw ("配置位状态异常: {0}" -f $old)
    }
    if ($onlyAsar -ne '1') { Write-Log 'warn' ("OnlyLoadAppFromAsar 当前为 {0}，预期 1" -f $onlyAsar) }
  }
  if ($changed) {
    [System.IO.File]::WriteAllBytes($ExePath, $bytes)
  } else {
    Write-Log 'info' '配置位无需改动'
  }
  $bytes = $null
  $text = $null
}

function Get-ShortcutAumid([string]$Path) {
  try {
    $shell = New-Object -ComObject Shell.Application
    $folder = $shell.Namespace((Split-Path -Parent $Path))
    $item = $folder.ParseName((Split-Path -Leaf $Path))
    if (-not $item) { return '' }
    $val = $item.ExtendedProperty('System.AppUserModel.ID')
    if ($null -eq $val) { return '' }
    return [string]$val
  } catch { return '' }
}

function Get-ShortcutTarget([string]$Path) {
  try { return [string](New-Object -ComObject WScript.Shell).CreateShortcut($Path).TargetPath } catch { return '' }
}

function Find-ValidStartMenuShortcut([object]$Info) {
  $expected = "$($Info.Family)!Claude"
  $dirs = @(
    (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'),
    (Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs')
  )
  foreach ($d in $dirs) {
    if (-not (Test-Path -LiteralPath $d)) { continue }
    foreach ($f in (Get-ChildItem -LiteralPath $d -Recurse -Force -Filter '*.lnk' -ErrorAction SilentlyContinue)) {
      if ((Get-ShortcutAumid $f.FullName) -eq $expected) { return $f.FullName }
    }
  }
  return $null
}

function Repair-DesktopShortcuts([object]$Info) {
  Write-Log 'step' '检查桌面 Claude 快捷方式'
  $expected = "$($Info.Family)!Claude"
  $dirs = @(
    [Environment]::GetFolderPath('DesktopDirectory'),
    [Environment]::GetFolderPath('CommonDesktopDirectory')
  ) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique
  $related = @()
  foreach ($d in $dirs) {
    foreach ($f in (Get-ChildItem -LiteralPath $d -Force -Filter '*.lnk' -ErrorAction SilentlyContinue)) {
      $target = Get-ShortcutTarget $f.FullName
      $aumid = Get-ShortcutAumid $f.FullName
      $targetIsExe = [bool]($target -and ($target -match '(?i)\\WindowsApps\\Claude_[^\\]+\\app\\claude\.exe$'))
      $isClaudeName = [bool]($f.BaseName -match '(?i)claude')
      $isClaudeAumid = [bool]($aumid -like 'Claude_*')
      if ($targetIsExe -or $isClaudeName -or $isClaudeAumid) {
        $related += [pscustomobject]@{ Path = $f.FullName; Name = $f.Name; Target = $target; Aumid = $aumid; TargetIsExe = $targetIsExe }
      }
    }
  }
  if ($related.Count -eq 0) {
    Write-Log 'info' '桌面未发现 Claude 快捷方式，跳过检查'
    return
  }
  $startSource = $null
  foreach ($item in $related) {
    $safe = $false
    if ($item.Aumid -and ($item.Aumid -eq $expected)) { $safe = $true }
    elseif ($item.Target -and ($item.Target -match '(?i)\\WindowsApps\\claude-desktop\.exe$')) { $safe = $true }
    if ($safe) {
      Write-Log 'info' ("桌面快捷方式正常: {0}（启动标识: {1}）" -f $item.Name, $(if ($item.Aumid) { $item.Aumid } else { '执行别名' }))
      continue
    }
    if ($item.TargetIsExe) {
      Write-Log 'warn' ("桌面快捷方式 {0} 指向 app\claude.exe 且缺少 MSIX 应用标识，双击会崩溃，准备替换" -f $item.Name)
      if (-not $startSource) { $startSource = Find-ValidStartMenuShortcut $Info }
      if (-not $startSource) {
        Write-Log 'error' '未找到可用的开始菜单 Claude 快捷方式，无法自动修复桌面快捷方式'
        continue
      }
      try {
        $backupDir = Join-Path (Join-Path $env:APPDATA 'LiteLoaderCC\backup') (Join-Path 'shortcuts' (Get-Date -Format 'yyyyMMdd-HHmmss'))
        New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
        Copy-Item -LiteralPath $item.Path -Destination (Join-Path $backupDir $item.Name) -Force
        Copy-Item -LiteralPath $startSource -Destination $item.Path -Force
        $newAumid = Get-ShortcutAumid $item.Path
        if ($newAumid -ne $expected) {
          Write-Log 'warn' ("快捷方式已替换但读取到的启动标识为 '{0}'，预期 '{1}'" -f $newAumid, $expected)
        } else {
          Write-Log 'ok' ("已替换桌面快捷方式 {0} 为带 MSIX 应用标识的正规快捷方式（标识: {1}；旧快捷方式已备份到 {2}）" -f $item.Name, $newAumid, $backupDir)
        }
      } catch {
        Write-Log 'warn' ("替换桌面快捷方式 {0} 失败: {1}" -f $item.Name, $_.Exception.Message)
      }
    } else {
      Write-Log 'info' ("桌面快捷方式 {0} 未发现直接启动风险，保留（target={1}, aumid={2}）" -f $item.Name, $item.Target, $item.Aumid)
    }
  }
}

function Invoke-Enable([object]$Info) {
  $backup = Get-BackupPaths $Info
  $pluginsDir = Join-Path $backup.Root 'plugins'
  try { New-Item -ItemType Directory -Force -Path $pluginsDir | Out-Null } catch { Write-Log 'warn' ("无法创建用户插件目录: {0}" -f $pluginsDir) }

  Write-Log 'step' ("定位到 Claude {0}" -f $Info.Version)
  Write-Log 'info' ("安装目录: {0}" -f $Info.AppDir)
  $payloadHash = Get-Sha256 $PayloadFile
  if (-not $payloadHash) { throw ("找不到生成的 app.asar: {0}" -f $PayloadFile) }
  Assert-ClaudeClosed $Info

  $backupExists = (Test-Path -LiteralPath $backup.Exe -PathType Leaf) -and (Test-Path -LiteralPath $backup.Asar -PathType Leaf)

  if (-not $backupExists) {
    Write-Log 'step' '首次运行：备份原版 claude.exe 与 app.asar'
    New-Item -ItemType Directory -Force -Path $backup.Dir | Out-Null
    Backup-File $Info.Exe $backup.Exe
    Backup-File $Info.Asar $backup.Asar
    Write-Log 'ok' ("原版备份完成: {0}" -f $backup.Dir)
  } else {
    Write-Log 'info' ("已存在原版备份: {0}" -f $backup.Dir)
  }

  $script:Status.backupReady = $true

  Write-Log 'step' '调整应用文件权限（取所有权并授予 Administrators 完全控制）'
  Grant-AdminWrite $Info.Exe
  Grant-AdminWrite $Info.Asar

  Write-Log 'step' '更新 claude.exe 的 Electron fuse 配置'
  Invoke-ConfigureStoredFlag $Info.Exe

  Write-Log 'step' '写入带加载器的 app.asar'
  Copy-Stream $PayloadFile $Info.Asar
  $sizeMb = [math]::Round((Get-Item -LiteralPath $Info.Asar).Length / 1MB, 1)
  Write-Log 'info' ("已写入 {0} MB" -f $sizeMb)

  Write-Log 'step' '校验写入结果'
  $installedHashAfter = Get-Sha256 $Info.Asar
  if ($installedHashAfter -ne $payloadHash) { throw '写入后的 app.asar 校验失败' }
  $script:Status.installedSha256 = $installedHashAfter
  Write-Log 'ok' ("SHA-256 匹配: {0}…" -f $installedHashAfter.Substring(0, 16))
  try { Repair-DesktopShortcuts $Info } catch { Write-Log 'warn' ("检查桌面快捷方式失败: {0}" -f $_.Exception.Message) }
  Write-Log 'ok' '注入完成，请重启 Claude 后生效（请通过开始菜单或正常快捷方式启动）'
}

function Invoke-Disable([object]$Info) {
  $backup = Get-BackupPaths $Info
  if (-not ((Test-Path -LiteralPath $backup.Exe -PathType Leaf) -and (Test-Path -LiteralPath $backup.Asar -PathType Leaf))) {
    throw ("缺少原始备份，无法恢复: {0}" -f $backup.Dir)
  }
  Assert-ClaudeClosed $Info
  Write-Log 'step' ("定位到 Claude {0}" -f $Info.Version)
  Write-Log 'info' ("使用原版备份: {0}" -f $backup.Dir)
  $backupAsarHash = Get-Sha256 $backup.Asar
  $backupExeHash = Get-Sha256 $backup.Exe
  $currentAsarHash = Get-Sha256 $Info.Asar
  $currentExeHash = Get-Sha256 $Info.Exe

  if (($currentAsarHash -eq $backupAsarHash) -and ($currentExeHash -eq $backupExeHash)) {
    $script:Status.installedSha256 = $currentAsarHash
    $script:Status.backupReady = $true
    Write-Log 'ok' '当前已是原版状态，无需恢复'
    return
  }

  Write-Log 'step' '调整应用文件权限（取所有权并授予 Administrators 完全控制）'
  Grant-AdminWrite $Info.Exe
  Grant-AdminWrite $Info.Asar

  Write-Log 'step' '从备份恢复 claude.exe'
  Copy-Stream $backup.Exe $Info.Exe
  Write-Log 'info' ("已恢复 claude.exe ({0} MB)" -f [math]::Round((Get-Item -LiteralPath $Info.Exe).Length / 1MB, 1))

  Write-Log 'step' '从备份恢复 app.asar'
  Copy-Stream $backup.Asar $Info.Asar
  Write-Log 'info' ("已恢复 app.asar ({0} MB)" -f [math]::Round((Get-Item -LiteralPath $Info.Asar).Length / 1MB, 1))

  Write-Log 'step' '校验恢复结果'
  if ((Get-Sha256 $Info.Exe) -ne $backupExeHash) { throw '恢复后的 claude.exe 哈希与备份不一致' }
  if ((Get-Sha256 $Info.Asar) -ne $backupAsarHash) { throw '恢复后的 app.asar 哈希与备份不一致' }
  $script:Status.installedSha256 = $backupAsarHash
  $script:Status.backupReady = $true
  Write-Log 'ok' '已恢复原版文件，请重启 Claude 后生效'
}

try {
  $script:Status.elevated = Test-Admin
  $info = Find-Claude
  Update-Status $info
  if ($info) {
    $statusBackup = Get-BackupPaths $info
    $script:Status.backupReady = (Test-Path -LiteralPath $statusBackup.Exe -PathType Leaf) -and (Test-Path -LiteralPath $statusBackup.Asar -PathType Leaf)
  }

  if ($Action -eq 'status') {
    if ($script:Status.elevated) { Write-Log 'info' '管理员权限: OK' } else { Write-Log 'warn' '当前不是管理员权限，启用/关闭开关会失败' }
    if (-not $info) { Write-Log 'warn' '未检测到已安装的 Claude（Get-AppxPackage -Name Claude）' }
    Save-Status
    exit 0
  }

  if (-not $script:Status.elevated) { throw '需要管理员权限才能执行注入/恢复操作' }
  if (-not $info) { throw '未检测到已安装的 Claude（Get-AppxPackage -Name Claude）' }
  $script:Status.backupReady = $false
  $backupInfo = Get-BackupPaths $info
  $script:Status.backupReady = (Test-Path -LiteralPath $backupInfo.Exe -PathType Leaf) -and (Test-Path -LiteralPath $backupInfo.Asar -PathType Leaf)

  if ($Action -eq 'enable') {
    Invoke-Enable $info
  } elseif ($Action -eq 'disable') {
    Invoke-Disable $info
  }
  $script:Status.elevated = Test-Admin
  Save-Status
  exit 0
} catch {
  $msg = if ($_.Exception -and $_.Exception.Message) { $_.Exception.Message } else { [string]$_ }
  Write-Log 'error' ("操作失败: {0}" -f $msg)
  try { Save-Status } catch { }
  exit 1
}
