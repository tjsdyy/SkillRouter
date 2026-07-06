/**
 * SkillRouter mock data.
 *
 * Each Panel renders from one exported object so the data source can later be
 * swapped for Tauri `invoke()` calls, e.g.
 *
 *   const modelData = await invoke<ModelPanelData>("get_model_panel");
 *
 * Keep the shapes here as the contract between frontend and the Rust backend.
 */

/* ── Shared primitives ── */
export type Accent = "accent" | "green" | "cyan" | "amber" | "rose" | "muted";
export type RouteStatus = "online" | "standby" | "offline";

/** Map a logical accent name to the inline color/background the prototype uses. */
export const ACCENT_COLORS: Record<
  Accent,
  { color: string; bg: string; dim: string }
> = {
  accent: { color: "var(--accent)", bg: "var(--accent-dim)", dim: "var(--accent-dim)" },
  green: { color: "var(--green)", bg: "var(--green-dim)", dim: "var(--green-dim)" },
  cyan: { color: "var(--cyan)", bg: "var(--cyan-dim)", dim: "var(--cyan-dim)" },
  amber: { color: "var(--amber)", bg: "var(--amber-dim)", dim: "var(--amber-dim)" },
  rose: { color: "var(--rose)", bg: "var(--rose-dim)", dim: "var(--rose-dim)" },
  muted: { color: "var(--text-dim)", bg: "var(--surface-hover)", dim: "var(--surface-hover)" },
};

/* ════════════════════════ MODEL PANEL ════════════════════════ */

export interface RingStat {
  id: string;
  label: string;
  /** Big value text shown next to the ring. */
  value: string;
  /** Small caption under the value. */
  detail: string;
  /** Text inside the ring. */
  ringText: string;
  /** SVG stroke-dashoffset (0..100.5); lower = more filled. */
  dashoffset: number;
  /** Ring stroke + value text color. */
  color: Accent;
}

export interface RouteEntry {
  id: string;
  /** Engine / CLI name (e.g. "Claude Code"). */
  name: string;
  /** Backing provider line. */
  provider: string;
  /** Icon glyph + accent. */
  icon: string;
  iconAccent: Accent;
  status: RouteStatus;
  /** 当前路由到的 provider profile id（用于路由设置弹窗高亮）。 */
  profileId?: string;
}

export interface McpBarData {
  label: string;
  /** First tag is highlighted; last may be a "+N" overflow chip. */
  tags: string[];
}

export interface ModelPanelData {
  stats: RingStat[];
  routes: RouteEntry[];
  mcpBar: McpBarData;
}

export const modelPanelData: ModelPanelData = {
  stats: [
    { id: "active", label: "活跃路由", value: "5 / 7", detail: "2 个离线", ringText: "5", dashoffset: 30.2, color: "accent" },
    { id: "uptime", label: "运行时长", value: "99.2%", detail: "近 30 天", ringText: "99%", dashoffset: 10.1, color: "green" },
    { id: "tokens", label: "今日 Tokens", value: "284,320", detail: "较昨日 +12%", ringText: "284k", dashoffset: 50.3, color: "amber" },
    { id: "cost", label: "今日花费", value: "$4.28", detail: "342 次请求", ringText: "$4.3", dashoffset: 20.1, color: "cyan" },
  ],
  routes: [
    { id: "claude-code", name: "Claude Code", provider: "MiniMax M2.7 · api.minimax.io", icon: "⌘", iconAccent: "green", status: "online" },
    { id: "codex", name: "Codex CLI", provider: "OpenAI GPT-4 · api.openai.com", icon: "⟩", iconAccent: "accent", status: "online" },
    { id: "gemini", name: "Gemini CLI", provider: "Gemini 2.0 Flash · googleapis.com", icon: "◇", iconAccent: "cyan", status: "standby" },
    { id: "openclaw", name: "OpenClaw", provider: "Claude Sonnet 4 · api.anthropic.com", icon: "⎔", iconAccent: "accent", status: "offline" },
  ],
  mcpBar: {
    label: "已接入 MCP",
    tags: ["filesystem", "github", "sequential-thinking", "playwright", "+2"],
  },
};

/* ════════════════════════ SKILLS PANEL ════════════════════════ */

export interface MetricCardData {
  id: string;
  label: string;
  value: string;
  detail: string;
  /** Top accent bar color class suffix. */
  bar: "purple" | "green" | "cyan" | "amber";
  /** Optional value color override accent. */
  valueColor?: Accent;
}

export interface SkillEntry {
  id: string;
  title: string;
  desc: string;
  icon: string;
  iconAccent: Accent;
  score: number;
  version: string;
  enabled: boolean;
}

export interface SkillGroup {
  id: string;
  title: string;
  skills: SkillEntry[];
}

export interface SkillsPanelData {
  metrics: MetricCardData[];
  groups: SkillGroup[];
}

