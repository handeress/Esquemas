#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd "$(dirname "$0")/.." && pwd)"
sdk_dir="${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Define ANDROID_HOME con la ruta del SDK Android}}"
tools_dir="$sdk_dir/build-tools/35.0.0"
platform="$sdk_dir/platforms/android-35/android.jar"
output="${1:-$project_dir/build/Esquemas.apk}"
mkdir -p "$(dirname "$output")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex" "$work/assets"
cp "$project_dir"/{index.html,ui.css,drawing.js,app.js,uso.js,solicitudes.js,app.webmanifest} "$work/assets/"
cp -R "$project_dir/icons" "$work/assets/"
"$tools_dir/aapt2" compile --dir "$project_dir/android/res" -o "$work/res.zip"
"$tools_dir/aapt2" link -I "$platform" --manifest "$project_dir/android/AndroidManifest.xml" \
  --version-code "${VERSION_CODE:-4}" --version-name "$(grep -oP "VERSION_APP = '\K[\d.]+" "$project_dir/index.html")" --min-sdk-version 29 --target-sdk-version 35 \
  -A "$work/assets" -o "$work/base.apk" "$work/res.zip"

mapfile -t sources < <(find "$project_dir/android/src" -name '*.java' -print)
javac -source 8 -target 8 -Xlint:-options -classpath "$platform" -d "$work/classes" "${sources[@]}"
mapfile -t classes < <(find "$work/classes" -name '*.class' -print)
"$tools_dir/d8" --min-api 29 --lib "$platform" --output "$work/dex" "${classes[@]}"
python3 - "$work/base.apk" "$work/dex/classes.dex" <<'PY'
from sys import argv
from zipfile import ZipFile, ZIP_DEFLATED
with ZipFile(argv[1], 'a') as apk:
    apk.write(argv[2], 'classes.dex', compress_type=ZIP_DEFLATED)
PY
"$tools_dir/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"

if [[ -z "${ESQUEMAS_KEYSTORE:-}" ]]; then
  ESQUEMAS_KEYSTORE="$HOME/.android/debug.keystore"
  ESQUEMAS_KEY_ALIAS=androiddebugkey
  export ESQUEMAS_STORE_PASS=android
  if [[ ! -f "$ESQUEMAS_KEYSTORE" ]]; then
    mkdir -p "$(dirname "$ESQUEMAS_KEYSTORE")"
    keytool -genkeypair -keystore "$ESQUEMAS_KEYSTORE" -storepass:env ESQUEMAS_STORE_PASS \
      -keypass:env ESQUEMAS_STORE_PASS -alias "$ESQUEMAS_KEY_ALIAS" -keyalg RSA -keysize 2048 \
      -validity 10000 -dname "CN=Android Debug"
  fi
fi
: "${ESQUEMAS_STORE_PASS:?Define la contraseña de la firma}"
"$tools_dir/apksigner" sign --ks "$ESQUEMAS_KEYSTORE" --ks-key-alias "${ESQUEMAS_KEY_ALIAS:-esquemas}" \
  --ks-pass env:ESQUEMAS_STORE_PASS --key-pass env:ESQUEMAS_STORE_PASS --v4-signing-enabled false \
  --out "$output" "$work/aligned.apk"
"$tools_dir/apksigner" verify --verbose "$output"
