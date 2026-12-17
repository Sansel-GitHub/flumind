#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
folder="$(mktemp -d "$PWD/build/demo.XXXXXX")"
echo "$folder"
build/FlumindDemo.app/Contents/MacOS/Flumind "$folder" "$PWD/macos/demo/market.js" "$@"
