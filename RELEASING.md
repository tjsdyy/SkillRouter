# SkillRouter 发版流程

SkillRouter 采用与 ClawHeart v2 相同的发布方式：

- macOS Apple Silicon / Intel：优先在本地 macOS 构建并上传到 GitHub Release。
- Windows x64：通过 GitHub Actions `release-windows-only.yml` 构建。
- 官网下载链接使用 GitHub Release 的稳定别名。

## 一键脚本

```bash
scripts/release.sh 0.1.0
scripts/release.sh 0.1.0 --publish
```

脚本会执行：

1. 检查 `gh`、`pnpm`、`cargo`、macOS 环境和 git 工作树。
2. 同步 `package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml` 版本号。
3. 提交并推送版本号变更。
4. 触发 GitHub Actions Windows x64 构建。
5. 本地构建 macOS Apple Silicon 和 macOS Intel dmg。
6. 等待 Windows CI 完成。
7. 上传三个稳定别名到 GitHub Release。
8. 可选 `--publish` 直接发布为 latest。

## 纯 GitHub Actions

也可以直接使用 tag 或手动 dispatch：

```bash
git tag v0.1.0
git push origin main --tags
```

或在 GitHub 页面手动运行：

```text
https://github.com/tjsdyy/SkillRouter/actions/workflows/release.yml
```

选择：

- `mode = release`
- `release_tag = v0.1.0`

## 稳定下载链接

官网使用以下永久链接：

| 平台 | URL |
|---|---|
| macOS Apple Silicon | `https://github.com/tjsdyy/SkillRouter/releases/latest/download/SkillRouter_aarch64.dmg` |
| macOS Intel | `https://github.com/tjsdyy/SkillRouter/releases/latest/download/SkillRouter_x64.dmg` |
| Windows x64 | `https://github.com/tjsdyy/SkillRouter/releases/latest/download/SkillRouter_x64-setup.exe` |

GitHub 的 `releases/latest/download/*` 会自动跳转到当前 latest release 对应资产。

## 发布前检查

```bash
pnpm lint
cargo check --manifest-path src-tauri/Cargo.toml --no-default-features --features desktop
pnpm tauri build --bundles dmg --target aarch64-apple-darwin
```

## 注意

- 当前 macOS / Windows 安装包未签名，首次打开可能出现系统安全提示。
- Windows x64 需要 GitHub Actions 跑完并创建 draft Release 后，本地脚本才会上传 mac dmg 和稳定别名。
- 如果只想验证 CI，不创建 Release，可在 `release.yml` 中手动 dispatch `mode = dry-run`。
