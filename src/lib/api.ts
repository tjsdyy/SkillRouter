// 后端 command 的 TS 契约 + 薄封装。
// 字段名与 Rust serde 输出（snake_case，无 rename_all）严格一致。
import { invoke } from "./ipc";

/* ──────────── status / usage ──────────── */
export interface StatusInfo {
  version: string;
  protected: boolean;
  agents: number;
  mcp_servers: number;
  today_requests: number;
  today_blocks: number;
  today_cost_usd: number;
  budget_limit_usd: number;
  proxy_port: number;
  ca_trusted: boolean;
  uptime_sec: number;
  bytes_in: number;
  bytes_out: number;
  last_sync_unix: number;
}

export interface UsageSummary {
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cost_usd: number;
  request_count: number;
  blocked_count: number;
}

/* ──────────── agents ──────────── */
export interface DiscoveredAgent {
  platform: string;
  agent_name: string;
  config_path: string | null;
  process_name: string | null;
  last_seen: string;
  mcp_servers: string[];
  config_hash: string | null;
  status: string; // active | config_broken | candidate | idle | offline
  discovery_signals?: string[];
}

export interface McpServerItem {
  agent_id: string;
  agent_platform: string;
  agent_name: string;
  server_name: string;
  config_path: string | null;
}

/** 用户接入的 MCP 实例（含完整连接配置 + 应用到哪些 Agent）。 */
export interface McpInstance {
  id: string;
  name: string;
  preset_id: string | null;
  transport: string; // stdio | http
  command: string | null;
  args: string[];
  url: string | null;
  env: Record<string, string>;
  agent_ids: string[];
  enabled: boolean;
}
/** 远程 Skill 商店返回的技能条目。 */
export interface RemoteSkill {
  id: string;
  name: string;
  description: string;
  zh_description?: string | null;
  category: string;
  source_url: string;
  tags: string[];
  featured: boolean;
  status?: string;
  safety_label?: string;
  scan_score?: number;
  install_command?: string | null;
  preview_url?: string | null;
  detail_url?: string | null;
  usage_guide?: string | null;
  metadata?: Record<string, unknown>;
  stars?: number | null;
}

export interface McpInstanceInput {
  id: string;
  name: string;
  preset_id?: string | null;
  transport: string;
  command?: string | null;
  args?: string[];
  url?: string | null;
  env?: Record<string, string>;
  agent_ids?: string[];
  enabled?: boolean;
}

/* ──────────── providers ──────────── */
export interface ProviderProfileDto {
  id: string;
  name: string;
  provider_kind: string;
  protocol: string;
  base_url: string;
  default_model: string | null;
  headers: unknown | null;
  virtual_key: string;
  is_default: boolean;
  enabled: boolean;
  credential_set: boolean;
  created_at: string;
  updated_at: string;
}

export interface ActiveRoutingDto {
  agent_id: string;
  profile_id: string;
  virtual_key: string;
  updated_at: string;
}

export interface CreateProfileInput {
  name: string;
  provider_kind: string;
  protocol: string;
  base_url: string;
  default_model?: string | null;
  headers?: unknown | null;
  api_key?: string | null;
  is_default?: boolean | null;
}

/* ──────────── agent config overwrite (让路由真正生效) ──────────── */
export interface DiffLine {
  kind: string; // "-" | "+" | " "
  text: string;
}
export interface ConfigPatch {
  agent_id: string;
  agent_platform: string;
  agent_name: string;
  source: unknown;
  before: string;
  after: string;
  diff_lines: DiffLine[];
  risk_level: "Safe" | "Caution" | "Risky";
}
export interface ApplyOutcomeDto {
  agent_id: string;
  agent_platform: string;
  agent_name: string;
  success: boolean;
  snapshot_id: string | null;
  config_path: string;
  message: string;
  dry_run: boolean;
}
export interface ApplyBatchResult {
  batch_id: string;
  dry_run: boolean;
  outcomes: ApplyOutcomeDto[];
  success_count: number;
  failure_count: number;
}
export interface ApplyRealStatus {
  enabled: boolean;
  forced_dry_run: boolean;
  setting_key: string;
}
export interface BatchSummaryDto {
  batch_id: string;
  profile_id: string | null;
  agent_count: number;
  applied_at: string;
  fully_rolled_back: boolean;
}
export interface SnapshotDto {
  id: string;
  batch_id: string;
  agent_id: string;
  agent_platform: string;
  config_path: string;
  applied_at: string;
  rolled_back_at: string | null;
}
export interface RollbackResult {
  batch_id: string | null;
  snapshots_total: number;
  snapshots_restored: number;
  failures: string[];
}

