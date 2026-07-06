// 全局共享状态。
//
// 设计：所有字段均为 cheap-clone 句柄（Arc / AtomicXxx），AppState 本体 derive Clone，
// 这样既可 .manage(state.clone()) 给 Tauri，也可 spawn 子任务（如 fetch_server）持有
// 同一份状态。

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU16};
use std::sync::{Arc, Mutex};

#[derive(Default)]
pub struct UiState {
    pub theme: String,
    pub language: String,
    pub agents_discovered: u32,
    pub onboarded: bool,
}

#[derive(Clone)]
pub struct AppState {
    /// 应用 UI 偏好（W3 起持久化到 settings 表）。
    pub ui: Arc<Mutex<UiState>>,
    /// 数据库连接（启用 storage feature 时）。
    #[cfg(feature = "storage")]
    pub db: Option<crate::storage::conn::SharedConnection>,
    /// fetch_server 运行时状态（W12 后用于 backend_ready 联动）
    pub fetch_server_running: Arc<AtomicBool>,
    pub fetch_server_port: Arc<AtomicU16>,
    /// 扫描缓存（内存）：(数据, 扫描时间 unix)。读缓存提速，手动 rescan 才真扫盘。
    pub agents_cache: Arc<Mutex<Option<(Vec<crate::agents::DiscoveredAgent>, u64)>>>,
    pub skills_cache: Arc<Mutex<Option<(Vec<crate::skills::DiscoveredSkill>, u64)>>>,
}

/// 当前 unix 秒。
pub fn now_unix() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// 缓存文件路径：~/.skillrouter/cache/<name>.json
fn cache_file(name: &str) -> Option<PathBuf> {
    dirs::home_dir().map(|h| h.join(".skillrouter/cache").join(format!("{name}.json")))
}

/// 从磁盘读缓存（冷启动秒开）。返回 (数据, 扫描时间)。
pub fn load_cache<T: serde::de::DeserializeOwned>(name: &str) -> Option<(T, u64)> {
    let p = cache_file(name)?;
    let s = std::fs::read_to_string(p).ok()?;
    let v: serde_json::Value = serde_json::from_str(&s).ok()?;
    let data: T = serde_json::from_value(v.get("data")?.clone()).ok()?;
    let at = v.get("scanned_at")?.as_u64()?;
    Some((data, at))
}

/// 写缓存到磁盘。
pub fn save_cache<T: serde::Serialize>(name: &str, data: &T, scanned_at: u64) {
    let Some(p) = cache_file(name) else { return };
    if let Some(dir) = p.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let v = serde_json::json!({ "data": data, "scanned_at": scanned_at });
    if let Ok(s) = serde_json::to_string(&v) {
        let _ = std::fs::write(p, s);
    }
}

/// 删除磁盘缓存（变更后调用，下次冷读触发重扫）。
pub fn delete_cache(name: &str) {
    if let Some(p) = cache_file(name) {
        let _ = std::fs::remove_file(p);
    }
}

impl AppState {
    pub fn new() -> Self {
        Self {
            ui: Arc::new(Mutex::new(UiState {
                theme: "paper".into(),
                language: "zh".into(),
                agents_discovered: 0,
                onboarded: false,
            })),
            #[cfg(feature = "storage")]
            db: None,
            fetch_server_running: Arc::new(AtomicBool::new(false)),
            fetch_server_port: Arc::new(AtomicU16::new(18650)),
            agents_cache: Arc::new(Mutex::new(None)),
            skills_cache: Arc::new(Mutex::new(None)),
        }
    }

    #[cfg(feature = "storage")]
    pub fn with_db(mut self, db: crate::storage::conn::SharedConnection) -> Self {
        self.db = Some(db);
        self
    }
}

pub fn data_dir() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(".skillrouter")
}
