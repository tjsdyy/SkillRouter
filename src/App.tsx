import { useState } from "react";
import { TitleBar } from "./components/TitleBar";
import { TabBar } from "./components/TabBar";
import { SkillStorePanel } from "./components/panels/SkillStorePanel";
import type { TabId } from "./data/mock";
import { api } from "./lib/api";

const STORAGE_KEY = "skillrouter-active-tab";
const SKILL_SUBMIT_CATEGORIES = [
  "AI 增强",
  "Web3 区块链",
  "业务运营",
  "其他",
  "内容创作",
  "办公效率",
  "安全合规",
  "开发工程",
  "数据分析",
  "自动化集成",
];

function readInitialTab(): TabId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "skills" || saved === "settings") {
      return saved;
    }
  } catch {
    /* localStorage unavailable */
  }
  return "skills";
}

export default function App() {
  const [active, setActive] = useState<TabId>(readInitialTab);

  const handleChange = (id: TabId) => {
    setActive(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="app">
      {/* Aurora decor */}
      <div className="aurora aurora-1" />
      <div className="aurora aurora-2" />
      <div className="aurora aurora-3" />

      <TitleBar />
      <TabBar active={active} onChange={handleChange} />

      <div className="content">
        {/* `key` forces remount on tab change so the stagger/fade animation replays. */}
        {active === "skills" && <SkillStorePanel key="skills" />}
        {active === "settings" && <SettingsMockPanel key="settings" />}
      </div>
    </div>
  );
}

function SettingsMockPanel() {
  const mcpUrl = "http://127.0.0.1:18650/mcp";
  const submitUrl = "https://clawheart.live/api/skills/submit";
  const mcpConfig = `{
  "mcpServers": {
    "skillrouter": {
      "type": "http",
      "url": "${mcpUrl}"
    }
  }
}`;
  const [settingsTab, setSettingsTab] = useState<"mcp" | "submit">("mcp");
  const [status, setStatus] = useState("待安装");
  const [busy, setBusy] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitMsg, setSubmitMsg] = useState("");
  const [skillForm, setSkillForm] = useState({
    name: "",
    description: "",
    category: "内容创作",
    source_url: "",
    usage_guide: "",
    tags: "",
    author: "",
    contact: "",
  });

  const publishMcp = async () => {
    if (busy) return;
    setBusy(true);
    setStatus("正在写入本机 MCP 配置...");
    try {
      await api.upsertMcpInstance({
        id: "skillrouter-self-mcp",
        name: "skillrouter",
        preset_id: "skillrouter-self",
        transport: "http",
        url: mcpUrl,
        agent_ids: [
          "claude/Claude Code",
          "cursor/Cursor",
          "gemini/Gemini CLI",
          "openeva/OpenEva",
        ],
        enabled: true,
      });
      setStatus("已发布为 MCP，可检索本地 skills 中心库");
    } catch (e) {
      setStatus(`发布失败：${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const copyConfig = async () => {
    try {
      await navigator.clipboard.writeText(mcpConfig);
      setStatus("MCP 配置已复制");
    } catch {
      setStatus("复制失败，请手动复制下方配置");
    }
  };

  const updateSkillForm = (key: keyof typeof skillForm, value: string) => {
    setSkillForm((prev) => ({ ...prev, [key]: value }));
  };

  const submitSkill = async () => {
    if (submitBusy) return;
    setSubmitBusy(true);
    setSubmitMsg("正在提交...");
    try {
      const res = await fetch(submitUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...skillForm,
          tags: skillForm.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const detail = data.errors ? Object.values(data.errors).join("；") : data.error;
        throw new Error(detail || "提交失败");
      }
      setSubmitMsg(`已提交：${data.skill?.name ?? skillForm.name}，等待审核发布`);
      setSkillForm({
        name: "",
        description: "",
        category: "内容创作",
        source_url: "",
        usage_guide: "",
        tags: "",
        author: "",
        contact: "",
      });
    } catch (error) {
      setSubmitMsg(`提交失败：${String(error)}`);
    } finally {
      setSubmitBusy(false);
    }
  };

  return (
    <div className="panel active">
      <div className="sr-settings-mock">
        <div className="sr-settings-tabs">
          <button className={settingsTab === "mcp" ? "active" : ""} type="button" onClick={() => setSettingsTab("mcp")}>Agent 工具</button>
          <button className={settingsTab === "submit" ? "active" : ""} type="button" onClick={() => setSettingsTab("submit")}>提交 Skill</button>
        </div>

        {settingsTab === "mcp" ? <div className="sr-mcp-publish">
          <div className="sr-mcp-head">
            <div>
              <p className="sr-kicker">MCP Publish</p>
              <h3>把 SkillRouter 发布为 Agent 工具</h3>
              <p>Agent 可通过 MCP 检索本地 skills 中心库；SkillRouter 不再自动写入各 Agent 的 skills 目录。</p>
            </div>
            <span className="sr-mcp-status">{status}</span>
          </div>
          <div className="sr-mcp-grid">
            <div className="sr-mcp-card">
              <span>服务地址</span>
              <code>{mcpUrl}</code>
            </div>
            <div className="sr-mcp-card">
              <span>提供工具</span>
              <strong>search_skills · install_skill_to_center</strong>
            </div>
            <div className="sr-mcp-card">
              <span>安装策略</span>
              <strong>仅写入 SkillRouter 中心库</strong>
            </div>
          </div>
          <div className="sr-mcp-actions">
            <button className="primary" type="button" disabled={busy} onClick={publishMcp}>
              {busy ? "发布中" : "一键发布到本机 Agent"}
            </button>
            <button type="button" onClick={copyConfig}>复制手动配置</button>
          </div>
          <pre className="sr-mcp-code">{mcpConfig}</pre>
          <div className="sr-mcp-usage">
            <span>常用用法</span>
            <ul>
              <li>帮我搜索适合制作融资路演 PPT 的 skills。</li>
              <li>搜索可以生成 PowerPoint、演示文稿或 slides 的 skills，列出前三个。</li>
              <li>把这个 PPT skill 安装到 SkillRouter 中心库。</li>
              <li>先用 SkillRouter 找到合适的 skill，再根据它的说明完成任务。</li>
            </ul>
          </div>
          <div className="sr-mcp-note">
            Codex、Claude Code 等 Agent 可把上方配置加入其 MCP 配置；工具只检索/维护 SkillRouter 中心库，不再创建 Agent 目录软链接。
          </div>
        </div> : <div className="sr-mcp-publish sr-submit-panel">
          <div className="sr-mcp-head">
            <div>
              <p className="sr-kicker">Skill Submission</p>
              <h3>提交 Skill 到 SkillRouter</h3>
              <p>先确保这个 skill 已能安装到本地中心库；提交后进入服务端草稿队列，审核通过后才会出现在 Skill Store。</p>
            </div>
            <span className="sr-mcp-status">{submitMsg || "等待填写"}</span>
          </div>
          <div className="sr-submit-rules">
            <strong>必填字段</strong>
            <span>名称、简介、分类、Skill 地址</span>
            <strong>分类范围</strong>
            <span>{SKILL_SUBMIT_CATEGORIES.join(" / ")}</span>
            <strong>完整性检查</strong>
            <span>名称 2-80 字；简介 20-800 字；地址必须是 http(s)；使用说明如填写至少 50 字。</span>
          </div>
          <div className="sr-submit-form">
            <label>
              <span>名称 *</span>
              <input value={skillForm.name} onChange={(event) => updateSkillForm("name", event.target.value)} placeholder="例如：朋友圈高转化文案诊断专家" />
            </label>
            <label>
              <span>分类 *</span>
              <select value={skillForm.category} onChange={(event) => updateSkillForm("category", event.target.value)}>
                {SKILL_SUBMIT_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label className="wide">
              <span>Skill 地址 *</span>
              <input value={skillForm.source_url} onChange={(event) => updateSkillForm("source_url", event.target.value)} placeholder="https://..." />
            </label>
            <label className="wide">
              <span>简介 *</span>
              <textarea value={skillForm.description} onChange={(event) => updateSkillForm("description", event.target.value)} placeholder="说明这个 skill 解决什么问题，适合哪些场景。" />
            </label>
            <label className="wide">
              <span>使用说明</span>
              <textarea value={skillForm.usage_guide} onChange={(event) => updateSkillForm("usage_guide", event.target.value)} placeholder="建议写触发条件、输入、输出、执行步骤和注意事项。" />
            </label>
            <label>
              <span>标签</span>
              <input value={skillForm.tags} onChange={(event) => updateSkillForm("tags", event.target.value)} placeholder="marketing, office" />
            </label>
            <label>
              <span>作者</span>
              <input value={skillForm.author} onChange={(event) => updateSkillForm("author", event.target.value)} placeholder="可选" />
            </label>
            <label className="wide">
              <span>联系方式</span>
              <input value={skillForm.contact} onChange={(event) => updateSkillForm("contact", event.target.value)} placeholder="可选，仅用于审核沟通" />
            </label>
          </div>
          <div className="sr-mcp-actions">
            <button className="primary" type="button" disabled={submitBusy} onClick={submitSkill}>
              {submitBusy ? "提交中" : "提交审核"}
            </button>
            <button type="button" onClick={() => setSubmitMsg("接口：" + submitUrl)}>查看接口地址</button>
          </div>
        </div>}
      </div>
    </div>
  );
}
