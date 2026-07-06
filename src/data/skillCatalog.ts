/**
 * 经典技能精选目录 —— 可浏览 + 一键安装到 SSOT。
 * 安装时把 skillMd 写入 ~/.agents/skills/<id>/SKILL.md（后端 install_catalog_skill）。
 * 与本机已发现技能按 id 合并：本机已有则标记「已安装」。
 */
export interface CatalogSkill {
  id: string;
  name: string;
  /** 一句话能力。 */
  summary: string;
  category: string;
  /** 什么时候用（场景）。 */
  scenes: string[];
  /** 安装时写入的 SKILL.md 内容。 */
  skillMd: string;
}

const md = (name: string, desc: string, body: string) =>
  `---\nname: ${name}\ndescription: ${desc}\nversion: 1.0\n---\n\n${body}\n`;

export const SKILL_CATEGORIES = [
  "内容创作",
  "开发",
  "文档",
  "数据",
  "自动化",
  "安全",
] as const;

/** 应用商店「精选」分类：跨类别的官方推荐技能（在这里维护一份 id 白名单即可）。 */
export const FEATURED_SKILL_IDS = new Set<string>([
  "ppt-master",
  "copywriter",
  "code-review",
  "translator-pro",
  "title-master",
]);

export const skillCatalog: CatalogSkill[] = [
  {
    id: "ppt-master",
    name: "PPT 大师",
    summary: "自动生成大纲、结构与配图建议的演示文稿助手。",
    category: "内容创作",
    scenes: ["快速出一版 PPT", "整理汇报结构", "把文档转成幻灯"],
    skillMd: md("PPT 大师", "当用户需要把内容整理成演示文稿、生成大纲或幻灯结构时使用。", "# PPT 大师\n\n## 一句话能力\n根据主题与素材自动生成结构化演示大纲与每页要点。\n\n## 调用提示\n把这份内容做成一版 10 页的 PPT 大纲。"),
  },
  {
    id: "copywriter",
    name: "文案高手",
    summary: "多风格文案生成，支持卖点提炼与 A/B 变体。",
    category: "内容创作",
    scenes: ["写营销文案", "提炼卖点", "多版本对比"],
    skillMd: md("文案高手", "当用户需要撰写营销文案、标题或多风格变体时使用。", "# 文案高手\n\n## 一句话能力\n按目标受众与渠道生成多风格文案与 A/B 变体。\n\n## 调用提示\n给这个产品写 3 版小红书风格的种草文案。"),
  },
  {
    id: "translator-pro",
    name: "翻译大师",
    summary: "50+ 语言专业翻译，保留语气与术语一致性。",
    category: "内容创作",
    scenes: ["翻译文档", "本地化", "术语统一"],
    skillMd: md("翻译大师", "当用户需要高质量翻译、本地化或术语一致的多语处理时使用。", "# 翻译大师\n\n## 一句话能力\n专业级多语翻译，保留原文语气与术语表一致性。\n\n## 调用提示\n把这段文档翻译成英文，保持技术术语一致。"),
  },
  {
    id: "code-review",
    name: "Code Review",
    summary: "自动检测 Bug、安全漏洞与代码风格问题。",
    category: "开发",
    scenes: ["提交前审查", "查潜在 Bug", "风格一致性"],
    skillMd: md("Code Review", "当用户需要审查代码改动、发现 Bug 或安全问题时使用。", "# Code Review\n\n## 一句话能力\n对改动做正确性 + 安全 + 风格的多维审查并给出修复建议。\n\n## 调用提示\n审查一下我这次的改动，重点看正确性和安全。"),
  },
  {
    id: "test-pilot",
    name: "Test Pilot",
    summary: "智能生成单元测试与集成测试，补齐覆盖率。",
    category: "开发",
    scenes: ["补测试", "提覆盖率", "回归用例"],
    skillMd: md("Test Pilot", "当用户需要为代码生成测试、补齐覆盖率时使用。", "# Test Pilot\n\n## 一句话能力\n为目标模块生成单测/集成测试并补齐边界用例。\n\n## 调用提示\n给这个函数生成单元测试，覆盖边界情况。"),
  },
  {
    id: "git-auto",
    name: "Git Auto",
    summary: "自动生成规范 commit、PR 描述与 changelog。",
    category: "开发",
    scenes: ["写 commit", "生成 PR", "出 changelog"],
    skillMd: md("Git Auto", "当用户需要生成 commit message、PR 描述或 changelog 时使用。", "# Git Auto\n\n## 一句话能力\n按改动自动生成规范化的 commit / PR / changelog 文本。\n\n## 调用提示\n根据我暂存的改动写一条规范的 commit。"),
  },
  {
    id: "doc-generator",
    name: "Doc Generator",
    summary: "自动生成 API 文档、README 与代码注释。",
    category: "文档",
    scenes: ["写 README", "生成 API 文档", "补注释"],
    skillMd: md("Doc Generator", "当用户需要生成 README、API 文档或补充注释时使用。", "# Doc Generator\n\n## 一句话能力\n从代码与上下文生成结构化 README / API 文档 / 注释。\n\n## 调用提示\n给这个项目生成一份 README。"),
  },
  {
    id: "web-fetch",
    name: "Web Fetch",
    summary: "抓取网页正文并清洗成干净 Markdown。",
    category: "自动化",
    scenes: ["抓网页", "转 Markdown", "清洗正文"],
    skillMd: md("Web Fetch", "当用户需要抓取网页正文并转成干净 Markdown 时使用。", "# Web Fetch\n\n## 一句话能力\n抓取网页正文、去广告导航，输出干净 Markdown。\n\n## 调用提示\n抓取这个链接的正文转成 Markdown。"),
  },
  {
    id: "data-wrangler",
    name: "数据整理",
    summary: "清洗、转换、透视 CSV/JSON 表格数据。",
    category: "数据",
    scenes: ["清洗数据", "格式转换", "做透视"],
    skillMd: md("数据整理", "当用户需要清洗、转换或汇总表格数据时使用。", "# 数据整理\n\n## 一句话能力\n对 CSV/JSON 做清洗、字段转换与透视汇总。\n\n## 调用提示\n把这个 CSV 按月份做透视汇总。"),
  },
  {
    id: "security-scan",
    name: "Security Scan",
    summary: "依赖与配置安全扫描，检测已知漏洞。",
    category: "安全",
    scenes: ["依赖体检", "查 CVE", "配置审计"],
    skillMd: md("Security Scan", "当用户需要扫描依赖、配置的安全风险时使用。", "# Security Scan\n\n## 一句话能力\n扫描依赖与配置的已知漏洞并给出处置建议。\n\n## 调用提示\n扫一下这个项目的依赖安全风险。"),
  },
  {
    id: "release",
    name: "Release 发版",
    summary: "一条龙发布：升版本、打 tag、触发 CI、写 notes。",
    category: "自动化",
    scenes: ["发版", "打 tag", "写 release notes"],
    skillMd: md("Release 发版", "当用户需要执行发布流程、打 tag、生成 release notes 时使用。", "# Release 发版\n\n## 一句话能力\n标准化发布：升版本 → 打 tag → 触发 CI → 回写 Release notes。\n\n## 调用提示\n帮我走一遍发版流程，升 patch 版本。"),
  },
  {
    id: "title-master",
    name: "标题大师",
    summary: "高点击率标题生成，兼顾 SEO 与平台调性。",
    category: "内容创作",
    scenes: ["起标题", "SEO 优化", "多平台适配"],
    skillMd: md("标题大师", "当用户需要为文章/视频生成高点击标题时使用。", "# 标题大师\n\n## 一句话能力\n按平台调性生成高点击、可 A/B 的标题候选。\n\n## 调用提示\n给这篇文章起 5 个高点击标题。"),
  },
];