export const skillsPanelData: SkillsPanelData = {
  metrics: [
    { id: "installed", label: "已安装", value: "8", detail: "内容创作领域", bar: "purple" },
    { id: "enabled", label: "已启用", value: "5", detail: "启用率 62%", bar: "green", valueColor: "green" },
    { id: "avg", label: "平均分", value: "89.3", detail: "人工评测", bar: "cyan", valueColor: "cyan" },
    { id: "usage", label: "使用量", value: "1.2k", detail: "次 / 周", bar: "amber", valueColor: "amber" },
  ],
  groups: [
    {
      id: "content",
      title: "内容创作",
      skills: [
        { id: "ppt", title: "PPT 大师", desc: "自动生成大纲和设计的演示文稿工具", icon: "◆", iconAccent: "accent", score: 92, version: "v1.0", enabled: true },
        { id: "copy", title: "文案高手", desc: "多风格文案生成，支持 A/B 测试", icon: "◆", iconAccent: "green", score: 90, version: "v1.0", enabled: true },
        { id: "translate", title: "翻译大师", desc: "50+ 语言专业翻译，保留原文风格", icon: "◆", iconAccent: "cyan", score: 95, version: "v1.0", enabled: true },
        { id: "polish", title: "润色专家", desc: "多维度文本润色，提升可读性", icon: "◆", iconAccent: "amber", score: 91, version: "v1.0", enabled: true },
        { id: "story", title: "故事编剧", desc: "三幕结构剧本生成与叙事设计", icon: "◆", iconAccent: "muted", score: 88, version: "v1.0", enabled: false },
        { id: "title", title: "标题大师", desc: "高点击率标题生成，SEO 优化", icon: "◆", iconAccent: "muted", score: 87, version: "v1.0", enabled: false },
      ],
    },
  ],
};

/* ════════════════════ MARKETPLACE (MCP) ════════════════════ */

export interface CompactStat {
  id: string;
  value: string;
  label: string;
  valueColor?: Accent;
}

export interface FilterPill {
  id: string;
  label: string;
}

export interface RecCard {
  id: string;
  title: string;
  desc: string;
  icon: string;
  iconAccent: Accent;
  /** Numeric rating badge text (e.g. "96"). */
  badge: string;
  badgeColor: "green" | "amber";
  /** Tags; the first may be highlighted as "官方". */
  tags: { label: string; highlight?: boolean }[];
  /** Footer stat line (connections / star rating + installs). */
  stat: string;
  /** Action button label + style. */
  action: { label: string; variant: "primary" | "ghost" };
  /** Filter category id this card belongs to (for pill filtering). */
  category: string;
}

export interface MarketplacePanelData {
  stats: CompactStat[];
  filters: FilterPill[];
  cards: RecCard[];
}

export const mcpPanelData: MarketplacePanelData = {
  stats: [
    { id: "available", value: "42", label: "可用", valueColor: "accent" },
    { id: "connected", value: "6", label: "已连接", valueColor: "green" },
    { id: "curated", value: "18", label: "人工精选" },
    { id: "rating", value: "4.6", label: "平均评分" },
  ],
  filters: [
    { id: "all", label: "全部" },
    { id: "fs", label: "文件系统" },
    { id: "db", label: "数据库" },
    { id: "web", label: "Web" },
    { id: "aiml", label: "AI/ML" },
    { id: "browser", label: "浏览器" },
  ],
  cards: [
    { id: "filesystem", title: "Filesystem", desc: "安全的文件读写和搜索访问", icon: "⊙", iconAccent: "accent", badge: "96", badgeColor: "green", tags: [{ label: "官方", highlight: true }, { label: "file" }], stat: "4.2k 连接", action: { label: "接入", variant: "primary" }, category: "fs" },
    { id: "github", title: "GitHub", desc: "管理 Issues、PR 和代码仓库", icon: "⊙", iconAccent: "green", badge: "94", badgeColor: "green", tags: [{ label: "官方", highlight: true }, { label: "git" }], stat: "3.8k 连接", action: { label: "接入", variant: "primary" }, category: "web" },
    { id: "seq", title: "Seq Thinking", desc: "分步推理和问题分解", icon: "⊙", iconAccent: "cyan", badge: "93", badgeColor: "green", tags: [{ label: "官方", highlight: true }, { label: "推理" }], stat: "3.5k 连接", action: { label: "接入", variant: "primary" }, category: "aiml" },
    { id: "playwright", title: "Playwright", desc: "浏览器自动化操作和数据抓取", icon: "⊙", iconAccent: "amber", badge: "91", badgeColor: "green", tags: [{ label: "浏览器" }, { label: "自动化" }], stat: "2.1k 连接", action: { label: "详情", variant: "ghost" }, category: "browser" },
    { id: "postgres", title: "PostgreSQL", desc: "数据库查询和 Schema 探索", icon: "⊙", iconAccent: "rose", badge: "90", badgeColor: "green", tags: [{ label: "database" }, { label: "sql" }], stat: "1.6k 连接", action: { label: "详情", variant: "ghost" }, category: "db" },
    { id: "memory", title: "Memory", desc: "跨会话持久化记忆管理", icon: "⊙", iconAccent: "muted", badge: "89", badgeColor: "green", tags: [{ label: "memory" }, { label: "context" }], stat: "2.8k 连接", action: { label: "详情", variant: "ghost" }, category: "aiml" },
  ],
};

/* ════════════════════════ TABS ════════════════════════ */

export type TabId = "skills" | "model" | "agents" | "settings";

export interface TabDef {
  id: TabId;
  icon: string;
  label: string;
  badge: number;
}

export const tabs: TabDef[] = [
  { id: "skills", icon: "⊞", label: "技能库", badge: 42 },
  { id: "settings", icon: "⚙", label: "设置", badge: 0 },
];