/* ──────────── skills ──────────── */
export type BindingKind =
  | { kind: "none" }
  | { kind: "real"; path: string; modified_unix: number }
  | { kind: "symlink"; path: string; target: string; points_to_ssot: boolean }
  | { kind: "broken"; path: string; target: string };

export interface AgentBinding {
  agent_name: string;
  binding: BindingKind;
}

export interface DiscoveredSkill {
  id: string;
  name: string;
  description: string | null;
  version: string | null;
  source_url: string | null;
  in_ssot: boolean;
  ssot_path: string | null;
  bindings: AgentBinding[];
  has_skill_md: boolean;
  file_count: number;
  total_bytes: number;
  content_hash: string | null;
  source_agent: string;
  source_path: string;
}

export interface SsotConfig {
  path: string;
  exists: boolean;
  total_skills: number;
  total_bytes: number;
}

export interface SkillFile {
  path: string;
  bytes: number;
}
export interface SkillDetail {
  meta: DiscoveredSkill;
  files: SkillFile[];
  skill_md: string | null;
  readme: string | null;
}

/** 该技能是否在任一 Agent 处于启用（real/symlink）绑定。 */
export function skillEnabled(s: DiscoveredSkill): boolean {
  return s.bindings.some((b) => b.binding.kind === "real" || b.binding.kind === "symlink");
}

