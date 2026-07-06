<div align="center">

# SkillRouter

**本地 AI Agent 路由中枢**

把 Claude Code / Codex / Gemini CLI / OpenClaw 一键路由到任意 LLM provider · 凭据入 OS Keychain

[![Tauri](https://img.shields.io/badge/Tauri-2.0-FFC131?logo=tauri)](https://tauri.app)
[![Rust](https://img.shields.io/badge/Rust-stable-orange?logo=rust)](https://www.rust-lang.org)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)](https://react.dev)

</div>

---

## 是什么

SkillRouter 是一个**本地常驻**的 AI Agent 资源路由中枢。把散落在各个 CLI Agent 里的配置统一到一个
毛玻璃图形界面：给每个 Agent 选用哪个 LLM provider/模型，管理技能(skills)与 MCP server。

- **统一路由**：本地反向代理（`127.0.0.1:18650`），Agent 拿到的是虚拟 key（`sk-sr-xxx`），真实 API key 100% 入 OS Keychain
- **一键覆盖**：自动改写 Agent 配置指向本地代理（dry-run 预览 + diff + 回滚）
- **真实用量**：经代理统计今日 token / 费用 / 请求数
- **零云端依赖**：数据停留本机 SQLite（`~/.skillrouter/`）

## 三个工具页

| Tab | 能力 |
|---|---|
| 🧠 **模型** | Agent → provider 路由映射 · 在线状态 · token/费用统计 · 新增 provider（22 个预设）· 一键写配置 |
| ⊞ **技能** | 扫描本机 `~/.agents/skills` 与各 Agent skills 目录 · 启用/停用 |
| ⊙ **MCP** | 精选 MCP server 市场 · 真实已连接标注 |

## 从源码运行

```bash
# 工具链：Rust stable + Node 20+ + pnpm
pnpm install
pnpm tauri dev          # 开发模式（整机）
pnpm tauri build        # 构建当前平台安装包（dmg / nsis）
```

## 技术栈

Tauri 2 + Rust（tokio / rusqlite / keyring / reqwest / axum）+ React 18 + TypeScript + Vite 6
+ Tailwind 3 + TanStack Query。详见 [CLAUDE.md](./CLAUDE.md)。

## 致谢

- 后端骨架抽取自 [clawheartv2](https://github.com/tjsdyy/clawheartv2)（去除安全引擎/MITM）
- provider 预设清单精选自 [cc-switch](https://github.com/farion1231/cc-switch)

## License

Apache License 2.0
