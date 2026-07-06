import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";
import {
  ACCENT_COLORS,
  modelPanelData,
  type ModelPanelData,
  type RingStat,
  type RouteEntry,
} from "../../data/mock";
import { useModelPanel } from "../../hooks/useModelPanel";
import { useSetRouting } from "../../hooks/useProviders";
import { RouteConfigDialog } from "../RouteConfigDialog";
import { AgentIcon } from "../AgentIcon";
import { useScanStatus, useRescanAgents, timeAgo } from "../../hooks/useScan";
import { api } from "../../lib/api";
import { isTauri } from "../../lib/ipc";

const RING_STROKE: Record<RingStat["color"], string> = {
  accent: "var(--accent)",
  green: "var(--green)",
  cyan: "var(--cyan)",
  amber: "var(--amber)",
  rose: "var(--rose)",
  muted: "var(--text-muted)",
};

const VALUE_COLOR: Partial<Record<RingStat["color"], string>> = {
  accent: "var(--accent)",
  green: "var(--green)",
};

export function StatRingCard({ stat }: { stat: RingStat }) {
  return (
    <div className="stat-card">
      <div className="stat-ring">
        <svg width="40" height="40" viewBox="0 0 40 40">
          <circle cx="20" cy="20" r="16" fill="none" stroke="rgba(0,0,0,0.06)" strokeWidth="4" />
          <circle
            cx="20"
            cy="20"
            r="16"
            fill="none"
            stroke={RING_STROKE[stat.color]}
            strokeWidth="4"
            strokeDasharray="100.5"
            strokeDashoffset={stat.dashoffset}
            strokeLinecap="round"
          />
        </svg>
        <span className="stat-ring-value">{stat.ringText}</span>
      </div>
      <div className="stat-info">
        <div className="stat-label">{stat.label}</div>
        <div className="stat-number" style={VALUE_COLOR[stat.color] ? { color: VALUE_COLOR[stat.color] } : undefined}>
          {stat.value}
        </div>
        <div className="stat-detail">{stat.detail}</div>
      </div>
    </div>
  );
}

/** Agent tab：小图标 + 名字 + 三态状态点。 */
function AgentTab({ route, active, state, onClick }: { route: RouteEntry; active: boolean; state: AgentState; onClick: () => void }) {
  const c = ACCENT_COLORS[route.iconAccent];
  return (
    <div className={`md-tab${active ? " on" : ""}`} onClick={onClick}>
      <span className={`md-st ${state}`} />
      <span className="md-tab-logo" style={{ background: c.bg, color: c.color }}>
        <AgentIcon platform={route.id} label={route.name} size={18} />
      </span>
      <span className="md-tab-name">{route.name}</span>
    </div>
  );
}

type AgentState = "managed" | "pending" | "unset";
const STATE_LABEL: Record<AgentState, string> = {
  managed: "已接管 · 已写入配置",
  pending: "待写入 · 选了模型未写",
  unset: "未配置",
};

