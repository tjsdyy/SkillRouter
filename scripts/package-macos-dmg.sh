#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:?target required, e.g. aarch64-apple-darwin}"
VERSION="${2:?version required, e.g. 0.1.0}"
ARCH_LABEL="${3:?arch label required, e.g. aarch64 or x64}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/target/$TARGET/release/bundle/macos/SkillRouter.app"
OUT_DIR="$ROOT/target/$TARGET/release/bundle/dmg"
OUT="$OUT_DIR/SkillRouter_${VERSION}_${ARCH_LABEL}.dmg"
STAGE="$(mktemp -d -t skillrouter-dmg-stage)"

cleanup() {
  rm -rf "$STAGE"
}
trap cleanup EXIT

[ -d "$APP" ] || {
  echo "missing app bundle: $APP" >&2
  exit 1
}

codesign --force --deep --sign - "$APP"
codesign --verify --deep --strict --verbose=2 "$APP"

mkdir -p "$OUT_DIR"
cp -R "$APP" "$STAGE/SkillRouter.app"
ln -s /Applications "$STAGE/Applications"

rm -f "$OUT"
hdiutil create \
  -volname "SkillRouter" \
  -srcfolder "$STAGE" \
  -ov \
  -format UDZO \
  "$OUT"

echo "$OUT"
