// Provider profiles 的读写 hook（仅在 Tauri 内有真实数据；浏览器预览返回空）。
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isTauri } from "../lib/ipc";
import { api, type ProviderProfileDto } from "../lib/api";
import { presetToCreateInput, type ProviderPreset } from "../data/providerPresets";

export function useProviders() {
  return useQuery<ProviderProfileDto[]>({
    queryKey: ["providers"],
    queryFn: async () => (isTauri() ? api.listProviderProfiles() : []),
  });
}

/** 从预设新增 Provider：create_provider_profile（带 key 则后端直接入 Keychain）。 */
export function useCreateFromPreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { preset: ProviderPreset; name: string; baseUrl: string; model: string; apiKey: string }) => {
      const input = presetToCreateInput(args.preset, args.apiKey || undefined);
      input.name = args.name;
      input.base_url = args.baseUrl;
      input.default_model = args.model || null;
      return api.createProviderProfile(input);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["providers"] });
      qc.invalidateQueries({ queryKey: ["modelPanel"] });
    },
  });
}

/** 给 Agent 分配/取消 provider 路由。 */
export function useSetRouting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { agentId: string; profileId: string | null }) =>
      api.setAgentRouting(args.agentId, args.profileId),
    // set_agent_routing 只改 active_routings，刷新 modelPanel 即可（无需重拉 providers）。
    onSuccess: () => qc.invalidateQueries({ queryKey: ["modelPanel"] }),
  });
}
