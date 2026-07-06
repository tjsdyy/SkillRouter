//! 代理引擎（L0–L1）— SkillRouter fetch_server 起转点
//!
//! 协议归一化 + 凭据路由层。MITM/hudsucker 模块已移除。

pub mod credential_router;
pub mod fetch_server;
pub mod format_detector;
pub mod formats;
pub mod normalizer;
pub mod normalizers;
pub mod provider_registry;
pub mod route;
pub mod streaming;
pub mod usage_extractor;
