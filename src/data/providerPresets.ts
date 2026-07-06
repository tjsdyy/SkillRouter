/**
 * Provider 预设清单 —— 一键填充常见 LLM 中转/官方厂商。
 * 数据借鉴并精选自 cc-switch 的 ProviderPresets（base_url/model 为各厂商 Anthropic 兼容端点）。
 *
 * 用法：用户在「新增 Provider」时选一个预设 → 自动带出 protocol/base_url/default_model，
 * 只需补 API Key（key 入 OS Keychain）。映射到后端 CreateProfileInput。
 */

export type PresetProtocol = "anthropic" | "openai" | "gemini" | "openai_responses";
export type PresetCategory = "official" | "cn_official" | "aggregator" | "third_party";

export interface ProviderPreset {
  id: string;
  name: string;
  protocol: PresetProtocol;
  /** Anthropic 兼容厂商通常以 /anthropic 结尾。 */
  baseUrl: string;
  defaultModel?: string;
  category: PresetCategory;
  websiteUrl?: string;
  /** 获取 API Key 的页面（UI 上「去申请」按钮）。 */
  apiKeyUrl?: string;
  icon?: string;
  iconColor?: string;
}

export const PRESET_CATEGORIES: { id: PresetCategory | "all"; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "official", label: "官方" },
  { id: "cn_official", label: "国内官方" },
  { id: "aggregator", label: "聚合中转" },
  { id: "third_party", label: "第三方" },
];

