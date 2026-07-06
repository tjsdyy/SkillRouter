import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type DiscoveredSkill, type RemoteSkill } from "../../lib/api";
import { isTauri } from "../../lib/ipc";

const DEFAULT_STORE_URL = "https://clawheart.live";
const TAG_LABELS: Record<string, string> = {
  "ai-agent": "AI Agent",
  "agent-architecture": "Agent 架构",
  "api": "API 集成",
  "automation": "自动化",
  "backend": "后端",
  "blockchain": "区块链",
  "browser-automation": "浏览器自动化",
  "content-media": "内容媒体",
  "crypto": "加密资产",
  "data-analytics": "数据分析",
  "defi": "DeFi",
  "development-engineering": "开发工程",
  "devops": "DevOps",
  "docs": "文档",
  "finance-accounting": "财务金融",
  "frontend": "前端",
  "knowledge-management": "知识管理",
  "marketing": "营销",
  "memory-management": "记忆管理",
  "office": "办公",
  "operations": "运营",
  "productivity": "效率",
  "project-program-management": "项目管理",
  "sales": "销售",
  "security": "安全",
  "testing": "测试",
  "web3": "Web3",
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 3);
}

function slugify(name: string) {
  return name
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function compactNumber(value?: number | null) {
  if (!value) return "0";
  if (value >= 10000) return `${(value / 10000).toFixed(1).replace(/\.0$/, "")}w`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(value);
}

function subcategoryOf(skill: RemoteSkill): string | null {
  const tag = skill.tags?.find(Boolean);
  if (!tag) {
    const original = skill.metadata?.original_category;
    return typeof original === "string" && original !== skill.category && original !== "专业技能" ? original : null;
  }
  return TAG_LABELS[tag] ?? tag.replace(/-/g, " ");
}

function sourceKeys(skill: Pick<RemoteSkill, "source_url" | "detail_url" | "preview_url">) {
  return [skill.source_url, skill.detail_url, skill.preview_url].filter((url): url is string => !!url);
}

function guideText(skill: RemoteSkill | null) {
  if (!skill) return "";
  return (skill.usage_guide || skill.description || skill.zh_description || "暂无使用说明。")
    .replace(/^#+\s*使用说明\s*/i, "")
    .replace(/^使用说明\s*/i, "")
    .trim();
}

export function SkillStorePanel() {
  const [storeUrl, setStoreUrl] = useState(DEFAULT_STORE_URL);
  const [skills, setSkills] = useState<RemoteSkill[]>([]);
  const [localSkills, setLocalSkills] = useState<DiscoveredSkill[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedSubcategory, setSelectedSubcategory] = useState("");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(() => new Set());
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"guide" | "preview">("guide");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      if (!isTauri()) {
        const res = await fetch(`${DEFAULT_STORE_URL}/api/skills?limit=1000`);
        const data = await res.json();
        setSkills(data.skills ?? []);
        return;
      }

      const savedUrl = await api.getSkillStoreUrl().catch(() => "");
      const baseUrl = savedUrl || DEFAULT_STORE_URL;
      if (!savedUrl) await api.setSkillStoreUrl(baseUrl).catch(() => undefined);
      setStoreUrl(baseUrl);
      const [remote, local] = await Promise.all([
        api.fetchRemoteSkills(baseUrl),
        api.rescanSkills().catch(() => [] as DiscoveredSkill[]),
      ]);
      setSkills(remote);
      setLocalSkills(local);
    } catch (error) {
      setMessage(`拉取失败：${String(error)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const localBySlug = useMemo(() => {
    const map = new Map<string, DiscoveredSkill>();
    for (const skill of localSkills) {
      map.set(skill.id, skill);
      map.set(slugify(skill.name), skill);
    }
    return map;
  }, [localSkills]);

  const localBySourceUrl = useMemo(() => {
    const map = new Map<string, DiscoveredSkill>();
    for (const skill of localSkills) {
      if (skill.source_url) map.set(skill.source_url, skill);
    }
    return map;
  }, [localSkills]);

  const categories = useMemo(() => {
    const map = new Map<string, { name: string; count: number; children: Map<string, number> }>();
    for (const skill of skills) {
      const group = map.get(skill.category) ?? { name: skill.category, count: 0, children: new Map<string, number>() };
      const subcategory = subcategoryOf(skill);
      group.count += 1;
      if (subcategory) group.children.set(subcategory, (group.children.get(subcategory) ?? 0) + 1);
      map.set(skill.category, group);
    }
    return [...map.values()]
      .map((group) => ({
        ...group,
        children: [...group.children.entries()]
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-Hans-CN"))
          .slice(0, 8),
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-Hans-CN"));
  }, [skills]);

  const filteredSkills = useMemo(() => {
    const q = query.trim().toLowerCase();
    return skills.filter((skill) => {
      if (!q) return true;
      const creator = typeof skill.metadata?.creator === "string" ? skill.metadata.creator : "";
      return [skill.name, skill.description, skill.zh_description ?? "", creator, skill.category, skill.source_url, ...(skill.tags ?? [])]
        .join("\n")
        .toLowerCase()
        .includes(q);
    }).filter((skill) => {
      if (q) return true;
      if (selectedCategory && skill.category !== selectedCategory) return false;
      if (selectedSubcategory && subcategoryOf(skill) !== selectedSubcategory) return false;
      return true;
    });
  }, [query, selectedCategory, selectedSubcategory, skills]);

  const selectedSkill = useMemo(() => {
    return filteredSkills.find((skill) => skill.id === selectedSkillId) ?? filteredSkills[0] ?? null;
  }, [filteredSkills, selectedSkillId]);

  const selectedLocalSkill = selectedSkill
    ? sourceKeys(selectedSkill).map((url) => localBySourceUrl.get(url)).find(Boolean) ?? localBySlug.get(slugify(selectedSkill.name)) ?? localBySlug.get(selectedSkill.id)
    : null;

  useEffect(() => {
    setDetailTab("guide");
  }, [selectedSkill?.id]);

  const installToCenter = async (skill: RemoteSkill) => {
    if (!isTauri()) return;
    setMessage(`正在安装 ${skill.name} 到中心库…`);
    try {
      const local = sourceKeys(skill).map((url) => localBySourceUrl.get(url)).find(Boolean);
      if (!local) await api.installRemoteSkill(skill.source_url, skill.name);
      const nextLocalSkills = await api.rescanSkills();
      setLocalSkills(nextLocalSkills);
      setMessage("已安装到 SkillRouter 中心库");
    } catch (error) {
      setMessage(`安装失败：${String(error)}`);
    }
  };

  const toggleCategory = (category: string) => {
    setSelectedCategory(category);
    setSelectedSubcategory("");
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  };

  return (
    <div className="panel active">
      <div className="store-shell">
        <aside className="store-sidebar">
          <div className="store-sidebar-head">
            <p className="sr-kicker">Remote Skill Store</p>
            <h1>Skills 管理器</h1>
          </div>
          <label className="store-search">
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索 skill、作者、标签" />
          </label>
          <div className="store-tree">
            {categories.map((category, index) => (
              <div className="store-group" key={category.name}>
                <button
                  className={`store-subcat${selectedCategory === category.name ? " active" : ""}`}
                  type="button"
                  onClick={() => toggleCategory(category.name)}
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{category.name}</strong>
                  <em>{category.count}</em>
                </button>
                {expandedCategories.has(category.name) && category.children.map((child) => (
                  <button
                    className={`store-subcat store-subcat-child${selectedSubcategory === child.name ? " active" : ""}`}
                    key={`${category.name}-${child.name}`}
                    type="button"
                    onClick={() => setSelectedSubcategory(child.name)}
                  >
                    <span />
                    <strong>{child.name}</strong>
                    <em>{child.count}</em>
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="store-foot">
            <span>{storeUrl.replace(/^https?:\/\//, "")}</span>
            <span className="store-dot" />
            <span>{loading ? "同步中" : "已连接"}</span>
            <strong>{skills.length} skills</strong>
          </div>
        </aside>

        <section className="store-list-pane">
          <header className="store-toolbar">
            <div>
              <h2>{selectedSubcategory || selectedCategory || "全部 Skills"}</h2>
              <p>{message || `真实服务端数据 · 当前 ${filteredSkills.length} 条`}</p>
            </div>
            <button className="store-icon-btn" type="button" onClick={load} disabled={loading} title="刷新">
              <RefreshCw size={15} strokeWidth={2} className={loading ? "spin" : ""} />
            </button>
          </header>
          <div className="store-skill-list">
            {filteredSkills.map((skill) => {
              const installed = sourceKeys(skill).some((url) => localBySourceUrl.has(url));
              const score = skill.scan_score ?? 0;
              return (
                <article
                  key={skill.id}
                  className={`store-skill-card${selectedSkill?.id === skill.id ? " active" : ""}`}
                  onClick={() => setSelectedSkillId(skill.id)}
                >
                  <div className="store-skill-main">
                    <div className="store-skill-icon">{initials(skill.name)}</div>
                    <div>
                      <div className="store-skill-name">
                        <strong>{skill.name}</strong>
                      </div>
                      <p>{skill.zh_description || skill.description || skill.source_url}</p>
                    </div>
                    <div className="store-skill-side">
                      <div className="store-score">{score}</div>
                      <div className="store-meta-menu-wrap">
                        <button
                          type="button"
                          className={`store-install-trigger${installed ? " ok" : skill.safety_label === "warn" ? " warn" : ""}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            if (!installed) installToCenter(skill);
                          }}
                        >
                          <span>{installed ? "installed" : "安装到中心库"}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
            {!loading && filteredSkills.length === 0 && <div className="sr-empty">暂无匹配 skills</div>}
          </div>
        </section>

        <section className="store-detail-pane">
          <header className="store-detail-head">
            <div>
              <div className="store-pathline">
                <span>{selectedSkill?.category ?? "未选择"}</span>
                <code>{selectedLocalSkill?.ssot_path ?? selectedSkill?.source_url ?? "等待选择 skill"}</code>
              </div>
              <h2>{selectedSkill?.name ?? "Skills"}</h2>
              <p>{selectedSkill?.description || selectedSkill?.zh_description || "从云端 Skill Store 拉取真实技能目录，选择左侧条目查看介绍。"}</p>
            </div>
            <div className="store-detail-actions">
              <button className="primary" type="button" onClick={() => selectedSkill && installToCenter(selectedSkill)}>
                安装到中心库
              </button>
            </div>
          </header>

          <div className="store-detail-body">
            <section className="store-section store-preview-section">
              <div className="store-detail-tabs">
                <button
                  type="button"
                  className={detailTab === "guide" ? "active" : ""}
                  onClick={() => setDetailTab("guide")}
                >
                  介绍
                </button>
                <button
                  type="button"
                  className={detailTab === "preview" ? "active" : ""}
                  onClick={() => setDetailTab("preview")}
                >
                  预览
                </button>
              </div>
              {detailTab === "guide" ? (
                <div className="store-guide">
                  {selectedSkill ? (
                    guideText(selectedSkill)
                      .split(/\n{2,}/)
                      .filter(Boolean)
                      .map((block, index) => {
                        const text = block.trim();
                        if (text.startsWith("## ")) return <h3 key={index}>{text.slice(3)}</h3>;
                        return <p key={index}>{text}</p>;
                      })
                  ) : (
                    <div className="sr-empty">选择一个 skill 查看介绍</div>
                  )}
                </div>
              ) : (
                <div className="store-preview-frame">
                  {selectedSkill ? (
                    <div className="store-preview-pending">
                      <strong>待发布</strong>
                      <p>预览功能会在运行记录与产物评测链路稳定后开放。</p>
                    </div>
                  ) : (
                    <div className="sr-empty">选择一个 skill 查看预览</div>
                  )}
                </div>
              )}
            </section>
          </div>
        </section>
      </div>
    </div>
  );
}
