/**
 * 常见 MCP 预设目录 —— 用户选预设 + 填 key 即可一键接入各 Agent。
 * 字段映射：target=arg → 追加为命令参数；target=env → 写入环境变量（http 传输时后端当作 header）。
 */
export interface McpField {
  key: string;
  label: string;
  placeholder?: string;
  secret?: boolean;
  target: "arg" | "env";
  /** target=env 时的变量名（缺省用 key）。 */
  name?: string;
}

export interface McpPreset {
  id: string;
  name: string;
  category: string;
  transport: "stdio" | "http";
  desc: string;
  official?: boolean;
  color: string;
  /** stdio 基础命令与固定参数 */
  command?: string;
  args?: string[];
  /** http 端点 */
  url?: string;
  fields: McpField[];
}

export const MCP_CATEGORIES = ["官方", "开发", "搜索", "数据", "自动化"] as const;

export const mcpCatalog: McpPreset[] = [
  {
    id: "filesystem",
    name: "Filesystem",
    category: "官方",
    transport: "stdio",
    official: true,
    color: "#6c5ce7",
    desc: "安全的本地文件读写与搜索访问。",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem"],
    fields: [{ key: "path", label: "允许访问的目录", placeholder: "/Users/you/projects", target: "arg" }],
  },
  {
    id: "github",
    name: "GitHub",
    category: "开发",
    transport: "stdio",
    color: "#111827",
    desc: "读写 issue / PR / 仓库内容。",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-github"],
    fields: [
      { key: "token", label: "GitHub Token", placeholder: "ghp_…", secret: true, target: "env", name: "GITHUB_PERSONAL_ACCESS_TOKEN" },
    ],
  },
  {
    id: "brave-search",
    name: "Brave Search",
    category: "搜索",
    transport: "stdio",
    color: "#fb542b",
    desc: "网页 / 本地搜索。",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-brave-search"],
    fields: [{ key: "key", label: "Brave API Key", placeholder: "BSA…", secret: true, target: "env", name: "BRAVE_API_KEY" }],
  },
  {
    id: "postgres",
    name: "Postgres",
    category: "数据",
    transport: "stdio",
    color: "#336791",
    desc: "只读查询数据库。",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-postgres"],
    fields: [{ key: "conn", label: "连接串", placeholder: "postgresql://user:pass@host/db", secret: true, target: "arg" }],
  },
  {
    id: "sqlite",
    name: "SQLite",
    category: "数据",
    transport: "stdio",
    color: "#0aa5b0",
    desc: "查询本地 SQLite 数据库。",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-sqlite", "--db-path"],
    fields: [{ key: "db", label: "数据库文件路径", placeholder: "/path/to/db.sqlite", target: "arg" }],
  },
  {
    id: "playwright",
    name: "Playwright",
    category: "自动化",
    transport: "stdio",
    color: "#2ea043",
    desc: "浏览器自动化 / 抓取。",
    command: "npx",
    args: ["-y", "@playwright/mcp"],
    fields: [],
  },
  {
    id: "fetch",
    name: "Fetch",
    category: "官方",
    transport: "stdio",
    official: true,
    color: "#8b5cf6",
    desc: "抓取 URL 转 markdown。",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-fetch"],
    fields: [],
  },
  {
    id: "sequential-thinking",
    name: "Sequential Thinking",
    category: "官方",
    transport: "stdio",
    official: true,
    color: "#e11d48",
    desc: "结构化多步推理。",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-sequential-thinking"],
    fields: [],
  },
];

/** 把预设 + 用户填的字段值解析成 upsert 用的 (args, env)。 */
export function resolvePreset(preset: McpPreset, values: Record<string, string>) {
  const args = [...(preset.args ?? [])];
  const env: Record<string, string> = {};
  for (const f of preset.fields) {
    const v = (values[f.key] ?? "").trim();
    if (!v) continue;
    if (f.target === "arg") args.push(v);
    else env[f.name ?? f.key] = v;
  }
  return { args, env };
}
