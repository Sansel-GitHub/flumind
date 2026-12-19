$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot/.."
$repo = (Get-Location).Path
function Invoke-Checked([string]$tool, [string[]]$arguments) {
    & $tool @arguments 2>&1 | Tee-Object -Variable output
    if ($LASTEXITCODE -ne 0) { throw "$tool failed: $LASTEXITCODE $(($output | Select-Object -Last 9) -join ' ')" }
}
$null = New-Item -Force -ItemType Directory dist,build
if (Test-Path build/win-app) { throw "Start with a clean build/win-app folder." }
Invoke-Checked node @('frontend/node_modules/vite/bin/vite.js','build','frontend','--mode','desktop','--config','frontend/vite.desktop.config.js')
Invoke-Checked node @('windows/prepare.cjs')
Invoke-Checked dotnet @('build','windows/Flumind.csproj','-c','Release','-o','build/win-app','--nologo')
Invoke-Checked dotnet @('build','windows/Flumind.csproj','-c','Debug','-p:Smoke=true','-o','build/win-test','--nologo')
$packages = (Get-Content windows/obj/project.assets.json -Raw | ConvertFrom-Json)
$nuget = $packages.packageFolders.psobject.Properties.Name | Select-Object -First 1
foreach ($dep in $packages.libraries.psobject.Properties) {
    $pkg = Join-Path $nuget $dep.Value.path
    $id = $dep.Name.Split('/')[0]
    if ($id -match 'ReferenceAssemblies') { continue }
    foreach ($item in (Get-ChildItem -File $pkg | Where-Object Name -match '^(LICENSE|NOTICE|ThirdPartyNotices)')) {
        Copy-Item $item.FullName "build/win-app/Licenses/$id-$($item.Name)"
    }
    if ($id -eq 'Microsoft.Web.WebView2') {
        foreach ($dir in @('win-app','win-test')) {
            Copy-Item "$pkg/runtimes/win-x64/native/WebView2Loader.dll" "build/$dir/WebView2Loader.dll" -Force
        }
    }
}
Copy-Item windows/Notices.txt build/win-app/Licenses/
Copy-Item windows/README.md build/win-app/README.md
$tree = "$repo/build/win-app"
$deletes = @()
foreach ($item in (Get-ChildItem $tree -Recurse -File)) {
    $file = [IO.Path]::GetRelativePath($tree, $item.FullName)
    if ($file -match '(^|\\)(\.env|node_modules|\.git)|\.(db|sqlite|pdb|cs|pem|key)$') {
        if ($file.EndsWith('.pdb')) { Remove-Item -LiteralPath $item.FullName; continue }
        throw "Unexpected file $file"
    }
    $deletes += 'Delete "$INSTDIR\' + $file + '"'
}
foreach ($item in (Get-ChildItem $tree -Recurse -Directory | Sort-Object FullName -Descending)) {
    $deletes += 'RMDir "$INSTDIR\' + [IO.Path]::GetRelativePath($tree, $item.FullName) + '"'
}
$deletes | Set-Content build/win-uninstall.nsh -Encoding utf8BOM
$compiler = "${env:ProgramFiles(x86)}\NSIS\makensis.exe"
if (!(Test-Path $compiler)) { Invoke-Checked choco @('install','nsis','--yes','--no-progress') }
$version = ([xml](Get-Content windows/Flumind.csproj -Raw)).Project.PropertyGroup.Version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid Windows version' }
Invoke-Checked $compiler @('/V2',"/DAPP_VERSION=$version",'windows\installer.nsi')
[IO.Compression.ZipFile]::CreateFromDirectory($tree, "$repo/dist/Flumind-Windows-x64.zip")
$sums = foreach ($file in 'Flumind-Setup-x64.exe','Flumind-Windows-x64.zip') {
    (Get-FileHash "dist/$file" -Algorithm SHA256).Hash.ToLowerInvariant() + "  $file"
}
[IO.File]::WriteAllText("$repo/dist/Windows-SHA256SUMS.txt", ($sums -join "`n") + "`n")
