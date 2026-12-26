#!/usr/bin/env bash
# Puts the current app code into a finished APK, when nothing native changed:
#   apps/mobile/e2e/repack.sh finished.apk new.apk
set -euo pipefail
base="$(realpath "$1")"
out="$(realpath -m "$2")"
cd "$(dirname "$0")/.."
tools="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
work="$(mktemp -d)"
mkdir -p "$work/assets" "$work/res"
NODE_ENV=production pnpm exec expo export:embed --platform android --dev false --entry-file index.ts \
  --bundle-output "$work/assets/index.android.bundle" --assets-dest "$work/res"
cp "$base" "$work/new.apk"
(cd "$work" && zip -q -d new.apk assets/index.android.bundle && zip -q -0 new.apk assets/index.android.bundle)
"$tools/zipalign" -f -p 4 "$work/new.apk" "$out"
key="$HOME/repack.keystore"
[ -f "$key" ] || keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias key \
  -keyalg RSA -validity 1000 -dname CN=test
"$tools/apksigner" sign --ks "$key" --ks-pass pass:android "$out"
