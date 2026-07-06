#!/usr/bin/env bash
#
# SkillRouter · 一键发版脚本
#
# 调度：本地 mac 双架构 build + GitHub Actions Windows CI
# 自动：bump 版本 → commit → push → 触发 win CI → 本地 mac build
#       → 等 CI → 上传 dmg/exe + 3 个稳定别名 → 可选 publish
#
# 用法:
#   scripts/release.sh <version>            # 创建 draft Release（默认）
#   scripts/release.sh <version> --publish  # 一键 publish 为 latest

set -euo pipefail

VERSION="${1:-}"
DO_PUBLISH=false
if [ "${2:-}" = "--publish" ]; then
  DO_PUBLISH=true
fi

if [ -z "$VERSION" ]; then
  echo "用法: $0 <version> [--publish]"
  echo "例:   $0 0.1.0"
  exit 1
fi

VERSION="${VERSION#v}"
TAG="v$VERSION"
REPO="tjsdyy/SkillRouter"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

G="\033[32m"; B="\033[34m"; Y="\033[33m"; R="\033[31m"; C="\033[36m"; X="\033[0m"

log()  { printf "${B}▶${X} %s\n" "$*"; }
ok()   { printf "${G}✓${X} %s\n" "$*"; }
warn() { printf "${Y}⚠${X} %s\n" "$*"; }
err()  { printf "${R}✗${X} %s\n" "$*"; exit 1; }

cd "$ROOT"

log "Precheck"

[ "$(uname -s)" = "Darwin" ] || err "本脚本仅在 macOS 运行（mac 双架构本地 build）"
command -v gh    >/dev/null || err "缺少 gh CLI（brew install gh）"
command -v pnpm  >/dev/null || err "缺少 pnpm"
command -v cargo >/dev/null || err "缺少 cargo/rustup"

if [ -n "$(git status --porcelain)" ]; then
  err "工作树有未提交改动，请先 commit/stash"
fi

for t in aarch64-apple-darwin x86_64-apple-darwin; do
  if ! rustup target list --installed | grep -q "$t"; then
    log "安装 rustup target $t"
    rustup target add "$t"
  fi
done

BRANCH=$(git rev-parse --abbrev-ref HEAD)
if [ "$BRANCH" != "main" ]; then
  warn "当前分支不是 main（是 $BRANCH），继续？(Enter 继续 / Ctrl-C 取消)"
  read -r
fi

ok "环境就绪 · tag=$TAG · publish=$DO_PUBLISH"

log "Bump 版本号到 $VERSION"

sed -i.bak "s/\"version\": \"[^\"]*\"/\"version\": \"$VERSION\"/" \
  package.json src-tauri/tauri.conf.json
sed -i.bak "s/^version = \"[^\"]*\"$/version = \"$VERSION\"/" \
  src-tauri/Cargo.toml
rm -f package.json.bak src-tauri/tauri.conf.json.bak src-tauri/Cargo.toml.bak

for f in package.json src-tauri/tauri.conf.json; do
  grep -q "\"version\": \"$VERSION\"" "$f" || err "$f 版本号没改对"
done
grep -q "^version = \"$VERSION\"$" src-tauri/Cargo.toml || err "Cargo.toml 版本号没改对"

cargo update -p skillrouter --offline 2>/dev/null || true

if [ -n "$(git status --porcelain)" ]; then
  git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml Cargo.lock
  git commit -m "release: $TAG"
  git push origin "$BRANCH"
else
  ok "version already set to $VERSION; no commit needed"
fi

log "触发 GitHub Actions Windows build"

gh workflow run release-windows-only.yml -R "$REPO" -f "release_tag=$TAG"

sleep 5
WIN_RUN_ID=$(gh run list -R "$REPO" \
  --workflow release-windows-only.yml --limit 1 \
  --json databaseId -q '.[0].databaseId')

[ -n "$WIN_RUN_ID" ] || err "没有找到 Windows CI run"
ok "Windows CI 已启动: https://github.com/$REPO/actions/runs/$WIN_RUN_ID"

log "本地双架构 build（mac arm64 + mac x64）"

LOG_ARM="/tmp/skillrouter-release-arm64.log"
LOG_X64="/tmp/skillrouter-release-x64.log"

log "  build aarch64-apple-darwin → 日志 $LOG_ARM"
if ! pnpm tauri build --bundles app --target aarch64-apple-darwin > "$LOG_ARM" 2>&1; then
  err "mac arm64 build 失败，最后 30 行日志:
