// MCP 市场：卡片为内置精选清单（②C 决策），但「已连接」状态来自真实本机扫描 list_mcp_servers。
import { useQuery } from "@tanstack/react-query";
import { isTauri } from "../lib/ipc";
import { api } from "../lib/api";
import { mcpPanelData, type MarketplacePanelData } from "../data/mock";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function augment(connected: string[]): MarketplacePanelData {
  const connNorm = connected.map(norm);
  const isConnected = (title: string) => {
    const k = norm(title);
    return connNorm.some((c) => c === k || c.includes(k) || k.includes(c));
  };

  const cards = mcpPanelData.cards.map((c) =>
    isConnected(c.title)
      ? { ...c, action: { label: "已接入", variant: "ghost" as const } }
      : c,
  );
  const connectedCount = cards.filter((c) => c.action.label === "已接入").length;

  const stats = mcpPanelData.stats.map((s) =>
    s.id === "connected" ? { ...s, value: String(connectedCount) } : s,
  );

  return { ...mcpPanelData, stats, cards };
}

export function useMcpPanel() {
  return useQuery<MarketplacePanelData>({
    queryKey: ["mcpPanel"],
    queryFn: async () => {
      if (!isTauri()) return mcpPanelData;
      const servers = await api.listMcpServers();
      const names = Array.from(new Set(servers.map((s) => s.server_name)));
      return augment(names);
    },
  });
}
