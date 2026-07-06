// 手动扫描 + 上次扫描时间。读缓存提速，点扫描才真扫盘。
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isTauri } from "../lib/ipc";
import { api } from "../lib/api";

export function useScanStatus() {
  return useQuery({
    queryKey: ["scanStatus"],
    queryFn: async () => (isTauri() ? api.getScanStatus() : { agents_at: 0, skills_at: 0 }),
    refetchInterval: 30_000,
  });
}

/** 重扫技能：强制刷新缓存并刷新相关视图。 */
export function useRescanSkills() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.rescanSkills(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["skillsView"] });
      qc.invalidateQueries({ queryKey: ["skillDetail"] });
      qc.invalidateQueries({ queryKey: ["scanStatus"] });
    },
  });
}

/** 重扫 Agent：强制刷新缓存并刷新模型/MCP 视图。 */
export function useRescanAgents() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.discoverAgentsNow(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["modelPanel"] });
      qc.invalidateQueries({ queryKey: ["mcpPanel"] });
      qc.invalidateQueries({ queryKey: ["scanStatus"] });
    },
  });
}

/** unix 秒 → "X 前"。 */
export function timeAgo(unix: number): string {
  if (!unix) return "未扫描";
  const now = Math.floor(Date.now() / 1000);
  const d = Math.max(0, now - unix);
  if (d < 60) return "刚刚";
  if (d < 3600) return `${Math.floor(d / 60)} 分钟前`;
  if (d < 86400) return `${Math.floor(d / 3600)} 小时前`;
  return `${Math.floor(d / 86400)} 天前`;
}
