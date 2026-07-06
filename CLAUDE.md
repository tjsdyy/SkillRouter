# SkillRouter — 项目知识库

> 本地 AI Agent 路由中枢桌面应用（Mac/Win）。把 Claude Code / Codex / Gemini CLI / OpenClaw 等
> Agent 一键路由到任意 LLM provider（凭据入 OS Keychain），统一管理技能与 MCP server。

## 起源
从 `clawheartv2`（AI 安全网关）**干净抽取**而来：复用其 agents 发现 / providers 中转 / Keychain /
tier1 反向代理 / skills 管理，**删除**了 security 引擎、MITM 正向代理(hudsucker)、云同步。provider 预设清单
精选自 `cc-switch`。

## 技术栈
Tauri 2 + Rust（tokio / rusqlite-bundled / keyring / reqwest-rustls / axum）+ React 18 + TS + Vite 6
+ Tailwind 3 + TanStack Query 5。pnpm 构建。

## 架构

### 核心数据流（per-agent 路由 + 每 Agent 模式）
接入方式**每个 Agent 独立**：settings `agent_mode:<agent_id>` = proxy(监控) | direct(cc-switch)，
未设回退全局 `routing_mode`，再回退 proxy。每个 Agent 一个**固定虚拟 key**（active_routings.virtual_key）。
```
proxy 模式（该 Agent · 监控）:
  接入: Agent 配置 base_url=http://127.0.0.1:18650/v1, key=该 Agent 固定 key
  切模型: set_agent_routing 只改 active_routings.profile_id, key 不变 → 代理动态反查, 免重写文件
  代理: credential_router ① active_routings::get_by_virtual_key(key) → agent_id + 当前 profile
    → Keychain 真实 key → upstream+SSE
    → usage_extractor 统计(JSON: extract; 流式: accumulate_stream tee SSE) → request_logs/token_usage
    agent_id 来自路由解析(不靠 x-skillrouter-agent 头), usage 可按 Agent 拆
direct 模式（该 Agent · cc-switch）:
  resolve_target 写真实 base_url + Keychain 真实 key(明文) 进该 Agent 配置; 无监控; 切模型必重写文件
```
- `resolve_target(state, agent_id, profile_id)` 按**该 Agent** 的 `agent_routing_mode` 分流；proxy 用 `ensure_agent_key`。
- `plan_overwrite` 按 Agent 循环，各自 resolve（不同 Agent 可不同模式/不同模型）。
- credential_router 优先级：⓪ 全局 key→默认 profile(v2 遗留兼容)；**① 每 Agent key→active_routings→当前 profile(主)**；② providers.virtual_key 直查(兼容)。
- 命令：`get_agent_mode`/`set_agent_mode`（每 Agent）、`get_routing_mode`/`set_routing_mode`（全局默认）。
**同一模型(profile)可被多个 Agent 共用**：多个 active_routings 行指向同一 profile_id 即可，无需专表。

### 目录
- `src-tauri/src/`
  - `commands/` IPC 命令层（providers / agent_config / agents / skills / usage / status / assignments…）
  - `proxy/` fetch_server(反代) + credential_router + usage_extractor + normalizer（**无 MITM**）
  - `agents/` Agent 发现(scanner) + 配置探针(config_probe，读写 Agent 配置)
  - `skills/` 技能发现/SSOT/备份
  - `storage/` rusqlite + queries/（每表一文件）+ keychain.rs
  - `security/` ⚠️ 仅剩 6 个**叶子工具**(sha256/redact/injection/danger/skill_scanner/normalizer)，被 skills/proxy 复用，**不是**安全引擎
- `src/`（前端）
  - `components/panels/` ModelPanel / SkillsPanel / McpPanel（**3 Tab**，插件已砍）
  - `components/RouteConfigDialog.tsx` 路由设置弹窗（选/新增 provider + 一键写配置）
  - `lib/ipc.ts`（Tauri 检测 + 浏览器 mock 回退）/ `lib/api.ts`（命令 TS 契约）
  - `hooks/useModelPanel|useSkillsPanel|useMcpPanel|useProviders.ts`
  - `data/mock.ts`（面板数据契约 + 浏览器 mock）/ `data/providerPresets.ts`（22 个 provider 预设）

## 关键约定（删掉会犯错）
- **品牌/路径**：DB `~/.skillrouter/skillrouter.db`；Keychain 服务 `live.skillrouter.desktop`；
  虚拟 key 前缀 `sk-sr-`；反代端口 **18650**（避开 clawheart 的 19112）；日志 env `SKILLROUTER_LOG`，target `skillrouter`。
- **serde**：后端 DTO **无 `rename_all`** → JSON key 全 snake_case，与 Rust 字段名一致。
- **Tauri invoke 参数**：JS 传 camelCase（如 `profileId`），Tauri 自动映射到 Rust snake_case 参数（`profile_id`）。
  但**单参数 `id`** 不转换；**整体入参 struct（如 `input`/`patch`）**按 struct 内字段名（snake_case）。
- **前端数据模式**：每个 Panel 接 `data?` prop（优先）→ hook 真实数据 → mock 回退。`isTauri()` 为 false 时全回退 mock，所以 `pnpm dev` 浏览器预览能渲染。
- **UI 风格**：Liquid Glass 毛玻璃。设计 token 全在 `src/styles/globals.css`（极光渐变/grain/玻璃卡片/弹窗 .sr-*）。

## 构建 / 运行
```bash
pnpm install
pnpm tauri dev      # 整机（Rust + 窗口）
pnpm build          # 仅前端 tsc+vite
cd src-tauri && cargo check   # 后端类型检查
```

## 已知待办 / 坑
- **首页 = Agent tab 式（已落地）**：ModelPanel 顶部 Agent 小图标 tab 条，选中 Agent 详情内联在下方：三态状态点(managed/pending/unset)、每 Agent 接入方式 toggle(`AgentModeToggle`)、模型列表(复用 `RouteConfigDialog inline`)、取消挂载(set_agent_routing null)。仅显示已支持的 Agent；logo 真实实现照搬 cc-switch 官方图标（现用 platformMeta 占位）。
- **per-agent 路由 + 每 Agent 模式（已落地）**：见上「核心数据流」。
- **流式 token（已落地）**：fetch_server 流式分支 `relay_upstream_capturing` tee SSE，`usage_extractor::accumulate_stream` 按协议累计，流结束落 token_usage。OpenAI 流式自动注入 `stream_options.include_usage`。Claude/Gemini 原生带 usage。仅 proxy 模式有效。
- 小坑：改 `AgentModeToggle` 只持久化模式，实际重写发生在下次选模型时（resolve_target 读当前模式）。若需"切模式即重写配置"可在 set_agent_mode 后触发 apply。
- 备选未做：按模型名路由（一个 key 按 model 分流）。
- `apply_overwrite` 真实写入受 `set_apply_real_enabled` 全局门控；弹窗里真实写入后会**自动恢复**为 dry-run（防开关泄漏）。
- MCP "接入"按钮尚未真正写入 Agent 的 .mcp.json（仅展示已连接）。
- `src-tauri-cli/` 已移出 workspace（引用了已删模块），v1 不构建 CLI。
- `storage/queries/` 仍留 intercept/advisory/scan 等死代码（编译干净，待清）。
- `providers.rs` 的 `rand_hex` 熵低、virtual_key 理论可重复（继承自 clawheart，待换 OsRng）。
- 插件(Plugins)Tab 已砍（概念与技能/MCP 重叠，未想清楚）。
