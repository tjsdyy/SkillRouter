import { QueryClient } from "@tanstack/react-query";

// 单例 QueryClient —— 模型/技能/MCP 等面板的数据加载与缓存。
// 路由/用量这类本地状态变化不频繁，默认 30s staleTime，窗口聚焦时刷新。
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: false,
      refetchOnWindowFocus: true,
    },
  },
});
