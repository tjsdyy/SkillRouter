//! 轻量安全工具集（非安全引擎）。
//!
//! SkillRouter 已彻底移除安全引擎、MITM 代理与云同步。
//! 此处仅保留被技能 / Agent 管理与流式日志真正依赖的叶子工具：
//!   - `sha256`        纯哈希（文件 drift 检测、技能指纹）
//!   - `redact`        DLP 凭据脱敏（流式响应日志用）
//!   - `injection`     注入模式扫描（流式响应日志用）
//!   - `danger`        危险指令规则表（技能/usage 标注）
//!   - `skill_scanner` 技能包静态扫描
//!   - `normalizer`    文本归一化（injection/danger 内部依赖）

pub mod danger;
pub mod injection;
pub mod normalizer;
pub mod redact;
pub mod sha256;
pub mod skill_scanner;
