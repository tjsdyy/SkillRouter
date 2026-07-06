// IPC 封装 —— 包装 Tauri invoke，提供非 Tauri 环境（浏览器 vite dev）的优雅降级。
// 设计：在真实桌面应用里调用 Rust command；在浏览器预览里 isTauri() 为 false，
// 调用方据此回退到 mock 数据，从而 `pnpm dev` 仍能渲染 UI。
import { invoke as tauriInvoke } from '@tauri-apps/api/core'

/** 是否运行在 Tauri 桌面壳内（v2 注入 __TAURI_INTERNALS__）。 */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/**
 * 调用后端 command。非 Tauri 环境直接抛错，让上层 catch 后回退 mock。
 * @param cmd  command 名（snake_case，与 Rust #[tauri::command] 一致）
 * @param args 参数对象（key 用 camelCase，Tauri 自动映射到 Rust snake_case 参数名）
 */
export async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri()) {
    throw new Error(`[ipc] not in Tauri, cannot invoke "${cmd}"`)
  }
  return tauriInvoke<T>(cmd, args)
}

/**
 * 带回退的调用：Tauri 内取真实数据；否则（或出错时）返回 fallback。
 * 用于让面板在浏览器预览 / 后端异常时仍能展示。
 */
export async function invokeOr<T>(
  cmd: string,
  fallback: T,
  args?: Record<string, unknown>,
): Promise<T> {
  try {
    if (!isTauri()) return fallback
    return await tauriInvoke<T>(cmd, args)
  } catch (e) {
    console.warn(`[ipc] "${cmd}" failed, using fallback:`, e)
    return fallback
  }
}
