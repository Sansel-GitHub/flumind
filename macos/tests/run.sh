#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
data="$(mktemp -d "$PWD/build/qa.XXXXXX")"
echo "$data"
for phase in write read; do
  build/FlumindSmoke.app/Contents/MacOS/Flumind "$data" "$PWD/macos/tests/smoke.js" "$phase"
done
sips -g pixelWidth -g pixelHeight "$data/Export.png"
macos/tests/interactions.sh
