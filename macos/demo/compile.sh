#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
app=build/FlumindDemo.app
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" build/modules
(cd frontend && node_modules/.bin/vite build --mode desktop --config vite.desktop.config.js)
cp macos/Info.plist "$app/Contents/"
plutil -replace CFBundleIdentifier -string org.flumind.community.demo "$app/Contents/Info.plist"
ln -sfn "$PWD/build/web" "$app/Contents/Resources/Web"
swiftc -module-cache-path build/modules -target "$(uname -m)-apple-macos13.0" -D SMOKE macos/*.swift macos/demo/Capture.swift -o "$app/Contents/MacOS/Flumind"
