#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
version="$(plutil -extract CFBundleShortVersionString raw macos/Info.plist)"
name="Flumind-$version-macOS-universal"
mkdir -p build/modules dist
stage="$(mktemp -d "$PWD/build/release.XXXXXX")"
app="$stage/Flumind.app"
res="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$res/Licenses"
(cd frontend && node_modules/.bin/vite build --config vite.desktop.config.js --mode desktop)
cp -R build/web "$res/Web"
cp macos/Info.plist "$app/Contents/"
cp LICENSE "$res/Licenses/Flumind.txt"
cp macos/KaushanScript-OFL.txt "$res/Licenses/"
cp frontend/node_modules/remixicon/License "$res/Licenses/RemixIcon.txt"
# Resolve through each direct dependency, including pnpm's isolated installs.
(cd frontend && node --input-type=commonjs - "$res/Licenses" <<'NODE'
const {createRequire} = require('node:module');
const path = require('node:path');
const fs = require('node:fs');
const seen = new Set();
function copyNotices(name, resolver) {
    const manifest = resolver.resolve(name + '/package.json');
    if (seen.has(manifest)) return;
    seen.add(manifest);
    fs.copyFileSync(path.join(path.dirname(manifest), 'LICENSE'), path.join(process.argv[2], name + '.txt'));
    for (const dep of Object.keys(require(manifest).dependencies || {})) copyNotices(dep, createRequire(manifest));
}
for (const dep of ['html2canvas','dagre']) copyNotices(dep, require);
NODE
)
icons="build/Flumind.iconset"
mkdir -p "$icons"
for size in 16 32 128 256 512; do
    sips -z "$size" "$size" frontend/icons/icon-512.png --out "$icons/icon_${size}x${size}.png" >/dev/null
    sips -z "$((size*2))" "$((size*2))" frontend/icons/icon-512.png --out "$icons/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o "$res/Flumind.icns"
for arch in arm64 x86_64; do
    swiftc -O -module-cache-path build/modules -target "$arch-apple-macos13.0" macos/*.swift -o "build/Flumind-$arch"
done
lipo -create build/Flumind-arm64 build/Flumind-x86_64 -output "$app/Contents/MacOS/Flumind"
lipo -archs "$app/Contents/MacOS/Flumind"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict --deep --verbose=2 "$app"
cp macos/试用说明.txt "$stage/"
ln -s /Applications "$stage/Applications"
ditto -c -k --keepParent "$app" "dist/$name.zip"
hdiutil create -ov -volname "Flumind $version" -fs HFS+ -format UDZO -srcfolder "$stage" "dist/$name.dmg"
hdiutil verify "dist/$name.dmg"
cp macos/试用说明.txt dist/
(cd dist && shasum -a 256 "$name.dmg" "$name.zip" > SHA256SUMS.txt && cat SHA256SUMS.txt)
