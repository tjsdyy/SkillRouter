import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, Search, X } from "lucide-react";
import { isTauri } from "../../lib/ipc";
import { api, agentKey, type DiscoveredAgent, type McpInstance, type McpInstanceInput } from "../../lib/api";
import { mcpCatalog, resolvePreset, type McpPreset } from "../../data/mcpCatalog";

/** 支持一键写入 MCP 配置的平台（与后端 mcp_file_for 对齐）。 */
const MCP_PLATFORMS = new Set(["claude", "cursor", "gemini", "openeva"]);
const PLATFORM_LABEL: Record<string, string> = {
  claude: "Claude Code",
  cursor: "Cursor",
  gemini: "Gemini CLI",
  openeva: "OpenEva",
};

type Tab = "local" | "store";

function useMcpInstances() {
  return useQuery<McpInstance[]>({
    queryKey: ["mcpInstances"],
    queryFn: async () => (isTauri() ? api.listMcpInstances() : []),
  });
}
function useSupportedAgents() {
  return useQuery<DiscoveredAgent[]>({
    queryKey: ["mcpAgents"],
    queryFn: async () => (isTauri() ? api.listAgents() : []),
    select: (rows) => rows.filter((a) => MCP_PLATFORMS.has(a.platform)),
  });
}

export function McpPanel() {
  const qc = useQueryClient();
  const { data: instances = [] } = useMcpInstances();
  const { data: agents = [] } = useSupportedAgents();
  const [tab, setTab] = useState<Tab>("local");
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<{ preset?: McpPreset; inst?: McpInstance } | null>(null);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["mcpInstances"] });
  const upsert = useMutation({ mutationFn: api.upsertMcpInstance, onSuccess: invalidate });
  const toggle = useMutation({
    mutationFn: (v: { id: string; enabled: boolean }) => api.setMcpInstanceEnabled(v.id, v.enabled),
    onSuccess: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteMcpInstance(id), onSuccess: invalidate });

  const storeCats = useMemo(() => [...new Set(mcpCatalog.map((p) => p.category))], []);
  const q = query.trim().toLowerCase();

  const storeList = mcpCatalog.filter(
    (p) => (cat === "all" || p.category === cat) && (p.name + p.desc).toLowerCase().includes(q),
  );
  const localList = instances.filter((i) => i.name.toLowerCase().includes(q));

  return (
    <div className="panel active" id="panel-mcp">
      <div className="sk-full">
        <div className="sk2-bar">
          <div className="sk2-seg">
            <button className={`sk2-seg-btn${tab === "local" ? " active" : ""}`} onClick={() => setTab("local")}>
              本地
            </button>
            <button className={`sk2-seg-btn${tab === "store" ? " active" : ""}`} onClick={() => setTab("store")}>
              应用商店
            </button>
          </div>
          <label className="sk-search">
            <Search size={15} strokeWidth={2} aria-hidden="true" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜 MCP" />
          </label>
        </div>

        {tab === "store" && (
          <div className="pills sk-storecats">
            <button className={`pill${cat === "all" ? " active" : ""}`} onClick={() => setCat("all")}>
              全部
            </button>
            {storeCats.map((c) => (
              <button key={c} className={`pill${cat === c ? " active" : ""}`} onClick={() => setCat(c)}>
                {c}
                <span className="pill-count">{mcpCatalog.filter((p) => p.category === c).length}</span>
              </button>
            ))}
          </div>
        )}

        {tab === "store" ? (
          <div className="sk-rows">
            {storeList.map((p) => {
              const need = p.fields.length ? `需要：${p.fields.map((f) => f.label).join(" / ")}` : "无需 key，直接接入";
              return (
                <button key={p.id} className="sk-row" onClick={() => setModal({ preset: p })}>
                  <span className="sk-row-ico" style={{ background: p.color }}>{p.name[0]}</span>
                  <div className="sk-row-body">
                    <div className="sk-row-head">
                      <span className="sk-row-name">{p.name}</span>
                      <span className={`badge-tp ${p.transport}`}>{p.transport}</span>
                      {p.official && <span className="badge-official">官方</span>}
                    </div>
                    <p className="sk-row-summary">{p.desc}</p>
                    <div className="sk-row-need">{need}</div>
                  </div>
                  <div className="sk-row-right">
                    <span className="cap-install">接入</span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : localList.length === 0 ? (
          <div className="sr-empty" style={{ marginTop: "24px" }}>还没接入 MCP · 去应用商店选一个</div>
        ) : (
          <div className="sk-rows">
            {localList.map((i) => {
              const preset = mcpCatalog.find((p) => p.id === i.preset_id);
              return (
                <div key={i.id} className="sk-row" onClick={() => setModal({ inst: i })}>
                  <span className="sk-row-ico" style={{ background: preset?.color ?? "#6c5ce7" }}>{i.name[0]}</span>
                  <div className="sk-row-body">
                    <div className="sk-row-head">
                      <span className="sk-row-name">{i.name}</span>
                      <span className={`badge-tp ${i.transport}`}>{i.transport}</span>
                      <span className={`status-pill ${i.enabled ? "green" : "muted"}`}>
                        {i.enabled ? "● 已启用" : "○ 已停用"}
                      </span>
                    </div>
                    <div className="mcp-agentchips">
                      应用于：
                      {i.agent_ids.length === 0 ? (
                        <span className="achip">未分配</span>
                      ) : (
                        i.agent_ids.map((a) => (
                          <span key={a} className="achip">
                            {PLATFORM_LABEL[a.split("/")[0]] ?? a}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                  <div className="sk-row-right" onClick={(e) => e.stopPropagation()}>
                    <button
                      className={`mcp-toggle${i.enabled ? " on" : ""}`}
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate({ id: i.id, enabled: !i.enabled })}
                      title={i.enabled ? "停用" : "启用"}
                    />
                    <span className="sk-row-meta" onClick={() => setModal({ inst: i })} style={{ cursor: "pointer" }}>
                      配置
                      <ChevronRight size={13} strokeWidth={2} aria-hidden="true" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modal && (
        <ConnectModal
          preset={modal.preset}
          inst={modal.inst}
          agents={agents}
          busy={upsert.isPending || remove.isPending}
          onClose={() => setModal(null)}
          onSave={(input) => upsert.mutate(input, { onSuccess: () => setModal(null) })}
          onRemove={modal.inst ? () => remove.mutate(modal.inst!.id, { onSuccess: () => setModal(null) }) : undefined}
        />
      )}
    </div>
  );
}

function ConnectModal({
  preset,
  inst,
  agents,
  busy,
  onClose,
  onSave,
  onRemove,
}: {
  preset?: McpPreset;
  inst?: McpInstance;
  agents: DiscoveredAgent[];
  busy: boolean;
  onClose: () => void;
  onSave: (input: McpInstanceInput) => void;
  onRemove?: () => void;
}) {
  const p = preset ?? mcpCatalog.find((x) => x.id === inst?.preset_id);
  const [name, setName] = useState(inst?.name ?? p?.name ?? "");
  const [values, setValues] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<Set<string>>(new Set(inst?.agent_ids ?? []));
  const editing = !!inst;
  const transport = inst?.transport ?? p?.transport ?? "stdio";
  const conn =
    transport === "http"
      ? inst?.url ?? p?.url ?? ""
      : `${inst?.command ?? p?.command ?? ""} ${(inst?.args ?? p?.args ?? []).join(" ")}`.trim();

  const togAgent = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const save = () => {
    if (editing && inst) {
      onSave({
        id: inst.id,
        name,
        preset_id: inst.preset_id,
        transport: inst.transport,
        command: inst.command,
        args: inst.args,
        url: inst.url,
        env: inst.env,
        agent_ids: [...sel],
        enabled: inst.enabled,
      });
      return;
    }
    if (!p) return;
    const { args, env } = resolvePreset(p, values);
    onSave({
      id: p.id,
      name,
      preset_id: p.id,
      transport: p.transport,
      command: p.command ?? null,
      args,
      url: p.url ?? null,
      env,
      agent_ids: [...sel],
      enabled: true,
    });
  };

  return (
    <div className="sr-overlay" onClick={onClose}>
      <div className="sr-modal" onClick={(e) => e.stopPropagation()}>
        <div className="sr-modal-head">
          <div className="sr-modal-title">
            {editing ? "配置" : "接入"} {name || p?.name}
          </div>
          <button className="sr-modal-close" onClick={onClose} aria-label="关闭">
            <X size={15} strokeWidth={2} />
          </button>
        </div>

        <div className="sr-field">
          <label>名称</label>
          <input className="sr-input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="mcp-conn">{transport} · {conn || "(stdio 本地进程)"}</div>

        {!editing &&
          (p?.fields ?? []).map((f) => (
            <div className="sr-field" key={f.key}>
              <label>{f.label}</label>
              <input
                className="sr-input"
                type={f.secret ? "password" : "text"}
                placeholder={f.placeholder}
                value={values[f.key] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              />
              {f.secret && <span className="mcp-hint">仅存本机，不外传</span>}
            </div>
          ))}
        {editing && <div className="mcp-hint" style={{ margin: "2px 0 8px" }}>如需更换 key / 连接，请删除后重新接入。</div>}

        <div className="mcp-sec">应用到哪些 Agent</div>
        {agents.length === 0 ? (
          <div className="sr-empty">未发现支持的 Agent（Claude Code / Cursor / Gemini / OpenEva）</div>
        ) : (
          <div className="mcp-aselect">
            {agents.map((a) => {
              const id = agentKey(a);
              const on = sel.has(id);
              return (
                <button key={id} className={`mcp-arow${on ? " on" : ""}`} onClick={() => togAgent(id)}>
                  <span className="mcp-ck">{on && <Check size={11} strokeWidth={2.5} aria-hidden="true" />}</span>
                  {PLATFORM_LABEL[a.platform] ?? a.agent_name}
                </button>
              );
            })}
          </div>
        )}

        <div className="sr-btn-row">
          {onRemove && (
            <button className="sr-btn ghost" style={{ color: "var(--rose)" }} disabled={busy} onClick={onRemove}>
              移除
            </button>
          )}
          <button className="sr-btn ghost" onClick={onClose}>取消</button>
          <button className="sr-btn primary" disabled={busy} onClick={save}>
            {busy ? "…" : editing ? "保存" : "接入并应用"}
          </button>
        </div>
      </div>
    </div>
  );
}
