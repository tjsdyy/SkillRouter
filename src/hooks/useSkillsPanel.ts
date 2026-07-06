// 技能 Tab —— 本机技能（已安装，含 SSOT 跨 Agent 同步矩阵）+ 精选目录（可安装）合并视图。
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isTauri } from "../lib/ipc";
import { api, type DiscoveredSkill, type SkillDetail, type SsotConfig } from "../lib/api";
import { skillCatalog, FEATURED_SKILL_IDS, type CatalogSkill } from "../data/skillCatalog";
import type { Accent, MetricCardData } from "../data/mock";

export type BadgeState = "synced" | "linked" | "real" | "broken" | "none";

export interface SkillBadge {
  agent: string;
  label: string;
  state: BadgeState;
}

export interface SkillItem {
  id: string;
  name: string;
  summary: string; // 一句话能力
  category: string;
  installed: boolean;
  source: "local" | "catalog";
  scenes: string[];
  iconAccent: Accent;
  // 已安装本机技能：
  inSsot?: boolean;
  badges?: SkillBadge[];
  version?: string;
  fileCount?: number;
  sizeLabel?: string;
  // 目录技能（待安装）：
  skillMd?: string;
  featured?: boolean;
}

export interface SkillsView {
  ssot: { path: string; exists: boolean; totalSkills: number; sizeLabel: string };
  metrics: MetricCardData[];
  categories: { id: string; label: string; count: number }[];
  items: SkillItem[];
}

const ICON_ACCENTS: Accent[] = ["accent", "green", "cyan", "amber", "rose"];
const LOCAL_CAT = "本地";

const AGENT_LABELS: Record<string, string> = {
  claude: "Claude Code",
  codex: "Codex",
  cursor: "Cursor",
  gemini: "Gemini",
  windsurf: "Windsurf",
  openclaw: "OpenClaw",
  openeva: "OpenEva",
  continue: "Continue",
};
const agentLabel = (a: string) => AGENT_LABELS[a] ?? a;

function fmtBytes(n: number): string {
  if (n >= 1 << 20) return (n / (1 << 20)).toFixed(1) + "M";
  if (n >= 1 << 10) return (n / (1 << 10)).toFixed(0) + "K";
  return n + "B";
}

function bindingState(b: DiscoveredSkill["bindings"][number]["binding"]): BadgeState {
  switch (b.kind) {
    case "symlink":
      return b.points_to_ssot ? "synced" : "linked";
    case "real":
      return "real";
    case "broken":
      return "broken";
    default:
      return "none";
  }
}

function assemble(skills: DiscoveredSkill[], ssot: SsotConfig, agentPlatforms: string[]): SkillsView {
  const catalogById = new Map<string, CatalogSkill>(skillCatalog.map((c) => [c.id, c]));
  const localIds = new Set(skills.map((s) => s.id));

  // 同步矩阵列
  const agentSet = new Set<string>(agentPlatforms);
  for (const s of skills) for (const b of s.bindings) if (b.binding.kind !== "none") agentSet.add(b.agent_name);
  const agents = Array.from(agentSet).sort();

  const items: SkillItem[] = [];

  // 本机已安装技能
  skills.forEach((s, i) => {
    const cat = catalogById.get(s.id);
    const stateByAgent = new Map<string, BadgeState>();
    for (const b of s.bindings) stateByAgent.set(b.agent_name, bindingState(b.binding));
    const badges: SkillBadge[] = agents.map((a) => ({
      agent: a,
      label: agentLabel(a),
      state: stateByAgent.get(a) ?? "none",
    }));
    items.push({
      id: s.id,
      name: cat?.name ?? s.name,
      summary: cat?.summary ?? s.description ?? "（无描述）",
      category: cat?.category ?? LOCAL_CAT,
      installed: true,
      source: "local",
      scenes: cat?.scenes ?? [],
      iconAccent: ICON_ACCENTS[i % ICON_ACCENTS.length],
      inSsot: s.in_ssot,
      badges,
      version: s.version ?? "—",
      fileCount: s.file_count,
      sizeLabel: fmtBytes(s.total_bytes),
    });
  });

  // 目录中尚未安装的经典技能
  skillCatalog
    .filter((c) => !localIds.has(c.id))
    .forEach((c, i) => {
      items.push({
        id: c.id,
        name: c.name,
        summary: c.summary,
        category: c.category,
        installed: false,
        source: "catalog",
        scenes: c.scenes,
        iconAccent: ICON_ACCENTS[(skills.length + i) % ICON_ACCENTS.length],
        skillMd: c.skillMd,
        featured: FEATURED_SKILL_IDS.has(c.id),
      });
    });

  // 分类树（只列有内容的分类 + 全部）
  const catCount = new Map<string, number>();
  for (const it of items) catCount.set(it.category, (catCount.get(it.category) ?? 0) + 1);
  const orderedCats = [...new Set([...skillCatalog.map((c) => c.category), LOCAL_CAT])];
  const categories = [
    { id: "all", label: "全部", count: items.length },
    ...orderedCats.filter((c) => catCount.has(c)).map((c) => ({ id: c, label: c, count: catCount.get(c)! })),
  ];

  const installedCount = items.filter((i) => i.installed).length;
  const availableCount = items.filter((i) => !i.installed).length;
  const ssotCount = skills.filter((s) => s.in_ssot).length;
  const syncedAgents = new Set<string>();
  for (const it of items) if (it.badges) for (const b of it.badges) if (b.state === "synced" || b.state === "linked") syncedAgents.add(b.agent);

  const metrics: MetricCardData[] = [
    { id: "installed", label: "已安装", value: String(installedCount), detail: "本机技能", bar: "purple", valueColor: "accent" },
    { id: "available", label: "可安装", value: String(availableCount), detail: "精选目录", bar: "green", valueColor: "green" },
    { id: "ssot", label: "中心库", value: String(ssotCount), detail: "已收入中心库", bar: "cyan", valueColor: "cyan" },
    { id: "coverage", label: "Agent 覆盖", value: String(syncedAgents.size), detail: "已同步 Agent", bar: "amber", valueColor: "amber" },
  ];

  return {
    ssot: { path: ssot.path, exists: ssot.exists, totalSkills: ssot.total_skills, sizeLabel: fmtBytes(ssot.total_bytes) },
    metrics,
    categories,
    items,
  };
}

