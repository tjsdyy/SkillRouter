import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronRight, Copy, RotateCw, Search, Star, X } from "lucide-react";
import { ACCENT_COLORS } from "../../data/mock";
import {
  useSkillsView,
  useSkillActions,
  useSkillDetail,
  type SkillItem,
  type SkillBadge,
  type BadgeState,
} from "../../hooks/useSkillsPanel";
import { useScanStatus, useRescanSkills, timeAgo } from "../../hooks/useScan";
import { api, agentKey, type RemoteSkill, type DiscoveredAgent } from "../../lib/api";
import { isTauri } from "../../lib/ipc";

/** Skill 商店服务器地址（写死）。应用商店从这里拉取技能目录。 */
const SKILL_STORE_URL = "https://clawheart.live";

const BADGE_COLOR: Record<BadgeState, string> = {
  synced: "var(--green)",
  linked: "var(--cyan)",
  real: "var(--amber)",
  broken: "var(--rose)",
  none: "var(--text-muted)",
};
const BADGE_HINT: Record<BadgeState, string> = {
  synced: "已同步（symlink→中心库）",
  linked: "链接到非中心库副本",
  real: "独立副本（未入库）",
  broken: "断链，点击修复",
  none: "未安装，点击同步",
};

type SkillTab = "local" | "store";