$(tail -30 "$LOG_ARM")"
fi
scripts/package-macos-dmg.sh aarch64-apple-darwin "$VERSION" aarch64 >> "$LOG_ARM" 2>&1
ok "  mac arm64 完成"

log "  build x86_64-apple-darwin → 日志 $LOG_X64"
if ! pnpm tauri build --bundles app --target x86_64-apple-darwin > "$LOG_X64" 2>&1; then
  err "mac x64 build 失败，最后 30 行日志:
$(tail -30 "$LOG_X64")"
fi
scripts/package-macos-dmg.sh x86_64-apple-darwin "$VERSION" x64 >> "$LOG_X64" 2>&1
ok "  mac x64 完成"

ARM_DMG="$ROOT/target/aarch64-apple-darwin/release/bundle/dmg/SkillRouter_${VERSION}_aarch64.dmg"
X64_DMG="$ROOT/target/x86_64-apple-darwin/release/bundle/dmg/SkillRouter_${VERSION}_x64.dmg"

[ -f "$ARM_DMG" ] || err "找不到 $ARM_DMG"
[ -f "$X64_DMG" ] || err "找不到 $X64_DMG"

ok "本地 dmg 就绪: arm64=$(du -h "$ARM_DMG" | cut -f1)  x64=$(du -h "$X64_DMG" | cut -f1)"

if [ -n "${APPLE_NOTARY_PROFILE:-}" ]; then
  log "notarize + staple mac dmg（profile=$APPLE_NOTARY_PROFILE）"
  scripts/notarize-macos-dmg.sh "$APPLE_NOTARY_PROFILE" "$ARM_DMG" "$X64_DMG"
  ok "mac dmg 已公证"
else
  warn "未设置 APPLE_NOTARY_PROFILE，跳过 macOS notarization"
fi

log "等待 Windows CI 完成…"
if ! gh run watch "$WIN_RUN_ID" -R "$REPO" --exit-status; then
  err "Windows CI 失败，查看 https://github.com/$REPO/actions/runs/$WIN_RUN_ID"
fi
ok "Windows CI 完成"

log "上传 mac dmg 到 Release"
gh release upload "$TAG" -R "$REPO" --clobber "$ARM_DMG" "$X64_DMG"
ok "mac dmg 已上传"

log "生成稳定别名"

STAGE="$(mktemp -d -t skillrouter-aliases)"
cp "$ARM_DMG" "$STAGE/SkillRouter_aarch64.dmg"
cp "$X64_DMG" "$STAGE/SkillRouter_x64.dmg"

WIN_EXE_VERSIONED="SkillRouter_${VERSION}_x64-setup.exe"
if gh release download "$TAG" -R "$REPO" -p "$WIN_EXE_VERSIONED" --output "$STAGE/$WIN_EXE_VERSIONED" 2>/dev/null; then
  cp "$STAGE/$WIN_EXE_VERSIONED" "$STAGE/SkillRouter_x64-setup.exe"
  gh release upload "$TAG" -R "$REPO" --clobber \
    "$STAGE/SkillRouter_aarch64.dmg" \
    "$STAGE/SkillRouter_x64.dmg" \
    "$STAGE/SkillRouter_x64-setup.exe"
else
  warn "没有找到 Windows versioned exe，先只上传 mac 稳定别名"
  gh release upload "$TAG" -R "$REPO" --clobber \
    "$STAGE/SkillRouter_aarch64.dmg" \
    "$STAGE/SkillRouter_x64.dmg"
fi

rm -rf "$STAGE"
ok "稳定别名已上传"

if $DO_PUBLISH; then
  log "publish Release 为 latest"
  gh release edit "$TAG" -R "$REPO" --draft=false --prerelease=false
  ok "已 publish: https://github.com/$REPO/releases/tag/$TAG"
else
  ok "Release 仍为 draft，可去 https://github.com/$REPO/releases 检查后 publish"
fi

echo ""
printf "${C}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${X}\n"
printf "${G}✓${X} SkillRouter $TAG 发布流程完成\n"
echo ""
echo "  Release: https://github.com/$REPO/releases/tag/$TAG"
echo "  稳定下载链接："
echo "    https://github.com/$REPO/releases/latest/download/SkillRouter_aarch64.dmg"
echo "    https://github.com/$REPO/releases/latest/download/SkillRouter_x64.dmg"
echo "    https://github.com/$REPO/releases/latest/download/SkillRouter_x64-setup.exe"
printf "${C}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${X}\n"
