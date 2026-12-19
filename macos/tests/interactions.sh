#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
data="$(mktemp -d "$PWD/build/interaction.XXXXXX")"
echo "$data"
build/FlumindSmoke.app/Contents/MacOS/Flumind "$data" "$PWD/macos/tests/interactions.js" interactions
build/FlumindSmoke.app/Contents/MacOS/Flumind "$data" "$PWD/macos/tests/gestures.js" gestures
