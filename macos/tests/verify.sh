#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
version="$(plutil -extract CFBundleShortVersionString raw macos/Info.plist)"
base="Flumind-$version-macOS-universal"
(cd dist && shasum -a 256 -c SHA256SUMS.txt)
work="$(mktemp -d "$PWD/build/verify.XXXXXX")"
ditto -x -k "dist/$base.zip" "$work/unzip"
mkdir "$work/dmg"
hdiutil attach -readonly -nobrowse -mountpoint "$work/dmg" "dist/$base.dmg"
trap 'hdiutil detach "$work/dmg"' EXIT
test "$(readlink "$work/dmg/Applications")" = "/Applications"
test -f "$work/dmg/试用说明.txt"
ditto "$work/dmg/Flumind.app" "$work/Flumind.app"
for dir in "$work" "$work/unzip"; do
    app="$dir/Flumind.app"
    codesign --verify --deep --strict --verbose=2 "$app"
    plutil -lint "$app/Contents/Info.plist"
    lipo "$app/Contents/MacOS/Flumind" -verify_arch arm64 x86_64
    diff -qr build/web "$app/Contents/Resources/Web"
    if find "$app" \( -name '.env*' -o -name '*.sqlite*' -o -name '*.db' -o -name 'uploads' -o -name 'node_modules' \) | grep -q .; then
        echo 'Unexpected development files in package' >&2
        exit 1
    fi
done
diff -qr "$work/Flumind.app" "$work/unzip/Flumind.app"
echo "Verified app at $work/Flumind.app"
