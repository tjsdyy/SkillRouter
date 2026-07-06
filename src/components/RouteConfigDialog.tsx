import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { useProviders, useCreateFromPreset, useSetRouting } from "../hooks/useProviders";
import { isTauri } from "../lib/ipc";
import { api, type ConfigPatch, type ApplyBatchResult } from "../lib/api";
import {
  providerPresets,
  PRESET_CATEGORIES,
  type ProviderPreset,
  type PresetCategory,
} from "../data/providerPresets";

interface Props {
  /** 后端 agent 标识 `{platform}/{agent_name}`。 */
  agentId: string;
  agentName: string;
  currentProfileId?: string;
  onClose: () => void;
  /** true 时内联渲染（用于详情页），无遮罩、无关闭叉。 */
  inline?: boolean;
}

type Mode = "list" | "add" | "apply";

export function RouteConfigDialog({ agentId, agentName, currentProfileId, onClose, inline }: Props) {
  const { data: profiles = [] } = useProviders();
  const createMut = useCreateFromPreset();
  const routeMut = useSetRouting();

  // 初始 "add"；profiles 异步 resolve 后若有数据则切到 list（见下方 effect）。
  const [mode, setMode] = useState<Mode>("add");
  const [cat, setCat] = useState<PresetCategory | "all">("all");
  const [preset, setPreset] = useState<ProviderPreset | null>(null);
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");

  // apply 模式状态
  const [appliedProfileId, setAppliedProfileId] = useState<string | null>(null);
  const [patches, setPatches] = useState<ConfigPatch[] | null>(null);
  const [planErr, setPlanErr] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ApplyBatchResult | null>(null);
  const [writing, setWriting] = useState(false);

  const shownPresets = useMemo(
    () => (cat === "all" ? providerPresets : providerPresets.filter((p) => p.category === cat)),
    [cat],
  );

  // profiles 首次加载到数据后切到列表视图；只在 add 模式下触发，不打断用户主动的 add/apply。
  useEffect(() => {
    if (mode === "add" && profiles.length > 0) setMode("list");
    // 只依赖 profiles.length：用户手动点「+新增」后 length 不变，不会被拉回。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles.length]);

  // 进入 apply 模式后拉取 plan_overwrite 的 diff
  useEffect(() => {
    if (mode !== "apply" || !appliedProfileId) return;
    let alive = true;
    setPatches(null);
    setPlanErr(null);
    api
      .planOverwrite(appliedProfileId, [agentId])
      .then((p) => alive && setPatches(p))
      .catch((e) => alive && setPlanErr(String(e)));
    return () => {
      alive = false;
    };
  }, [mode, appliedProfileId, agentId]);

  const pickPreset = (p: ProviderPreset) => {
    setPreset(p);
    setName(p.name);
    setBaseUrl(p.baseUrl);
    setModel(p.defaultModel ?? "");
  };

  /**
   * 分配路由。
   * - 已接入的 Agent（配置已指向本地代理）：切模型只改 DB，代理动态生效，无需重写文件 → 直接关闭。
   * - 尚未接入的 Agent：进入 apply 模式写一次配置文件（base_url→代理 + 固定虚拟 key）。
   * - 取消路由 / 非 Tauri：直接关闭。
   */
  const assign = async (profileId: string | null) => {
    try {
      await routeMut.mutateAsync({ agentId, profileId });
    } catch (e) {
      setPlanErr(String(e));
      return;
    }
    if (!profileId || !isTauri()) {
      onClose();
      return;
    }
    const managed = await api.isAgentManaged(agentId).catch(() => false);
    if (managed) {
      // 已接入：DB 路由已切换，代理下次请求即走新 provider，无需写文件
      onClose();
      return;
    }
    setAppliedProfileId(profileId);
    setOutcome(null);
    setMode("apply");
  };

  const saveAndAssign = async () => {
    if (!preset || !baseUrl.trim()) return;
    try {
      const created = await createMut.mutateAsync({ preset, name, baseUrl, model, apiKey });
      await assign(created.id);
    } catch (e) {
      setPlanErr(String(e));
    }
  };

  const doApply = async (dryRun: boolean) => {
    if (!appliedProfileId || !patches) return;
    setWriting(true);
    try {
      if (!dryRun) await api.setApplyRealEnabled(true, true);
      const res = await api.applyOverwrite(appliedProfileId, patches, dryRun);
      setOutcome(res);
    } catch (e) {
      setPlanErr(String(e));
    } finally {
      // 真实写入后立即把全局开关恢复为安全默认（dry-run），避免开关泄漏影响后续操作。
      if (!dryRun) {
        try {
          await api.setApplyRealEnabled(false, false);
        } catch {
          /* 忽略恢复失败 */
        }
      }
      setWriting(false);
    }
  };

  const busy = createMut.isPending || routeMut.isPending;

  const content = (
    <>
        {!inline && (
          <div className="sr-modal-head">
            <div className="sr-modal-title">
              {mode === "apply" ? `写入 ${agentName} 配置` : `为 ${agentName} 配置路由`}
            </div>
            <button className="sr-modal-close" onClick={onClose} aria-label="关闭">
              <X size={15} strokeWidth={2} />
            </button>
          </div>
        )}

        {mode === "list" && (
          <>
            {!inline && <div className="sr-sub">选择 Provider</div>}
            {inline && (
              <div className="sr-inline-toolbar">
                <button className="sr-btn soft" onClick={() => setMode("add")}>
                  + 新增 Provider
                </button>
              </div>
            )}
            {profiles.length === 0 ? (
              <div className="sr-empty">还没有 Provider，先新增一个</div>
            ) : (
              profiles.map((p) => (
                <div
                  key={p.id}
                  className={`sr-prov-row${p.id === currentProfileId ? " active" : ""}`}
                  onClick={() => !busy && assign(p.id)}
                >
                  <span
                    className="sr-prov-dot"
                    style={{ background: p.credential_set ? "var(--green)" : "var(--amber)" }}
                  />
                  <div className="sr-prov-body">
                    <div className="sr-prov-name">{p.name}</div>
                    <div className="sr-prov-meta">
                      {(p.default_model ?? p.protocol) + " · " + p.base_url}
                    </div>
                  </div>
                  {p.id === currentProfileId && <span className="status-pill green">● 当前</span>}
                </div>
              ))
            )}
            {currentProfileId && (
              <div className="sr-prov-row" onClick={() => !busy && assign(null)}>
                <span className="sr-prov-dot" style={{ background: "var(--text-muted)" }} />
                <div className="sr-prov-body">
                  <div className="sr-prov-name">取消路由</div>
                  <div className="sr-prov-meta">清除该 Agent 的 provider 映射</div>
                </div>
              </div>
            )}
            {!inline && (
              <div className="sr-btn-row">
                <button className="sr-btn ghost" onClick={onClose}>
                  关闭
                </button>
                <button className="sr-btn primary" onClick={() => setMode("add")}>
                  + 新增 Provider
                </button>
              </div>
            )}
          </>
        )}

        {mode === "add" && (
          <>
            <div className="sr-sub">从预设新增</div>
            <div className="pills" style={{ marginBottom: "8px" }}>
              {PRESET_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  className={`pill${cat === c.id ? " active" : ""}`}
                  onClick={() => setCat(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="sr-preset-grid">
              {shownPresets.map((p) => (
                <div
                  key={p.id}
                  className={`sr-preset${preset?.id === p.id ? " active" : ""}`}
                  onClick={() => pickPreset(p)}
                >
                  <span className="sr-preset-ico" style={{ background: p.iconColor ?? "var(--accent)" }}>
                    {p.name.slice(0, 1)}
                  </span>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {p.name}
                  </span>
                </div>
              ))}
            </div>

            {preset && (
              <>
                <div className="sr-field">
                  <label>名称</label>
                  <input className="sr-input" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="sr-field">
                  <label>Base URL</label>
                  <input className="sr-input" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://..." />
                </div>
                <div className="sr-field">
                  <label>默认模型（可选）</label>
                  <input className="sr-input" value={model} onChange={(e) => setModel(e.target.value)} />
                </div>
                <div className="sr-field">
                  <label>
                    API Key{" "}
                    {preset.apiKeyUrl && (
                      <a className="sr-link" href={preset.apiKeyUrl} target="_blank" rel="noreferrer">
                        去申请 ↗
                      </a>
                    )}
                  </label>
                  <input
                    className="sr-input"
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-..."
                  />
                </div>
              </>
            )}

            <div className="sr-btn-row">
              <button className="sr-btn ghost" onClick={() => setMode(profiles.length ? "list" : "add")}>
                返回
              </button>
              <button
                className="sr-btn primary"
                disabled={!preset || !baseUrl.trim() || busy}
                onClick={saveAndAssign}
              >
                {busy ? "保存中…" : "保存并分配"}
              </button>
            </div>
          </>
        )}

        {mode === "apply" && (
          <>
            <div className="sr-sub">配置变更预览</div>
            {planErr && <div className="sr-empty">无法生成配置：{planErr}</div>}
            {!planErr && !patches && <div className="sr-empty">正在生成配置 diff…</div>}
            {!planErr && patches && patches.length === 0 && (
              <div className="sr-empty">该 Agent 暂不支持自动写入（无可用配置探针）</div>
            )}
            {patches && patches.length > 0 && (
              <DiffView patch={patches[0]} />
            )}

            {outcome && (
              <div
                className="sr-empty"
                style={{ color: outcome.failure_count ? "var(--rose)" : "var(--green)" }}
              >
                {outcome.dry_run ? "预览结果，未写入：" : "写入结果："}
                {outcome.outcomes[0]?.message ?? `${outcome.success_count} 成功 / ${outcome.failure_count} 失败`}
              </div>
            )}

            <div className="sr-btn-row">
              <button className="sr-btn ghost" onClick={onClose}>
                {outcome && !outcome.dry_run && !outcome.failure_count ? "写入完成，关闭" : "关闭"}
              </button>
              {patches && patches.length > 0 && (
                <>
                  <button className="sr-btn ghost" disabled={writing} onClick={() => doApply(true)}>
                    {writing ? "预览中…" : "仅预览，不写入"}
                  </button>
                  <button className="sr-btn primary" disabled={writing} onClick={() => doApply(false)}>
                    {writing ? "写入中…" : "写入配置文件"}
                  </button>
                </>
              )}
            </div>
          </>
        )}
    </>
  );

  if (inline) return <div className="sr-route-detail">{content}</div>;
  return (
    <div className="sr-overlay" onClick={onClose}>
      <div className="sr-modal" onClick={(e) => e.stopPropagation()}>
        {content}
      </div>
    </div>
  );
}

function DiffView({ patch }: { patch: ConfigPatch }) {
  const riskColor =
    patch.risk_level === "Risky" ? "var(--rose)" : patch.risk_level === "Caution" ? "var(--amber)" : "var(--green)";
  return (
    <div>
      <div style={{ fontSize: "10.5px", color: "var(--text-dim)", marginBottom: "6px" }}>
        {patch.agent_name} · 风险 <span style={{ color: riskColor }}>{patch.risk_level}</span>
      </div>
      <pre
        style={{
          fontFamily: "var(--mono)",
          fontSize: "10.5px",
          lineHeight: 1.5,
          background: "rgba(0,0,0,0.04)",
          borderRadius: "8px",
          padding: "10px 12px",
          maxHeight: "200px",
          overflow: "auto",
          whiteSpace: "pre-wrap",
        }}
      >
        {patch.diff_lines.map((l, i) => (
          <div
            key={i}
            style={{
              color:
                l.kind === "+" ? "var(--green)" : l.kind === "-" ? "var(--rose)" : "var(--text-dim)",
            }}
          >
            {l.kind === " " ? "  " : l.kind}
            {l.text}
          </div>
        ))}
      </pre>
    </div>
  );
}
