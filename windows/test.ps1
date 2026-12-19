$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot/.."
$repo = (Get-Location).Path
$version = ([xml](Get-Content windows/Flumind.csproj -Raw)).Project.PropertyGroup.Version
foreach ($binary in 'build/win-app/Flumind.exe','dist/Flumind-Setup-x64.exe') {
    $info = (Get-Item $binary).VersionInfo
    if ("$($info.FileMajorPart).$($info.FileMinorPart).$($info.FileBuildPart)" -ne $version) {
        throw "Unexpected version in $binary"
    }
}
$test = "$repo/build/win-test/Flumind.exe"
function Test-Board([string]$phase,[string]$script,[string]$data) {
    $null = New-Item -Force -ItemType Directory $data
    $result = "$data/result.txt"
    Set-Content $result "No result"
    $p = Start-Process -FilePath $test -ArgumentList @("`"$data`"","`"$repo/macos/tests/$script.js`"",$phase) -PassThru
    if (!$p.WaitForExit(55000)) {
        $p.Kill()
        throw "WebView2 timeout $phase : $(Get-Content $result -Raw)"
    }
    $msg = Get-Content $result -Raw
    Write-Host $msg
    if ($p.ExitCode -ne 0 -or $msg -notlike "PASS*") { throw "$phase exit $($p.ExitCode): $msg" }
}
$data = "$repo/build/test-$([guid]::NewGuid())"
Test-Board write smoke $data
Test-Board read smoke $data
if ((Get-Item "$data/Export.png").Length -lt 1000) { throw 'Missing PNG export' }
Test-Board interactions interactions "$data-ports"
Test-Board gestures gestures "$data-gestures"

# Only exercise the installer on a disposable hosted runner.
if ($env:GITHUB_ACTIONS -ne 'true') { return }
$installed = "$env:LOCALAPPDATA\Programs\Flumind"
$profile = "$env:LOCALAPPDATA\Flumind"
if ((Test-Path $installed) -or (Test-Path $profile)) { throw 'Installer check requires a clean user' }
$installer = Start-Process 'dist/Flumind-Setup-x64.exe' -ArgumentList '/S' -PassThru -Wait
if ($installer.ExitCode) { throw 'Setup failed' }
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Flumind'
if ((Get-ItemPropertyValue $key -Name DisplayVersion) -ne $version) { throw 'Wrong installed version' }
$zip = "$data/unzip"
[IO.Compression.ZipFile]::ExtractToDirectory("$repo/dist/Flumind-Windows-x64.zip",$zip)
foreach ($file in Get-ChildItem $zip -File -Recurse) {
    $rel = [IO.Path]::GetRelativePath($zip,$file.FullName)
    if ((Get-FileHash $file.FullName).Hash -ne (Get-FileHash "$installed/$rel").Hash) { throw "Setup mismatch: $rel" }
}
$exe = Start-Process "$installed/Flumind.exe" -PassThru
Start-Sleep -Seconds 8
$db = "$profile/Boards.sqlite"
if ($exe.HasExited -or !(Test-Path $db) -or (Get-Item $db).Length -lt 4096) { throw 'Installed app did not start' }
if (!$exe.CloseMainWindow() -or !$exe.WaitForExit(20000) -or $exe.ExitCode -ne 0) { throw 'Failed to close installed app' }
$un = Start-Process "$installed/Uninstall.exe" -ArgumentList '/S' -Wait -PassThru
Start-Sleep -Seconds 3
if ($un.ExitCode -ne 0 -or (Test-Path "$installed/Flumind.exe") -or !(Test-Path $db)) { throw 'Uninstall or data retention failed' }
Write-Host 'PASS production setup, ZIP, launch, close and uninstall'
