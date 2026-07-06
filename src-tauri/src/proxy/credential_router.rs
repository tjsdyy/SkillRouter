//! W10：虚拟 Key 反查与请求改写
//!
//! 当 hudsucker 拦截到带 `Authorization: Bearer sk-sr-xxx` 的请求时：
//! 1. 提取虚拟 key
//! 2. 反查 provider_profiles 表 → 拿到 Profile（base_url / credential_ref / protocol）
//! 3. 从 OS Keychain 取出真实 API key
//! 4. 改写请求：替换 Authorization + Host + URI 到真实 upstream
//!
//! 设计要点：
//! - 本模块完全 stateless，不依赖 hudsucker；可独立单测
//! - 错误均返回 ResolveError 枚举，handler 自行决定如何 fail-closed
//! - 真实 API key 从 Keychain 解密后立即放进 Authorization 头，不长期持有
//! - 与监控模式的 L0 协议归一化解耦（路由发生在归一化之前）

use crate::state::AppState;
use serde::Serialize;

const VIRTUAL_KEY_PREFIX: &str = "sk-sr-";

#[derive(Debug, Clone, Serialize)]
pub struct UpstreamRouting {
    pub profile_id: String,
    pub virtual_key: String,
    pub real_authorization: String, // "Bearer sk-or-..." 完整 header 值
    pub upstream_base_url: String,
    pub protocol: String,
    /// 中央动态路由命中时带上 Agent 身份（来自 active_routings）。
    /// 直连 profile key 的回退路径下为 None。usage 归属优先用它，不再依赖 x-skillrouter-agent 头。
    pub agent_id: Option<String>,
    /// 可选：附加请求头（来自 profile.headers_json）
    pub extra_headers: Vec<(String, String)>,
}

#[derive(Debug, Clone, Serialize)]
pub enum ResolveError {
    NotAVirtualKey,           // 不是 sk-sr- 前缀，直接原样转发
    UnknownVirtualKey,        // 前缀对但 DB 里查不到 → fail-closed
    StorageDisabled,          // storage feature 未启用
    KeychainFailure(String),  // Keychain 读取失败
    DbFailure(String),
    ProfileDisabled,
    NoCredential,
}

#[derive(Debug)]
pub enum RouteOutcome {
    /// 原样转发（虚拟 key 不存在，或非 ClawHeart 路由的请求）
    PassThrough,
    /// 改写为指向真实 upstream
    Rewrite(UpstreamRouting),
    /// 拒绝（已知虚拟 key 但凭据缺失等）
    Reject(ResolveError),
}

/// 提取 Authorization 头中的 Bearer token（不区分大小写）
pub fn extract_bearer_token(authorization_header: Option<&str>) -> Option<&str> {
    let raw = authorization_header?;
    let s = raw.trim();
    // 兼容 "Bearer xxx" / "bearer xxx"
    if s.len() >= 7 && s[..7].eq_ignore_ascii_case("Bearer ") {
        Some(s[7..].trim())
    } else {
        None
    }
}

pub fn is_virtual_key(token: &str) -> bool {
    token.starts_with(VIRTUAL_KEY_PREFIX)
}

/// 主入口：给定 Authorization header 值，决定如何路由
///
/// 注意：state 参数即便没有 storage feature 也保留签名，以便 handler 调用方一致。
pub fn route_for_authorization(
    state: &AppState,
    authorization_header: Option<&str>,
) -> RouteOutcome {
    let token = match extract_bearer_token(authorization_header) {
        Some(t) => t,
        None => return RouteOutcome::PassThrough, // 无 Bearer → 透传
    };

    if !is_virtual_key(token) {
        return RouteOutcome::PassThrough;
    }

    resolve_virtual_key(state, token)
}

