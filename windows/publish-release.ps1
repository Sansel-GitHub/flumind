$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$tag = 'v0.1.2'
$release = (gh api "repos/$env:GH_REPO/releases/latest" | ConvertFrom-Json)
if ($release.tag_name -ne $tag -or $release.draft -or $release.prerelease) {
    throw "Expected published latest release $tag"
}

$assets = @{}
foreach ($asset in $release.assets) { $assets[$asset.name] = $asset }
foreach ($name in 'Flumind.dmg','Flumind-0.1.2-macOS-universal.zip','SHA256SUMS.txt') {
    if (!$assets.ContainsKey($name) -or $assets[$name].state -ne 'uploaded') {
        throw "Missing existing Mac release asset $name"
    }
}
$macAssets = @{}
foreach ($name in 'Flumind.dmg','Flumind-0.1.2-macOS-universal.zip','SHA256SUMS.txt') {
    $macAssets[$name] = @{id=$assets[$name].id; digest=$assets[$name].digest}
}

$expected = @('Flumind-Setup-x64.exe','Flumind-Windows-x64.zip','Windows-SHA256SUMS.txt')
foreach ($name in $expected) {
    if (!(Test-Path "dist/$name")) { throw "Missing built Windows asset $name" }
}
$sums = Get-Content dist/Windows-SHA256SUMS.txt
if ($sums.Count -ne 2) { throw 'Expected two entries in Windows-SHA256SUMS.txt' }
foreach ($line in $sums) {
    if ($line -notmatch '^([0-9a-f]{64})  (Flumind-Setup-x64\.exe|Flumind-Windows-x64\.zip)$') {
        throw "Invalid Windows checksum entry $line"
    }
    $actual = (Get-FileHash "dist/$($Matches[2])" -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $Matches[1]) { throw "Checksum mismatch for $($Matches[2])" }
}

$body = $release.body
$oldNotice = '(?m)^本次更新 Mac 版。Windows 文件沿用.*$'
if ($body -notmatch $oldNotice) { throw 'Release notes do not have the expected Windows 0.1.1 notice' }
$body = [regex]::Replace($body, $oldNotice, '本次更新 Mac 和 Windows 版至 0.1.2。')
if ($body -notmatch '## Windows 0\.1\.2 更新') {
    $body += @'

## Windows 0.1.2 更新

- 四角缩放光标显示对应方向，拖动时保持提示。
- 调整卡片大小时，相关分组边界会跟着变化。
- 拖动或缩放后立即按 Ctrl+C 不会误复制，正常复制快捷键仍可使用。

'@
}
$fence = (([string][char]96) * 3) -join ''
$nl = [Environment]::NewLine
$checksumPattern = '## SHA-256\s*' + [regex]::Escape($fence) + 'text\r?\n(?<entries>[\s\S]*?)\r?\n' + [regex]::Escape($fence)
$checksum = [regex]::Match($body, $checksumPattern)
if (!$checksum.Success) { throw 'Release checksum block is missing' }
$macLines = @($checksum.Groups['entries'].Value -split '\r?\n' |
    Where-Object { $_ -match '^\S+\s+(Flumind\.dmg|Flumind-0\.1\.2-macOS-universal\.zip)$' })
if ($macLines.Count -ne 2) { throw 'Expected both existing Mac checksums in release notes' }
$windowsLines = @($sums | Where-Object { $_ -match 'Flumind-(Setup-x64\.exe|Windows-x64\.zip)$' })
$newBlock = '## SHA-256' + $nl + $nl + $fence + 'text' + $nl + (@($macLines + $windowsLines) -join $nl) + $nl + $fence
$body = $body.Remove($checksum.Index, $checksum.Length).Insert($checksum.Index, $newBlock)

$oldWindowsAssets = @($release.assets | Where-Object { $_.name -in $expected })
foreach ($name in 'Flumind-Setup-x64.exe','Flumind-Windows-x64.zip') {
    if (@($oldWindowsAssets | Where-Object name -eq $name).Count -ne 1) {
        throw "Expected exactly one old Windows asset named $name"
    }
}
foreach ($asset in $oldWindowsAssets) {
    gh api -X DELETE "repos/$env:GH_REPO/releases/assets/$($asset.id)" | Out-Null
}
gh release upload $tag -R $env:GH_REPO --clobber dist/Flumind-Setup-x64.exe dist/Flumind-Windows-x64.zip dist/Windows-SHA256SUMS.txt
$body | Set-Content dist/release-notes.md -Encoding utf8
gh release edit $tag -R $env:GH_REPO --notes-file dist/release-notes.md

$verified = (gh api "repos/$env:GH_REPO/releases/latest" | ConvertFrom-Json)
if ($verified.tag_name -ne $tag) { throw 'Windows upload changed the latest release' }
$after = @{}
foreach ($asset in $verified.assets) { $after[$asset.name] = $asset }
foreach ($name in $macAssets.Keys) {
    if ($after[$name].id -ne $macAssets[$name].id -or $after[$name].digest -ne $macAssets[$name].digest) {
        throw "Mac release asset changed unexpectedly: $name"
    }
}
foreach ($name in 'Flumind-Setup-x64.exe','Flumind-Windows-x64.zip','Windows-SHA256SUMS.txt') {
    if (!$after.ContainsKey($name) -or $after[$name].state -ne 'uploaded') {
        throw "Windows release asset missing after upload: $name"
    }
}
if ($verified.body -notmatch '## Windows 0\.1\.2 更新' -or $verified.body -match 'Windows 文件沿用') {
    throw 'Windows release notes were not updated'
}
Write-Host "Published Windows $tag. Preserved all Mac asset IDs and digests."
