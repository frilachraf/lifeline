#!/usr/bin/env bash
# Drives the real app on a running emulator, next to a local Supabase.
#   apps/mobile/e2e/run.sh path/to/lifeline.apk
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
apk="$(realpath "$1")"
out="$here/../test-results"
rm -rf "$out"
mkdir -p "$out"
cd "$out"

finish() {
  adb logcat -d -b main,crash > logcat.txt || true
  adb exec-out screencap -p > last.png || true
}
trap finish EXIT

flow() { maestro test --test-output-dir "$out/maestro" "${@:2}" "$here/flows/$1.yaml"; }

# A slow machine makes parts of Android itself complain.
adb shell settings put global hide_error_dialogs 1
adb logcat -c
adb install -r "$apk"
adb push "$here/photo.jpg" /sdcard/Pictures/sea.jpg
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/sea.jpg
adb shell cmd connectivity airplane-mode enable

flow 1-offline
flow 2-widget

adb shell cmd connectivity airplane-mode disable
set -a
eval "$(node "$here/server.mjs" user)"
set +a
flow 3-sign-in -e "TEST_EMAIL=$TEST_EMAIL" -e "TEST_PASSWORD=$TEST_PASSWORD" -e "TEST_KEY=$TEST_KEY" -e "TEST_URL=$TEST_URL"
node "$here/server.mjs" expect "Winter sea"
node "$here/server.mjs" expect "First snow on the balcony"
node "$here/server.mjs" expect-file
node "$here/server.mjs" add "Written on the website"
flow 4-from-web

adb shell cmd connectivity airplane-mode enable
flow 5-while-offline
# Nothing is tapped here: the app has to notice the connection by itself.
adb shell cmd connectivity airplane-mode disable
node "$here/server.mjs" expect "Written in the tunnel"
flow 6-dark

if grep -E "FATAL EXCEPTION|ReactNativeJS: .*(TypeError|ReferenceError)" <(adb logcat -d -b main,crash); then
  echo "The app reported errors" >&2
  exit 1
fi