/// 仅做反查：给定 sk-sr-xxx，找 Profile + 真实 key
///
/// 解析优先级（中央动态路由）：
///   ① active_routings 表 —— Agent 固定 key → 当前 profile_id（切模型时只改这里，文件不动）。
///      命中即带上 agent_id，usage 归属可靠。
///   ② providers 表 —— profile 自身的虚拟 key（直连/老数据兼容，agent_id 为 None）。
///   两者都查不到才 fail-closed。
pub fn resolve_virtual_key(state: &AppState, virtual_key: &str) -> RouteOutcome {
    #[cfg(feature = "storage")]
    {
        let db = match &state.db {
            Some(db) => db,
            None => return RouteOutcome::Reject(ResolveError::StorageDisabled),
        };

        // ⓪ 全局共用 key → 当前默认 profile（全局 key 模型，改默认即全局切换）
        if let Ok(Some(gkey)) = crate::storage::queries::settings::get(
            db,
            crate::commands::providers::GLOBAL_VKEY_SETTING,
        ) {
            if !gkey.is_empty() && gkey == virtual_key {
                let profile = match crate::storage::queries::providers::get_default(db) {
                    Ok(Some(p)) => p,
                    Ok(None) => return RouteOutcome::Reject(ResolveError::UnknownVirtualKey),
                    Err(e) => return RouteOutcome::Reject(ResolveError::DbFailure(e.to_string())),
                };
                return build_routing_from_profile(profile, None);
            }
        }

        // ① 其次：Agent 固定 key → active_routings → 当前 profile（动态，兼容旧 per-Agent key）
        match crate::storage::queries::active_routings::get_by_virtual_key(db, virtual_key) {
            Ok(Some(route)) => {
                let profile = match crate::storage::queries::providers::get(db, &route.profile_id) {
                    Ok(Some(p)) => p,
                    // 路由指向的 profile 已被删 → 当作未知 key 拒绝
                    Ok(None) => return RouteOutcome::Reject(ResolveError::UnknownVirtualKey),
                    Err(e) => return RouteOutcome::Reject(ResolveError::DbFailure(e.to_string())),
                };
                return build_routing_from_profile(profile, Some(route.agent_id));
            }
            Ok(None) => { /* 落到 ② */ }
            Err(e) => return RouteOutcome::Reject(ResolveError::DbFailure(e.to_string())),
        }

        // ② 回退：profile 自身虚拟 key（直连，无 Agent 身份）
        let row = match crate::storage::queries::providers::get_by_virtual_key(db, virtual_key) {
            Ok(Some(r)) => r,
            Ok(None) => return RouteOutcome::Reject(ResolveError::UnknownVirtualKey),
            Err(e) => {
                return RouteOutcome::Reject(ResolveError::DbFailure(e.to_string()))
            }
        };
        return build_routing_from_profile(row, None);
    }

    #[cfg(not(feature = "storage"))]
    {
        let _ = (state, virtual_key);
        RouteOutcome::Reject(ResolveError::StorageDisabled)
    }
}

/// 由 profile row（+ 可选 agent 身份）组装 UpstreamRouting：校验 enabled、取 Keychain 真实 key、解析附加头。
#[cfg(feature = "storage")]
fn build_routing_from_profile(
    row: crate::storage::queries::providers::ProviderProfileRow,
    agent_id: Option<String>,
) -> RouteOutcome {
    if !row.enabled {
        return RouteOutcome::Reject(ResolveError::ProfileDisabled);
    }

    let real_key = match crate::storage::keychain::fetch(&row.credential_ref) {
        Ok(Some(k)) => k,
        Ok(None) => return RouteOutcome::Reject(ResolveError::NoCredential),
        Err(e) => return RouteOutcome::Reject(ResolveError::KeychainFailure(e)),
    };

    // 解析 headers_json
    let mut extra_headers = Vec::new();
    if let Some(json_str) = &row.headers_json {
        if let Ok(serde_json::Value::Object(map)) =
            serde_json::from_str::<serde_json::Value>(json_str)
        {
            for (k, v) in map {
                if let serde_json::Value::String(s) = v {
                    extra_headers.push((k, s));
                }
            }
        }
    }

    RouteOutcome::Rewrite(UpstreamRouting {
        profile_id: row.id,
        virtual_key: row.virtual_key,
        real_authorization: format!("Bearer {}", real_key),
        upstream_base_url: row.base_url,
        protocol: row.protocol,
        agent_id,
        extra_headers,
    })
}

/// 工具：把 URI path 与 upstream_base_url 拼成完整目标 URL
pub fn build_upstream_url(upstream_base_url: &str, original_path_and_query: &str) -> String {
    let trimmed_base = upstream_base_url.trim_end_matches('/');
    let path = if original_path_and_query.starts_with('/') {
        original_path_and_query.to_string()
    } else {
        format!("/{}", original_path_and_query)
    };
    format!("{}{}", trimmed_base, path)
}

// ──────────────────────────────────────────────────────────────────
// 单元测试
// ──────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_bearer_basic() {
        assert_eq!(
            extract_bearer_token(Some("Bearer sk-sr-abc")),
            Some("sk-sr-abc")
        );
        assert_eq!(
            extract_bearer_token(Some("bearer sk-sr-abc")),
            Some("sk-sr-abc")
        );
        assert_eq!(extract_bearer_token(Some("Basic xxx")), None);
        assert_eq!(extract_bearer_token(None), None);
    }

    #[test]
    fn test_extract_bearer_whitespace() {
        assert_eq!(
            extract_bearer_token(Some("  Bearer   sk-sr-xyz   ")),
            Some("sk-sr-xyz")
        );
    }

    #[test]
    fn test_is_virtual_key() {
        assert!(is_virtual_key("sk-sr-abc123"));
        assert!(!is_virtual_key("sk-or-xxxxx"));
        assert!(!is_virtual_key("sk-ant-xxxxx"));
        assert!(!is_virtual_key(""));
    }

    #[test]
    fn test_build_upstream_url() {
        assert_eq!(
            build_upstream_url("https://openrouter.ai/api/v1", "/chat/completions"),
            "https://openrouter.ai/api/v1/chat/completions"
        );
        assert_eq!(
            build_upstream_url("https://openrouter.ai/api/v1/", "/chat/completions"),
            "https://openrouter.ai/api/v1/chat/completions"
        );
        assert_eq!(
            build_upstream_url("https://api.openai.com/v1", "chat/completions?foo=bar"),
            "https://api.openai.com/v1/chat/completions?foo=bar"
        );
    }
}