/** 非 Tauri（浏览器预览）下也展示目录，便于看 UI。 */
function browserView(): SkillsView {
  const items: SkillItem[] = skillCatalog.map((c, i) => ({
    id: c.id,
    name: c.name,
    summary: c.summary,
    category: c.category,
    installed: false,
    source: "catalog",
    scenes: c.scenes,
    iconAccent: ICON_ACCENTS[i % ICON_ACCENTS.length],
    skillMd: c.skillMd,
  }));
  const catCount = new Map<string, number>();
  for (const it of items) catCount.set(it.category, (catCount.get(it.category) ?? 0) + 1);
  return {
    ssot: { path: "~/.agents/skills", exists: false, totalSkills: 0, sizeLabel: "0B" },
    metrics: [
      { id: "installed", label: "已安装", value: "0", detail: "本机技能", bar: "purple", valueColor: "accent" },
      { id: "available", label: "可安装", value: String(items.length), detail: "精选目录", bar: "green", valueColor: "green" },
      { id: "ssot", label: "中心库", value: "0", detail: "已收入中心库", bar: "cyan", valueColor: "cyan" },
      { id: "coverage", label: "Agent 覆盖", value: "0", detail: "已同步 Agent", bar: "amber", valueColor: "amber" },
    ],
    categories: [
      { id: "all", label: "全部", count: items.length },
      ...[...new Set(skillCatalog.map((c) => c.category))].map((c) => ({ id: c, label: c, count: catCount.get(c) ?? 0 })),
    ],
    items,
  };
}

export function useSkillsView() {
  return useQuery<SkillsView>({
    queryKey: ["skillsView"],
    queryFn: async () => {
      if (!isTauri()) return browserView();
      const [skills, ssot, agents] = await Promise.all([
        api.discoverLocalSkills(),
        api.getSsotConfig(),
        api.listAgents().catch(() => []),
      ]);
      return assemble(skills, ssot, agents.map((a) => a.platform));
    },
    // 发现需扫文件系统较慢：缓存 + 刷新时保留旧数据，避免点击/安装时列表闪白卡顿。
    staleTime: 20_000,
    placeholderData: keepPreviousData,
  });
}

export function useSkillDetail(id: string | null) {
  return useQuery<SkillDetail | null>({
    queryKey: ["skillDetail", id],
    enabled: !!id && isTauri(),
    queryFn: async () => (id && isTauri() ? api.getLocalSkillDetail(id) : null),
  });
}

export function useSkillActions() {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["skillsView"] });
    qc.invalidateQueries({ queryKey: ["skillDetail"] });
  };

  const moveToSsot = useMutation({ mutationFn: (id: string) => api.moveSkillToSsot(id), onSuccess: invalidate });
  const toggle = useMutation({
    mutationFn: (a: { id: string; agent: string; enabled: boolean }) => api.toggleSkillBinding(a.id, a.agent, a.enabled),
    onSuccess: invalidate,
  });
  const repair = useMutation({
    mutationFn: (a: { id: string; agent: string }) => api.repairSkillBinding(a.id, a.agent),
    onSuccess: invalidate,
  });
  const uninstall = useMutation({ mutationFn: (id: string) => api.uninstallSkill(id), onSuccess: invalidate });
  const install = useMutation({
    mutationFn: (a: { id: string; content: string }) => api.installCatalogSkill(a.id, a.content),
    onSuccess: invalidate,
  });

  return { moveToSsot, toggle, repair, uninstall, install };
}