/** 每 Agent 独立的接入方式控制。 */
function AgentModeToggle({
  agentId,
  agentName,
  profileId,
  onChanged,
}: {
  agentId: string;
  agentName: string;
  profileId?: string;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<"proxy" | "direct">("proxy");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    api.getAgentMode(agentId).then((m) => alive && setMode(m)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [agentId]);
  const applyReal = async (profile: string) => {
    const patches = await api.planOverwrite(profile, [agentId]);
    if (patches.length === 0) throw new Error("该 Agent 暂不支持自动写入配置");
    await api.setApplyRealEnabled(true, true);
    try {
      const result = await api.applyOverwrite(profile, patches, false);
      if (result.failure_count > 0) {
        throw new Error(result.outcomes[0]?.message ?? "写入配置失败");
      }
    } finally {
      await api.setApplyRealEnabled(false, false).catch(() => {});
    }
  };

  const pick = async (m: "proxy" | "direct") => {
    if (busy) return;
    if (!profileId) {
      window.alert("先选择一个 Provider，再切换接入方式。");
      return;
    }
    const label = m === "proxy" ? "代理 · 监控" : "直写 · 无监控";
    if (!window.confirm(`确认将 ${agentName} 切换为「${label}」并写入配置文件？`)) return;
    setBusy(true);
    setStatus("正在写入配置…");
    try {
      await api.setAgentMode(agentId, m);
      await api.setAgentRouting(agentId, profileId);
      await applyReal(profileId);
      setMode(m);
      setStatus("已写入");
      onChanged();
    } catch (e) {
      setStatus(`失败：${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (busy || !profileId) return;
    if (!window.confirm(`确认让 ${agentName} 不接入 SkillRouter？将清除路由，并尝试还原最近一次写入前的配置。`)) return;
    setBusy(true);
    setStatus("正在取消接入…");
    try {
      await api.setAgentRouting(agentId, null);
      const batches = await api.listApplyBatches();
      let restored = false;
      for (const batch of batches) {
        const snapshots = await api.listBatchSnapshots(batch.batch_id);
        const target = snapshots.find((s) => s.agent_id === agentId && !s.rolled_back_at);
        if (!target) continue;
        await api.setApplyRealEnabled(true, true);
        try {
          const result = await api.rollbackSnapshot(target.id, false);
          restored = result.snapshots_restored > 0 && result.failures.length === 0;
        } finally {
          await api.setApplyRealEnabled(false, false).catch(() => {});
        }
        break;
      }
      setStatus(restored ? "已不接入，配置已还原" : "已不接入，未找到可还原快照");
      onChanged();
    } catch (e) {
      setStatus(`失败：${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="md-card">
      <div className="md-card-t">接入方式</div>
      <div className="seg">
        <button className={`seg-btn${!profileId ? " on" : ""}`} type="button" disabled={busy || !profileId} onClick={disconnect}>
          不接入
        </button>
        <button className={`seg-btn${profileId && mode === "proxy" ? " on" : ""}`} disabled={busy} onClick={() => pick("proxy")}>
          代理 · 监控
        </button>
        <button className={`seg-btn${profileId && mode === "direct" ? " on" : ""}`} disabled={busy} onClick={() => pick("direct")}>
          直写 · 无监控
        </button>
      </div>
      {status && <div className="md-segnote">{status}</div>}
      <div className="md-segnote">
        {mode === "proxy"
          ? "流量经本地代理转发 → 可统计 token / 费用、切模型免重写文件。适合要监控的 Agent。"
          : "把真实 base_url + 真实 key 直接写进本 Agent 配置 → 零依赖，但不监控 token、切模型每次重写文件。"}
      </div>
    </div>
  );
}

/** 选中 Agent 的内联详情：状态 + 接入方式 + 模型（复用 RouteConfigDialog）+ 取消挂载。 */
function AgentDetail({ route, onChanged }: { route: RouteEntry; onChanged: () => void }) {
  const [managed, setManaged] = useState<boolean | null>(null);

  useEffect(() => {
    if (!isTauri()) return setManaged(false);
    let alive = true;
    setManaged(null);
    api.isAgentManaged(route.id).then((m) => alive && setManaged(m)).catch(() => alive && setManaged(false));
    return () => {
      alive = false;
    };
  }, [route.id, route.profileId]);

  const state: AgentState = !route.profileId ? "unset" : managed ? "managed" : "pending";

  const c = ACCENT_COLORS[route.iconAccent];
  return (
    <div className="md-detail">
      {route.profileId && (
        <div className="md-card md-dhead">
          <span className="md-dlogo" style={{ background: c.bg, color: c.color }}>
            <AgentIcon platform={route.id} label={route.name} size={22} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="md-dname">{route.name}</div>
            <div className="md-dmeta">{route.provider}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <span className={`md-statepill ${state}`}>{STATE_LABEL[state]}</span>
          </div>
        </div>
      )}

      {route.profileId && (
        <div className="signal-flow">
          <span className="sf-node">{route.name}</span>
          <span className="sf-wire live">
            <i className="sf-pulse" />
          </span>
          <span className="sf-node sf-dest">{route.provider}</span>
        </div>
      )}

      <AgentModeToggle agentId={route.id} agentName={route.name} profileId={route.profileId} onChanged={onChanged} />

      <div className="md-card">
        <RouteConfigDialog inline agentId={route.id} agentName={route.name} currentProfileId={route.profileId} onClose={onChanged} />
      </div>
    </div>
  );
}

export function ModelPanel({ data }: { data?: ModelPanelData }) {
  const query = useModelPanel();
  const panel = data ?? query.data ?? modelPanelData;
  const { data: scanStatus } = useScanStatus();
  const rescan = useRescanAgents();
  const [selId, setSelId] = useState<string | null>(null);

  const routes = panel.routes;
  // 默认选中第一个 Agent；选中项失效时回落第一个。
  const selected = routes.find((r) => r.id === selId) ?? routes[0] ?? null;

  return (
    <div className="panel active" id="panel-model">
      <div className="section">
        <div className="section-header">
          <span className="section-title">Agents</span>
          <span style={{ fontSize: "11px", color: "var(--text-muted)", marginLeft: "8px" }}>
            仅显示已识别的 Agent · 点图标切换
          </span>
          <button
            className="sk-scan-btn"
            style={{ marginLeft: "auto" }}
            disabled={rescan.isPending}
            onClick={() => rescan.mutate()}
            title="重扫 Agent"
          >
            <RotateCw size={14} strokeWidth={2} className={rescan.isPending ? "spin" : ""} aria-hidden="true" />
            {rescan.isPending ? "扫描中" : timeAgo(scanStatus?.agents_at ?? 0)}
          </button>
        </div>

        {routes.length === 0 ? (
          <div className="sr-empty">未发现已支持的 Agent · 扫描每 60s 自动刷新</div>
        ) : (
          <>
            <div className="md-tabbar">
              {routes.map((r) => (
                <AgentTab
                  key={r.id}
                  route={r}
                  active={selected?.id === r.id}
                  state={!r.profileId ? "unset" : "managed"}
                  onClick={() => setSelId(r.id)}
                />
              ))}
            </div>
            {selected && (
              <AgentDetail
                key={selected.id}
                route={selected}
                onChanged={() => query.refetch()}
              />
            )}
          </>
        )}
      </div>

    </div>
  );
}