export const providerPresets: ProviderPreset[] = [
  // ── 官方 ──
  {
    id: "anthropic-official",
    name: "Claude 官方",
    protocol: "anthropic",
    baseUrl: "https://api.anthropic.com",
    defaultModel: "claude-sonnet-4-6",
    category: "official",
    websiteUrl: "https://www.anthropic.com/claude-code",
    apiKeyUrl: "https://console.anthropic.com/settings/keys",
    icon: "anthropic",
    iconColor: "#D97757",
  },
  {
    id: "openai-official",
    name: "OpenAI 官方",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o",
    category: "official",
    websiteUrl: "https://platform.openai.com",
    apiKeyUrl: "https://platform.openai.com/api-keys",
    icon: "openai",
    iconColor: "#10A37F",
  },
  {
    id: "gemini-native",
    name: "Gemini 官方",
    protocol: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com",
    defaultModel: "gemini-2.0-flash",
    category: "official",
    websiteUrl: "https://ai.google.dev/gemini-api",
    apiKeyUrl: "https://aistudio.google.com/app/apikey",
    icon: "gemini",
    iconColor: "#4285F4",
  },

  // ── 国内官方 ──
  {
    id: "deepseek",
    name: "DeepSeek",
    protocol: "anthropic",
    baseUrl: "https://api.deepseek.com/anthropic",
    defaultModel: "deepseek-v4-pro",
    category: "cn_official",
    websiteUrl: "https://platform.deepseek.com",
    apiKeyUrl: "https://platform.deepseek.com",
    icon: "deepseek",
    iconColor: "#1E88E5",
  },
  {
    id: "zhipu-glm",
    name: "智谱 GLM",
    protocol: "anthropic",
    baseUrl: "https://open.bigmodel.cn/api/anthropic",
    defaultModel: "glm-4.6",
    category: "cn_official",
    websiteUrl: "https://open.bigmodel.cn",
    apiKeyUrl: "https://open.bigmodel.cn",
    icon: "zhipu",
    iconColor: "#0F62FE",
  },
  {
    id: "zhipu-glm-en",
    name: "Zhipu GLM (z.ai)",
    protocol: "anthropic",
    baseUrl: "https://api.z.ai/api/anthropic",
    defaultModel: "glm-4.6",
    category: "cn_official",
    websiteUrl: "https://z.ai",
    icon: "zhipu",
    iconColor: "#0F62FE",
  },
  {
    id: "kimi",
    name: "Kimi (Moonshot)",
    protocol: "anthropic",
    baseUrl: "https://api.moonshot.cn/anthropic",
    defaultModel: "kimi-k2",
    category: "cn_official",
    websiteUrl: "https://platform.moonshot.cn",
    apiKeyUrl: "https://platform.moonshot.cn/console/api-keys",
    icon: "kimi",
    iconColor: "#6366F1",
  },
  {
    id: "minimax",
    name: "MiniMax",
    protocol: "anthropic",
    baseUrl: "https://api.minimaxi.com/anthropic",
    defaultModel: "MiniMax-M2",
    category: "cn_official",
    websiteUrl: "https://platform.minimaxi.com",
    icon: "minimax",
    iconColor: "#FF6B6B",
  },
  {
    id: "minimax-en",
    name: "MiniMax (Global)",
    protocol: "anthropic",
    baseUrl: "https://api.minimax.io/anthropic",
    defaultModel: "MiniMax-M2",
    category: "cn_official",
    websiteUrl: "https://platform.minimax.io",
    icon: "minimax",
    iconColor: "#FF6B6B",
  },
  {
    id: "volcengine-ark",
    name: "火山方舟 Ark",
    protocol: "anthropic",
    baseUrl: "https://ark.cn-beijing.volces.com/api/coding",
    defaultModel: "ark-code-latest",
    category: "cn_official",
    websiteUrl: "https://www.volcengine.com/product/ark",
    icon: "huoshan",
    iconColor: "#3370FF",
  },
  {
    id: "qianfan",
    name: "百度千帆",
    protocol: "anthropic",
    baseUrl: "https://qianfan.baidubce.com/anthropic/coding",
    defaultModel: "qianfan-code-latest",
    category: "cn_official",
    websiteUrl: "https://cloud.baidu.com/product/qianfan_modelbuilder",
    icon: "baidu",
    iconColor: "#2932E1",
  },
  {
    id: "bailian",
    name: "阿里百炼",
    protocol: "anthropic",
    baseUrl: "https://dashscope.aliyuncs.com/apps/anthropic",
    category: "cn_official",
    websiteUrl: "https://bailian.console.aliyun.com",
    icon: "bailian",
    iconColor: "#624AFF",
  },
  {
    id: "stepfun",
    name: "阶跃 StepFun",
    protocol: "anthropic",
    baseUrl: "https://api.stepfun.com/step_plan",
    defaultModel: "step-3",
    category: "cn_official",
    websiteUrl: "https://platform.stepfun.com/step-plan",
    icon: "stepfun",
    iconColor: "#16D6D2",
  },
  {
    id: "longcat",
    name: "美团 LongCat",
    protocol: "anthropic",
    baseUrl: "https://api.longcat.chat/anthropic",
    defaultModel: "LongCat-Flash-Chat",
    category: "cn_official",
    websiteUrl: "https://longcat.chat/platform",
    icon: "longcat",
    iconColor: "#29E154",
  },

  // ── 聚合中转 ──
  {
    id: "openrouter",
    name: "OpenRouter",
    protocol: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "anthropic/claude-sonnet-4.5",
    category: "aggregator",
    websiteUrl: "https://openrouter.ai",
    apiKeyUrl: "https://openrouter.ai/keys",
    icon: "openrouter",
    iconColor: "#6467F2",
  },
  {
    id: "modelscope",
    name: "ModelScope 魔搭",
    protocol: "anthropic",
    baseUrl: "https://api-inference.modelscope.cn",
    defaultModel: "ZhipuAI/GLM-4.6",
    category: "aggregator",
    websiteUrl: "https://modelscope.cn",
    icon: "modelscope",
    iconColor: "#624AFF",
  },
  {
    id: "siliconflow",
    name: "硅基流动 SiliconFlow",
    protocol: "anthropic",
    baseUrl: "https://api.siliconflow.cn",
    defaultModel: "Pro/MiniMaxAI/MiniMax-M2",
    category: "aggregator",
    websiteUrl: "https://siliconflow.cn",
    icon: "siliconflow",
    iconColor: "#6E29F6",
  },
  {
    id: "aihubmix",
    name: "AiHubMix",
    protocol: "anthropic",
    baseUrl: "https://aihubmix.com",
    category: "aggregator",
    websiteUrl: "https://aihubmix.com",
    icon: "aihubmix",
    iconColor: "#006FFB",
  },
  {
    id: "qiniu",
    name: "七牛云 Qiniu",
    protocol: "anthropic",
    baseUrl: "https://api.qnaigc.com",
    category: "aggregator",
    websiteUrl: "https://s.qiniu.com",
    icon: "qiniu",
  },
  {
    id: "shengsuanyun",
    name: "胜算云 Shengsuanyun",
    protocol: "anthropic",
    baseUrl: "https://router.shengsuanyun.com/api",
    defaultModel: "anthropic/claude-sonnet-4.5",
    category: "aggregator",
    websiteUrl: "https://www.shengsuanyun.com",
    icon: "shengsuanyun",
  },

  // ── 第三方 ──
  {
    id: "custom",
    name: "自定义",
    protocol: "anthropic",
    baseUrl: "",
    category: "third_party",
  },
];

/**
 * provider_kind 取后端语义合法值（openrouter|azure|openai|anthropic|custom…），而非 UI 分类。
 * 大多数中转走 Anthropic/OpenAI 兼容协议，按 protocol 归类；OpenRouter 单列。
 */
function providerKindOf(p: ProviderPreset): string {
  if (p.id === "openrouter") return "openrouter";
  switch (p.protocol) {
    case "anthropic":
      return "anthropic";
    case "openai":
    case "openai_responses":
      return "openai";
    default:
      return "custom";
  }
}

/** 把预设映射成后端 create_provider_profile 的 input（不含 api_key）。 */
export function presetToCreateInput(p: ProviderPreset, apiKey?: string) {
  return {
    name: p.name,
    provider_kind: providerKindOf(p),
    protocol: p.protocol,
    base_url: p.baseUrl,
    default_model: p.defaultModel ?? null,
    api_key: apiKey ?? null,
  };
}
