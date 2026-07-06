// 把真实后端数据组装成 ModelPanel 需要的 ModelPanelData。
// 非 Tauri（浏览器预览）或后端异常时回退到 mock，保证 UI 始终可渲染。
import { useQuery } from "@tanstack/react-query";
import { isTauri } from "../lib/ipc";
import { api, agentKey, type DiscoveredAgent, type ProviderProfileDto } from "../lib/api";
import {
  modelPanelData,
  type Accent,
  type ModelPanelData,
  type RouteStatus,
} from "../data/mock";

/* ── 平台展示元信息 ── */
const PLATFORM_META: Record<string, { label: string; icon: string; accent: Accent }> = {
  claude: { label: "Claude Code", icon: "⌘", accent: "green" },
  codex: { label: "Codex CLI", icon: "⟩", accent: "accent" },
  gemini: { label: "Gemini CLI", icon: "◇", accent: "cyan" },
  openclaw: { label: "OpenClaw", icon: "⎔", accent: "accent" },
  cursor: { label: "Cursor", icon: "◆", accent: "accent" },
  continue: { label: "Continue", icon: "▷", accent: "cyan" },
  windsurf: { label: "Windsurf", icon: "≋", accent: "cyan" },
  openeva: { label: "OpenEva", icon: "◎", accent: "accent" },
  hermes: { label: "Hermes", icon: "✶", accent: "amber" },
};

function platformMeta(platform: string) {
  return PLATFORM_META[platform] ?? { label: platform, icon: "◆", accent: "muted" as Accent };
}

/** 后端 agent 状态 → 路由展示状态。 */
function toRouteStatus(s: string): RouteStatus {
  if (s === "active") return "online";
  if (s === "idle" || s === "candidate") return "standby";
  return "offline"; // offline | config_broken | 其它
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url.replace(/^https?:\/\//, "").split("/")[0] || url;
  }
}

function compact(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "m";
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "k";
  return String(n);
}

/** ring 的填充量（0..100.5，越小越满）。ratio∈[0,1]。 */
function ringOffset(ratio: number): number {
  const r = Math.max(0, Math.min(1, ratio));
  return Math.round((100.5 * (1 - r)) * 10) / 10;
}

function assemble(
  agents: DiscoveredAgent[],
  profiles: ProviderProfileDto[],
  routings: { agent_id: string; profile_id: string }[],
  usage: { input_tokens: number; output_tokens: number; cost_usd: number; request_count: number },
  mcpServerNames: string[],
): ModelPanelData {
  const profilesById = new Map(profiles.map((p) => [p.id, p]));
  const routingByAgent = new Map(routings.map((r) => [r.agent_id, r.profile_id]));

  // 只显示我们能识别的 Agent（PLATFORM_META 白名单里的）；未知平台不列出。
  const known = agents.filter((a) => Object.prototype.hasOwnProperty.call(PLATFORM_META, a.platform));

  const total = known.length;
  const onlineCount = known.filter((a) => toRouteStatus(a.status) === "online").length;
  const offlineCount = known.filter((a) => toRouteStatus(a.status) === "offline").length;
  const totalTokens = usage.input_tokens + usage.output_tokens;

  const routes = known.map((a) => {
    const meta = platformMeta(a.platform);
    const pid = routingByAgent.get(agentKey(a));
    const profile = pid ? profilesById.get(pid) : undefined;
    const provider = profile
      ? `${profile.default_model ?? profile.name} · ${hostOf(profile.base_url)}`
      : "未配置路由";
    return {
      id: agentKey(a),
      name: meta.label,
      provider,
      icon: meta.icon,
      iconAccent: meta.accent,
      status: toRouteStatus(a.status),
      profileId: pid,
    };
  });

  const uniqMcp = Array.from(new Set(mcpServerNames));
  const mcpTags =
    uniqMcp.length <= 4
      ? uniqMcp
      : [...uniqMcp.slice(0, 4), `+${uniqMcp.length - 4}`];

  return {
    stats: [
      {
        id: "active",
        label: "活跃路由",
        value: `${onlineCount} / ${total}`,
        detail: offlineCount > 0 ? `${offlineCount} 个离线` : "全部在线",
        ringText: String(onlineCount),
        dashoffset: ringOffset(total ? onlineCount / total : 0),
        color: "accent",
      },
      {
        id: "requests",
        label: "今日请求",
        value: usage.request_count.toLocaleString(),
        detail: "经本地代理",
        ringText: compact(usage.request_count),
        dashoffset: ringOffset(Math.min(usage.request_count / 500, 1)),
        color: "green",
      },
      {
        id: "tokens",
        label: "今日 Tokens",
        value: totalTokens.toLocaleString(),
        detail: `输入 ${compact(usage.input_tokens)} · 输出 ${compact(usage.output_tokens)}`,
        ringText: compact(totalTokens),
        dashoffset: ringOffset(Math.min(totalTokens / 500_000, 1)),
        color: "amber",
      },
      {
        id: "cost",
        label: "今日花费",
        value: `$${usage.cost_usd.toFixed(2)}`,
        detail: `${usage.request_count} 次请求`,
        ringText: `$${usage.cost_usd.toFixed(usage.cost_usd >= 10 ? 0 : 1)}`,
        dashoffset: ringOffset(Math.min(usage.cost_usd / 20, 1)),
        color: "cyan",
      },
    ],
    routes,
    mcpBar: {
      label: "已接入 MCP",
      tags: mcpTags,
    },
  };
}

export function useModelPanel() {
  return useQuery<ModelPanelData>({
    queryKey: ["modelPanel"],
    queryFn: async () => {
      if (!isTauri()) return modelPanelData; // 浏览器预览：mock
      const [usage, agents, profiles, routings, mcp] = await Promise.all([
        api.getUsageSummary(),
        api.listAgents(),
        api.listProviderProfiles(),
        api.listActiveRoutings(),
        api.listMcpServers(),
      ]);
      return assemble(
        agents,
        profiles,
        routings,
        usage,
        mcp.map((m) => m.server_name),
      );
    },
    refetchInterval: 15_000, // 路由/用量随代理流量变化，定时刷新
  });
}
