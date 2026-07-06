#!/usr/bin/env bash
set -euo pipefail

PROFILE="${1:?keychain profile required, e.g. skillrouter}"
shift

if [ "$#" -eq 0 ]; then
  echo "usage: $0 <keychain-profile> <dmg> [dmg...]" >&2
  exit 1
fi

for dmg in "$@"; do
  [ -f "$dmg" ] || {
    echo "missing dmg: $dmg" >&2
    exit 1
  }

  echo "notarizing $dmg"
  xcrun notarytool submit "$dmg" \
    --keychain-profile "$PROFILE" \
    --wait

  echo "stapling $dmg"
  xcrun stapler staple "$dmg"
  xcrun stapler validate "$dmg"
done