/* ──────────── thin invoke wrappers ──────────── */
export const api = {
  getStatus: () => invoke<StatusInfo>("get_status"),
  getUsageSummary: () => invoke<UsageSummary>("get_usage_summary"),
  listAgents: () => invoke<DiscoveredAgent[]>("list_agents"),
  discoverAgentsNow: () => invoke<DiscoveredAgent[]>("discover_agents_now"),
  listMcpServers: (agentId?: string) =>
    invoke<McpServerItem[]>("list_mcp_servers", { agentId: agentId ?? null }),
  // MCP 实例（用户接入的，含完整配置 + 应用到哪些 Agent）
  listMcpInstances: () => invoke<McpInstance[]>("list_mcp_instances"),
  upsertMcpInstance: (input: McpInstanceInput) => invoke<McpInstance>("upsert_mcp_instance", { input }),
  setMcpInstanceEnabled: (id: string, enabled: boolean) =>
    invoke<void>("set_mcp_instance_enabled", { id, enabled }),
  deleteMcpInstance: (id: string) => invoke<void>("delete_mcp_instance", { id }),
  listProviderProfiles: () => invoke<ProviderProfileDto[]>("list_provider_profiles"),
  listActiveRoutings: () => invoke<ActiveRoutingDto[]>("list_active_routings"),
  createProviderProfile: (input: CreateProfileInput) =>
    invoke<ProviderProfileDto>("create_provider_profile", { input }),
  setProviderCredential: (profileId: string, apiKey: string) =>
    invoke<boolean>("set_provider_credential", { profileId, apiKey }),
  deleteProviderProfile: (id: string) => invoke<boolean>("delete_provider_profile", { id }),
  setAgentRouting: (agentId: string, profileId: string | null) =>
    invoke<ActiveRoutingDto | null>("set_agent_routing", { agentId, profileId }),
  discoverLocalSkills: () => invoke<DiscoveredSkill[]>("discover_local_skills"),
  toggleSkillBinding: (id: string, agent: string, enabled: boolean) =>
    invoke<DiscoveredSkill>("toggle_skill_binding", { id, agent, enabled }),
  getSsotConfig: () => invoke<SsotConfig>("get_ssot_config"),
  getLocalSkillDetail: (id: string) => invoke<SkillDetail>("get_local_skill_detail", { id }),
  ensureSsot: () => invoke<SsotConfig>("ensure_ssot"),
  moveSkillToSsot: (id: string) => invoke<DiscoveredSkill>("move_skill_to_ssot", { id }),
  uninstallSkill: (id: string) => invoke<void>("uninstall_skill", { id }),
  repairSkillBinding: (id: string, agent: string) =>
    invoke<DiscoveredSkill>("repair_skill_binding", { id, agent }),
  installCatalogSkill: (id: string, content: string) =>
    invoke<DiscoveredSkill>("install_catalog_skill", { id, content }),
  rescanSkills: () => invoke<DiscoveredSkill[]>("rescan_skills"),
  getScanStatus: () => invoke<{ agents_at: number; skills_at: number }>("get_scan_status"),
  /** 该 Agent 是否已接入（配置 base_url 已指向本地代理）。已接入则切模型无需重写文件。 */
  isAgentManaged: (agentId: string) => invoke<boolean>("is_agent_managed", { agentId }),
  /** 全局默认路由模式（新 Agent 的回退）。 */
  getRoutingMode: () => invoke<"proxy" | "direct">("get_routing_mode"),
  setRoutingMode: (mode: "proxy" | "direct") => invoke<"proxy" | "direct">("set_routing_mode", { mode }),
  /** 某 Agent 的接入方式："proxy"（监控）| "direct"（直连/无监控）。每 Agent 独立。 */
  getAgentMode: (agentId: string) => invoke<"proxy" | "direct">("get_agent_mode", { agentId }),
  setAgentMode: (agentId: string, mode: "proxy" | "direct") =>
    invoke<"proxy" | "direct">("set_agent_mode", { agentId, mode }),
  /** GitHub 备份（模型 / MCP / 中心库技能 → 私有 Gist，不含 API key）。 */
  githubBackup: (token: string) =>
    invoke<{ gist_id: string; url: string; providers: number; mcp_servers: number; skills: number }>(
      "github_backup",
      { token },
    ),
  getBackupInfo: () => invoke<{ gist_id: string | null }>("get_backup_info"),
  /** 远程 Skill 商店：从服务端拉取技能目录。 */
  getSkillStoreUrl: () => invoke<string>("get_skill_store_url"),
  setSkillStoreUrl: (url: string) => invoke<string>("set_skill_store_url", { url }),
  fetchRemoteSkills: (baseUrl?: string) =>
    invoke<RemoteSkill[]>("fetch_remote_skills", { baseUrl: baseUrl ?? null }),
  /** 远程商店点安装：git clone 源仓库到中心库，返回 slug。 */
  installRemoteSkill: (sourceUrl: string, name: string) =>
    invoke<string>("install_remote_skill", { sourceUrl, name }),
  planOverwrite: (profileId: string, agentIds: string[]) =>
    invoke<ConfigPatch[]>("plan_overwrite", { input: { profile_id: profileId, agent_ids: agentIds } }),
  applyOverwrite: (profileId: string, patches: ConfigPatch[], dryRun: boolean) =>
    invoke<ApplyBatchResult>("apply_overwrite", { input: { profile_id: profileId, patches, dry_run: dryRun } }),
  getApplyRealStatus: () => invoke<ApplyRealStatus>("get_apply_real_status"),
  setApplyRealEnabled: (enabled: boolean, acknowledged: boolean) =>
    invoke<ApplyRealStatus>("set_apply_real_enabled", { enabled, acknowledged }),
  listApplyBatches: () => invoke<BatchSummaryDto[]>("list_apply_batches"),
  listBatchSnapshots: (batchId: string) => invoke<SnapshotDto[]>("list_batch_snapshots", { batchId }),
  rollbackSnapshot: (snapshotId: string, dryRun: boolean) =>
    invoke<RollbackResult>("rollback_snapshot", { snapshotId, dryRun }),
};

/** 唯一标识一个 agent，与后端 `{platform}/{agent_name}` 约定一致。 */
export function agentKey(a: Pick<DiscoveredAgent, "platform" | "agent_name">): string {
  return `${a.platform}/${a.agent_name}`;
}