export function SkillsPanel() {
  const { data: view } = useSkillsView();
  const { moveToSsot, toggle, repair, uninstall, install } = useSkillActions();
  const { data: scanStatus } = useScanStatus();
  const rescan = useRescanSkills();
  const [tab, setTab] = useState<SkillTab>("store");
  const [storeCat, setStoreCat] = useState("all");
  const [query, setQuery] = useState("");
  const [selId, setSelId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // 远程 Skill 商店：地址写死，应用商店恒从服务端拉取。
  const remoteMode = tab === "store";
  const { data: remoteSkills = [], isLoading: remoteLoading } = useQuery({
    queryKey: ["remoteSkills"],
    queryFn: () => api.fetchRemoteSkills(SKILL_STORE_URL),
    enabled: isTauri(),
  });
  const remoteCats = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of remoteSkills) m.set(s.category, (m.get(s.category) ?? 0) + 1);
    return [...m.entries()].map(([id, count]) => ({ id, count }));
  }, [remoteSkills]);
  const remoteFiltered = useMemo(() => {
    const qq = query.trim().toLowerCase();
    return remoteSkills.filter((s) => {
      if (storeCat === "featured" && !s.featured) return false;
      if (storeCat !== "all" && storeCat !== "featured" && s.category !== storeCat) return false;
      if (qq && !(s.name + " " + s.description).toLowerCase().includes(qq)) return false;
      return true;
    });
  }, [remoteSkills, storeCat, query]);

  // 安装弹窗（clone 到中心库 + 同步到 Agent）用
  const [installTarget, setInstallTarget] = useState<RemoteSkill | null>(null);
  const { data: agents = [] } = useQuery({
    queryKey: ["discoveredAgents"],
    queryFn: () => (isTauri() ? api.listAgents() : ([] as DiscoveredAgent[])),
  });

  // 应用商店的分类标签（来自 catalog 技能的 category：PPT / 短视频 / UI设计 …）。
  const storeCats = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of view?.items ?? []) {
      if (s.source === "catalog") m.set(s.category, (m.get(s.category) ?? 0) + 1);
    }
    return [...m.entries()].map(([id, count]) => ({ id, count }));
  }, [view]);

  const items = useMemo(() => {
    const all = view?.items ?? [];
    const q = query.trim().toLowerCase();
    return all.filter((s) => {
      if (tab === "local" && s.source !== "local") return false;
      if (tab === "store" && s.source !== "catalog") return false;
      if (tab === "store" && storeCat === "featured" && !s.featured) return false;
      if (tab === "store" && storeCat !== "all" && storeCat !== "featured" && s.category !== storeCat) return false;
      if (q && !(s.name + " " + s.summary).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [view, tab, storeCat, query]);

  const selected = selId ? (view?.items ?? []).find((s) => s.id === selId) ?? null : null;
  const detail = useSkillDetail(selected?.source === "local" ? selected.id : null);
  const busy = moveToSsot.isPending || toggle.isPending || repair.isPending || uninstall.isPending || install.isPending;

  if (!view) return null;

  const onBadge = (skill: SkillItem, b: SkillBadge) => {
    if (busy || !skill.inSsot && b.state === "none") {
      if (b.state === "none" && !skill.inSsot) return;
    }
    if (busy) return;
    if (b.state === "broken") repair.mutate({ id: skill.id, agent: b.agent });
    else if (b.state === "synced" || b.state === "linked") toggle.mutate({ id: skill.id, agent: b.agent, enabled: false });
    else if (b.state === "none" && skill.inSsot) toggle.mutate({ id: skill.id, agent: b.agent, enabled: true });
  };
  const syncAll = (s: SkillItem) =>
    (s.badges ?? []).filter((b) => b.state === "none").forEach((b) => toggle.mutate({ id: s.id, agent: b.agent, enabled: true }));
  const doInstall = (s: SkillItem) => {
    if (s.skillMd) install.mutate({ id: s.id, content: s.skillMd });
  };

  const invokePrompt = selected ? `用「${selected.name}」帮我……（在已同步的 Agent 对话里自然语言唤起）` : "";
  const copyPrompt = () => {
    if (!invokePrompt) return;
    navigator.clipboard?.writeText(invokePrompt);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  if (selected) {
    return (
      <div className="panel active" id="panel-skills">
        <div className="sk-full">
          <SkillDetailView
            key={selected.id}
            s={selected}
            detailMd={detail.data?.skill_md ?? null}
            detailLoading={selected.source === "local" && !detail.data}
            busy={busy}
            copied={copied}
            invokePrompt={invokePrompt}
            onBack={() => setSelId(null)}
            onBadge={onBadge}
            onSyncAll={syncAll}
            onMoveToSsot={(id) => moveToSsot.mutate(id)}
            onUninstall={(id) => uninstall.mutate(id)}
            onInstall={doInstall}
            onCopy={copyPrompt}
          />
        </div>
      </div>
    );
  }

  const switchTab = (t: SkillTab) => {
    setTab(t);
    setSelId(null);
  };

  return (
    <div className="panel active" id="panel-skills">
      <div className="sk-full">
        {/* 顶部：本地 / 应用商店 */}
        <div className="sk2-bar">
          <div className="sk2-seg">
            <button className={`sk2-seg-btn${tab === "store" ? " active" : ""}`} onClick={() => switchTab("store")}>
              应用商店
            </button>
            <button className={`sk2-seg-btn${tab === "local" ? " active" : ""}`} onClick={() => switchTab("local")}>
              本地
            </button>
          </div>
          <label className="sk-search">
            <Search size={15} strokeWidth={2} aria-hidden="true" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜技能 / 能力" />
          </label>
          {tab === "local" && (
            <span className={`status-pill ${view.ssot.exists ? "green" : "accent"}`} title={view.ssot.path}>
              {view.ssot.exists ? `● 中心库 · 收录 ${view.ssot.totalSkills} 个` : "○ 中心库未建"}
            </span>
          )}
          <button className="sk-scan-btn" disabled={rescan.isPending} onClick={() => rescan.mutate()} title="重扫硬盘">
            <RotateCw size={14} strokeWidth={2} className={rescan.isPending ? "spin" : ""} aria-hidden="true" />
            {rescan.isPending ? "扫描中" : timeAgo(scanStatus?.skills_at ?? 0)}
          </button>
        </div>

        {/* 应用商店：分类标签筛选（远程模式用服务端分类）*/}
        {tab === "store" && (remoteMode ? remoteCats.length > 0 : storeCats.length > 0) && (
          <div className="pills sk-storecats">
            {!remoteMode && (
              <button className={`pill${storeCat === "featured" ? " active" : ""}`} onClick={() => setStoreCat("featured")}>
                <Star size={12} strokeWidth={2} aria-hidden="true" />
                精选
              </button>
            )}
            <button className={`pill${storeCat === "all" ? " active" : ""}`} onClick={() => setStoreCat("all")}>
              全部
            </button>
            {(remoteMode ? remoteCats : storeCats).map((c) => (
              <button key={c.id} className={`pill${storeCat === c.id ? " active" : ""}`} onClick={() => setStoreCat(c.id)}>
                {c.id}
                <span className="pill-count">{c.count}</span>
              </button>
            ))}
          </div>
        )}

        {remoteMode ? (
          remoteLoading ? (
            <div className="sr-empty" style={{ marginTop: "24px" }}>正在从服务器拉取…</div>
          ) : remoteFiltered.length === 0 ? (
            <div className="sr-empty" style={{ marginTop: "24px" }}>该分类下暂无技能</div>
          ) : (
            <div className="sk-rows sk2-list">
              {remoteFiltered.map((s) => (
                <RemoteRow key={s.id} s={s} onInstall={setInstallTarget} />
              ))}
            </div>
          )
        ) : items.length === 0 ? (
          <div className="sr-empty" style={{ marginTop: "24px" }}>
            {tab === "local" ? "本地暂无已安装技能 · 去应用商店安装" : "该分类下暂无技能"}
          </div>
        ) : (
          <div className="sk-rows sk2-list">
            {items.map((s) => {
              const c = ACCENT_COLORS[s.iconAccent];
              return (
                <button key={s.id} className="sk-row" onClick={() => setSelId(s.id)}>
                  <span className="sk-row-ico" style={{ background: c.bg, color: c.color }}>
                    {s.name.slice(0, 1)}
                  </span>
                  <div className="sk-row-body">
                    <div className="sk-row-head">
                      <span className="sk-row-name" style={{ color: c.color }}>{s.name}</span>
                      <span className={`status-pill ${s.installed ? "green" : "muted"}`}>
                        {s.installed ? "● 已安装" : "○ 未安装"}
                      </span>
                      <span className="sk-row-cat">{s.category}</span>
                    </div>
                    <p className="sk-row-summary">{s.summary}</p>
                    {s.scenes.length > 0 && (
                      <div className="cap-scenes sk-row-scenes">
                        {s.scenes.slice(0, 4).map((x) => (
                          <span key={x}>{x}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="sk-row-right">
                    {s.installed ? (
                      <span className="sk-row-meta">{s.fileCount} 文件 · {s.sizeLabel}</span>
                    ) : (
                      <button
                        className="cap-install"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          doInstall(s);
                        }}
                      >
                        安装
                      </button>
                    )}
                    <ChevronRight size={16} strokeWidth={2} className="sk-row-arrow" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {installTarget && (
        <RemoteInstallModal skill={installTarget} agents={agents} onClose={() => setInstallTarget(null)} />
      )}
    </div>
  );
}

/* ───────── 远程商店技能行（点安装 → 弹窗：克隆到中心库 + 同步到指定 Agent）───────── */
function RemoteRow({ s, onInstall }: { s: RemoteSkill; onInstall: (s: RemoteSkill) => void }) {
  return (
    <div className="sk-row" style={{ cursor: "default" }}>
      <div className="sk-row-body">
        <div className="sk-row-head">
          <span className="sk-row-name">{s.name}</span>
          {s.featured && (
            <span className="status-pill green">
              <Star size={11} strokeWidth={2} aria-hidden="true" />
              精选
            </span>
          )}
          <span className="sk-row-cat">{s.category}</span>
          {s.stars != null && s.stars > 0 && (
            <span className="sk-row-stars">
              ⭐ {s.stars >= 1000 ? `${(s.stars / 1000).toFixed(1).replace(/\.0$/, "")}k` : s.stars}
            </span>
          )}
        </div>
        <p className="sk-row-summary">{s.description || s.source_url}</p>
      </div>
      <div className="sk-row-right">
        <button className="cap-install" onClick={() => onInstall(s)}>安装</button>
      </div>
    </div>
  );
}

/* ───────── 安装弹窗：clone 到中心库 + 勾选同步到 Agent ───────── */
function RemoteInstallModal({
  skill,
  agents,
  onClose,
}: {
  skill: RemoteSkill;
  agents: DiscoveredAgent[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const tog = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const run = async () => {
    setBusy(true);
    setStatus({ ok: true, text: "克隆到中心库…" });
    try {
      const slug = await api.installRemoteSkill(skill.source_url, skill.name);
      let synced = 0;
      for (const a of sel) {
        setStatus({ ok: true, text: `同步到 ${a}…` });
        await api.toggleSkillBinding(slug, a, true).catch(() => {});
        synced++;
      }
      qc.invalidateQueries({ queryKey: ["skillsView"] });
      qc.invalidateQueries({ queryKey: ["scanStatus"] });
      setStatus({ ok: true, text: `已安装到中心库${synced ? ` · 同步 ${synced} 个 Agent` : ""}` });
    } catch (e) {
      setStatus({ ok: false, text: `失败：${String(e)}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sr-overlay" onClick={onClose}>
      <div className="sr-modal" onClick={(e) => e.stopPropagation()}>
        <div className="sr-modal-head">
          <div className="sr-modal-title">安装 {skill.name}</div>
          <button className="sr-modal-close" onClick={onClose} aria-label="关闭">
            <X size={15} strokeWidth={2} />
          </button>
        </div>
        <div className="mcp-conn">git clone · {skill.source_url}</div>
        <div className="mcp-hint" style={{ marginBottom: "10px" }}>克隆到中心库 ~/.agents/skills/，并可同步到下列 Agent（symlink）。</div>

        <div className="mcp-sec">同步到哪些 Agent（可不选，仅入中心库）</div>
        {agents.length === 0 ? (
          <div className="sr-empty">未发现 Agent</div>
        ) : (
          <div className="mcp-aselect">
            {agents.map((a) => {
              const id = agentKey(a);
              const on = sel.has(id);
              return (
                <button key={id} className={`mcp-arow${on ? " on" : ""}`} onClick={() => tog(id)}>
                  <span className="mcp-ck">{on && <Check size={11} strokeWidth={2.5} aria-hidden="true" />}</span>
                  {a.agent_name}
                </button>
              );
            })}
          </div>
        )}

        {status && (
          <div className="sr-empty" style={{ textAlign: "left", color: status.ok ? "var(--green)" : "var(--rose)", marginTop: "8px" }}>
            {status.text}
          </div>
        )}

        <div className="sr-btn-row">
          <button className="sr-btn ghost" onClick={onClose}>{status?.ok && !busy ? "完成" : "取消"}</button>
          <button className="sr-btn primary" disabled={busy} onClick={run}>
            {busy ? "安装中…" : sel.size ? `安装并同步 ${sel.size} 个` : "安装到中心库"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ───────── 详情视图（轻量淡入，不卡）───────── */
function SkillDetailView({
  s,
  detailMd,
  detailLoading,
  busy,
  copied,
  invokePrompt,
  onBack,
  onBadge,
  onSyncAll,
  onMoveToSsot,
  onUninstall,
  onInstall,
  onCopy,
}: {
  s: SkillItem;
  detailMd: string | null;
  detailLoading: boolean;
  busy: boolean;
  copied: boolean;
  invokePrompt: string;
  onBack: () => void;
  onBadge: (s: SkillItem, b: SkillBadge) => void;
  onSyncAll: (s: SkillItem) => void;
  onMoveToSsot: (id: string) => void;
  onUninstall: (id: string) => void;
  onInstall: (s: SkillItem) => void;
  onCopy: () => void;
}) {
  return (
    <div className="sk2-detail">
      <button className="sk-back" onClick={onBack}>
        <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />
        返回列表
      </button>
      <div className="sk2-detail-body">
        <div className="sk-detail-head">
          <div>
            <span className="detail-eyebrow">
              {s.category} · {s.installed ? (s.inSsot ? "中心库" : "本机") : "精选目录"}
            </span>
            <h2>{s.name}</h2>
          </div>
          <span className={`status-pill ${s.installed ? "green" : "muted"}`}>{s.installed ? "● 已安装" : "○ 未安装"}</span>
        </div>

        <div className="detail-sec">
          <h4>一句话能力</h4>
          <p>{s.summary}</p>
        </div>

        {s.scenes.length > 0 && (
          <div className="detail-sec">
            <h4>什么时候用它</h4>
            <div className="cap-scenes">
              {s.scenes.map((x) => (
                <span key={x}>{x}</span>
              ))}
            </div>
          </div>
        )}

        {!s.installed ? (
          <div className="detail-sec">
            <button className="sk-act primary" disabled={busy} onClick={() => onInstall(s)} style={{ fontSize: "12px", padding: "8px 16px" }}>
              {busy ? "安装中…" : "安装到中心库"}
            </button>
            <p style={{ fontSize: "10.5px", color: "var(--text-muted)", marginTop: "7px" }}>
              将写入 ~/.agents/skills/{s.id}/SKILL.md，安装后可一键同步到各 Agent。
            </p>
          </div>
        ) : (
          <>
            <div className="detail-sec">
              <h4>跨 Agent 同步</h4>
              <div className="sk-badges" style={{ marginBottom: "9px" }}>
                {(s.badges ?? []).length === 0 ? (
                  <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>无已发现 Agent</span>
                ) : (
                  (s.badges ?? []).map((b) => {
                    const clickable =
                      b.state === "broken" || b.state === "synced" || b.state === "linked" || (b.state === "none" && s.inSsot);
                    return (
                      <button
                        key={b.agent}
                        className={`sk-badge sk-badge-${b.state}`}
                        title={`${b.label} · ${BADGE_HINT[b.state]}`}
                        disabled={!clickable || busy}
                        onClick={() => onBadge(s, b)}
                      >
                        <span className="sk-badge-dot" style={{ background: BADGE_COLOR[b.state] }} />
                        {b.label}
                      </button>
                    );
                  })
                )}
              </div>
              <div className="sk-actions">
                {!s.inSsot && (
                  <button className="sk-act primary" disabled={busy} onClick={() => onMoveToSsot(s.id)}>
                    收入中心库
                  </button>
                )}
                {s.inSsot && (s.badges ?? []).some((b) => b.state === "none") && (
                  <button className="sk-act ghost" disabled={busy} onClick={() => onSyncAll(s)}>
                    同步到全部 Agent
                  </button>
                )}
                <button className="sk-act danger" disabled={busy} onClick={() => onUninstall(s.id)}>
                  卸载
                </button>
              </div>
            </div>

            <div className="detail-sec">
              <div className="prompt-head">
                <h4>调用提示</h4>
                <button className={`copy-btn${copied ? " done" : ""}`} onClick={onCopy}>
                  {copied ? <Check size={13} strokeWidth={2.5} aria-hidden="true" /> : <Copy size={13} strokeWidth={2} aria-hidden="true" />}
                  {copied ? "已复制" : "复制"}
                </button>
              </div>
              <div className="prompt-box">{invokePrompt}</div>
            </div>

            <div className="detail-sec" style={{ marginBottom: 0 }}>
              <h4>SKILL.md</h4>
              {detailLoading && <p style={{ fontSize: "11px", color: "var(--text-muted)" }}>加载中…</p>}
              {!detailLoading && !detailMd && <p style={{ fontSize: "11px", color: "var(--text-muted)" }}>该技能无 SKILL.md</p>}
              {detailMd && <pre className="skill-md-box tall">{detailMd}</pre>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
