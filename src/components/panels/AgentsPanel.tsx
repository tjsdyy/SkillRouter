import { Bot, CheckCircle2, FolderOpen, RefreshCw, TriangleAlert } from "lucide-react";

const agents = [
  {
    id: "claude",
    name: "Claude Code",
    status: "linked",
    version: "1.0.63",
    path: "~/.claude/skills",
    skills: 18,
    issues: 0,
  },
  {
    id: "codex",
    name: "Codex",
    status: "linked",
    version: "0.42.0",
    path: "~/.agents/skills",
    skills: 18,
    issues: 0,
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    status: "warning",
    version: "0.9.4",
    path: "~/.gemini/skills",
    skills: 12,
    issues: 1,
  },
  {
    id: "cursor",
    name: "Cursor",
    status: "manual",
    version: "detected",
    path: "未发现原生 skills 目录",
    skills: 0,
    issues: 0,
  },
];

const recentBindings = [
  ["guizang-ppt-skill", "Claude Code, Codex", "已同步"],
  ["magazine-web-ppt", "Claude Code", "已同步"],
  ["business-deck-builder", "Gemini CLI", "需要修复"],
  ["browser-debug", "Claude Code, Codex", "已同步"],
];

export function AgentsPanel() {
  return (
    <div className="panel active">
      <div className="agents-shell">
        <header className="agents-head">
          <div>
            <p className="sr-kicker">Local Agent Targets</p>
            <h2>本机 Agent 扫描</h2>
            <p>只扫描本机 Agent 的 skills 目录，用于把 SkillRouter 管理的真副本同步过去。</p>
          </div>
          <div className="agents-actions">
            <button type="button"><FolderOpen size={15} /> 打开真副本目录</button>
            <button className="primary" type="button"><RefreshCw size={15} /> 重新扫描</button>
          </div>
        </header>

        <section className="agents-grid">
          {agents.map((agent) => (
            <article key={agent.id} className="agent-card">
              <div className="agent-card-top">
                <div className="agent-avatar"><Bot size={18} /></div>
                <div>
                  <h3>{agent.name}</h3>
                  <p>{agent.version}</p>
                </div>
                <Status status={agent.status} />
              </div>
              <div className="agent-path">{agent.path}</div>
              <div className="agent-stats">
                <div><span>已导入</span><strong>{agent.skills}</strong></div>
                <div><span>问题</span><strong>{agent.issues}</strong></div>
              </div>
              <div className="agent-card-actions">
                <button type="button">{agent.status === "manual" ? "查看说明" : "同步全部"}</button>
                <button type="button">{agent.status === "warning" ? "修复" : "打开目录"}</button>
              </div>
            </article>
          ))}
        </section>

        <section className="agents-bottom">
          <div className="agents-panel">
            <div className="agents-panel-head">
              <h3>同步规则</h3>
              <span>SSOT</span>
            </div>
            <div className="rule-list">
              <div><span>真副本目录</span><code>~/.openeva/skills/&lt;skill-id&gt;</code></div>
              <div><span>默认安装</span><strong>优先 symlink，失败后 copy</strong></div>
              <div><span>修复策略</span><strong>断链时重建，冲突时保留用户目录并提示</strong></div>
            </div>
          </div>

          <div className="agents-panel">
            <div className="agents-panel-head">
              <h3>最近绑定</h3>
              <span>4 条</span>
            </div>
            <div className="binding-list">
              {recentBindings.map(([skill, target, state]) => (
                <div key={skill} className="binding-row">
                  <strong>{skill}</strong>
                  <span>{target}</span>
                  <em className={state === "需要修复" ? "warn" : ""}>{state}</em>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function Status({ status }: { status: string }) {
  if (status === "linked") {
    return <span className="agent-status ok"><CheckCircle2 size={14} /> linked</span>;
  }
  if (status === "warning") {
    return <span className="agent-status warn"><TriangleAlert size={14} /> repair</span>;
  }
  return <span className="agent-status muted">manual</span>;
}
