import { useEffect, useState } from "react";
import { BarChart3, Cloud, Info, X } from "lucide-react";
import { useModelPanel } from "../hooks/useModelPanel";
import { StatRingCard } from "./panels/ModelPanel";
import { api } from "../lib/api";
import { isTauri } from "../lib/ipc";

type Nav = "stats" | "backup" | "about";
const NAV: { id: Nav; label: string; icon: typeof BarChart3 }[] = [
  { id: "stats", label: "统计分析", icon: BarChart3 },
  { id: "backup", label: "GitHub 备份", icon: Cloud },
  { id: "about", label: "关于", icon: Info },
];

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [nav, setNav] = useState<Nav>("stats");
  const { data: panel } = useModelPanel();

  return (
    <div className="sr-overlay" onClick={onClose}>
      <div className="sr-modal set-modal" onClick={(e) => e.stopPropagation()}>
        <div className="sr-modal-head">
          <div className="sr-modal-title">设置</div>
          <button className="sr-modal-close" onClick={onClose} aria-label="关闭">
            <X size={15} strokeWidth={2} />
          </button>
        </div>

        <div className="set-shell">
          <nav className="set-nav">
            {NAV.map((n) => (
              <button key={n.id} className={`set-navitem${nav === n.id ? " on" : ""}`} onClick={() => setNav(n.id)}>
                <n.icon size={15} strokeWidth={2} aria-hidden="true" />
                {n.label}
              </button>
            ))}
          </nav>

          <div className="set-pane">
            {nav === "about" && (
              <>
                <div className="set-group-title">关于</div>
                <div style={{ fontSize: "11px", color: "var(--text-dim)", lineHeight: 1.6 }}>
                  SkillRouter v0.1 · 本地 AI Agent 路由中枢
                  <br />
                  反向代理 127.0.0.1:18650 · 数据存于 ~/.skillrouter
                </div>
              </>
            )}

            {nav === "stats" && (
              <>
                <div className="set-group-title">今日用量</div>
                {panel && panel.stats.length > 0 ? (
                  <div className="md-stats-grid">
                    {panel.stats.map((s) => (
                      <StatRingCard key={s.id} stat={s} />
                    ))}
                  </div>
                ) : (
                  <div className="sr-empty">暂无用量数据（代理有流量后自动统计）</div>
                )}
              </>
            )}

            {nav === "backup" && <BackupPane />}
          </div>
        </div>
      </div>
    </div>
  );
}

function BackupPane() {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [gistId, setGistId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    api.getBackupInfo().then((i) => setGistId(i.gist_id)).catch(() => {});
  }, []);

  const backup = async () => {
    if (!token.trim() || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.githubBackup(token.trim());
      setGistId(r.gist_id);
      setMsg({ ok: true, text: `已备份：模型 ${r.providers} · MCP ${r.mcp_servers} · 技能 ${r.skills} → ${r.url}` });
    } catch (e) {
      setMsg({ ok: false, text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="set-group-title">GitHub 备份</div>
      <div style={{ fontSize: "11px", color: "var(--text-dim)", lineHeight: 1.6, marginBottom: "12px" }}>
        把 <b>模型渠道 / MCP 接入 / 中心库技能</b> 打包成一个<b>私有 Gist</b>。
        <br />
        不含 API key（存于本机 Keychain，不外传）；首次创建、之后更新同一个 Gist。
      </div>

      {gistId && (
        <div className="status-pill green" style={{ marginBottom: "10px", display: "inline-block" }}>
          ● 已备份 · Gist {gistId.slice(0, 8)}…
        </div>
      )}

      <div className="sr-field">
        <label>
          GitHub Token（需 <span style={{ fontFamily: "var(--mono)" }}>gist</span> 权限）
        </label>
        <input
          className="sr-input"
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="ghp_… / github_pat_…"
        />
      </div>

      <div className="sr-btn-row" style={{ marginTop: "4px" }}>
        <a className="sr-link" href="https://github.com/settings/tokens/new?scopes=gist&description=SkillRouter" target="_blank" rel="noreferrer">
          去生成 Token ↗
        </a>
        <button className="sr-btn primary" disabled={!token.trim() || busy} onClick={backup} style={{ marginLeft: "auto" }}>
          {busy ? "备份中…" : gistId ? "更新备份" : "备份到 Gist"}
        </button>
      </div>

      {msg && (
        <div className="sr-empty" style={{ color: msg.ok ? "var(--green)" : "var(--rose)", textAlign: "left", marginTop: "10px", wordBreak: "break-all" }}>
          {msg.text}
        </div>
      )}
    </>
  );
}
