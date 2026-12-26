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

failed=""
# Goes on after a problem, so that one run shows all of them.
check() { "$@" || failed="$failed\n  ${*:1:3}"; }
flow() {
  echo "=== $1"
  maestro test --test-output-dir "$out/maestro" "${@:2}" "$here/flows/$1.yaml"
}

# A slow machine makes parts of Android itself complain.
adb shell settings put global hide_error_dialogs 1
adb logcat -c
adb install -r "$apk"
adb push "$here/photo.jpg" /sdcard/Pictures/sea.jpg
adb shell content call --uri content://media --method scan_volume --arg external_primary
adb shell content query --uri content://media/external/images/media --projection _display_name | grep sea.jpg
adb shell cmd connectivity airplane-mode enable

check flow 1-offline
check flow 2-widget

adb shell cmd connectivity airplane-mode disable
set -a
eval "$(node "$here/server.mjs" user)"
set +a
check flow 3-sign-in -e "TEST_EMAIL=$TEST_EMAIL" -e "TEST_PASSWORD=$TEST_PASSWORD" -e "TEST_KEY=$TEST_KEY" -e "TEST_URL=$TEST_URL"
check node "$here/server.mjs" expect "Winter sea"
check node "$here/server.mjs" expect "First snow on the balcony"
check node "$here/server.mjs" expect-file
node "$here/server.mjs" add "Written on the website"
check flow 4-from-web

adb shell cmd connectivity airplane-mode enable
check flow 5-while-offline
# Nothing is tapped here: the app has to notice the connection by itself.
adb shell cmd connectivity airplane-mode disable
check node "$here/server.mjs" expect "Written in the tunnel"
check flow 6-dark

check flow 7-backup
# Where the person would have put it. The app keeps its own copy out of reach.
adb root
adb wait-for-device
adb shell 'cp /data/data/app.lifeline.archive/cache/backup/*.zip /sdcard/Download/'
adb shell content call --uri content://media --method scan_volume --arg external_primary
check flow 8-restore

if grep -E "FATAL EXCEPTION|ReactNativeJS: .*(TypeError|ReferenceError)" <(adb logcat -d -b main,crash); then
  echo "The app reported errors" >&2
  exit 1
fi
if [ -n "$failed" ]; then
  echo -e "Failed:$failed" >&2
  exit 1
fi
