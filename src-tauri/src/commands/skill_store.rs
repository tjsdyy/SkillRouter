//! IPC: 远程 Skill 商店 —— 从服务端（clawheartv2Web `/api/skills`）拉取技能目录。
//! 商店地址存 settings(`skill_store_url`)；未配置则前端回退内置 catalog。

use crate::error::{AppError, AppResult};
use crate::state::AppState;
use serde::Serialize;
use serde_json::Value;
use tauri::State;

const STORE_URL_SETTING: &str = "skill_store_url";

#[derive(Serialize)]
pub struct RemoteSkill {
    pub id: String,
    pub name: String,
    pub description: String,
    pub zh_description: Option<String>,
    pub category: String,
    pub source_url: String,
    pub tags: Vec<String>,
    pub featured: bool,
    pub status: Option<String>,
    pub safety_label: Option<String>,
    pub scan_score: Option<i64>,
    pub install_command: Option<String>,
    pub preview_url: Option<String>,
    pub detail_url: Option<String>,
    pub usage_guide: Option<String>,
    pub metadata: Value,
    pub stars: Option<i64>,
}

#[tauri::command]
pub fn get_skill_store_url(state: State<AppState>) -> AppResult<String> {
    #[cfg(feature = "storage")]
    {
        if let Some(db) = &state.db {
            if let Ok(Some(u)) = crate::storage::queries::settings::get(db, STORE_URL_SETTING) {
                return Ok(u);
            }
        }
    }
    let _ = state;
    Ok(String::new())
}

#[tauri::command]
pub fn set_skill_store_url(state: State<AppState>, url: String) -> AppResult<String> {
    let url = url.trim().trim_end_matches('/').to_string();
    #[cfg(feature = "storage")]
    {
        if let Some(db) = &state.db {
            crate::storage::queries::settings::set(db, STORE_URL_SETTING, &url)
                .map_err(|e| AppError::Other(format!("DB error: {}", e)))?;
        }
    }
    let _ = state;
    Ok(url)
}

/// 从服务端拉取技能目录。base_url 为空时用 settings 里存的地址。
#[tauri::command]
pub async fn fetch_remote_skills(
    state: State<'_, AppState>,
    base_url: Option<String>,
) -> AppResult<Vec<RemoteSkill>> {
    let base = match base_url.filter(|s| !s.trim().is_empty()) {
        Some(b) => b.trim().trim_end_matches('/').to_string(),
        None => {
            #[cfg(feature = "storage")]
            {
                state
                    .db
                    .as_ref()
                    .and_then(|db| crate::storage::queries::settings::get(db, STORE_URL_SETTING).ok().flatten())
                    .unwrap_or_default()
            }
            #[cfg(not(feature = "storage"))]
            {
                String::new()
            }
        }
    };
    if base.is_empty() {
        return Ok(vec![]);
    }

    let url = format!("{}/api/skills?limit=1000", base);
    let http = reqwest::Client::new();
    let resp = http
        .get(&url)
        .header("accept", "application/json")
        .send()
        .await
        .map_err(|e| AppError::Other(format!("拉取失败：{}", e)))?;
    if !resp.status().is_success() {
        return Err(AppError::Other(format!("服务端返回 {}", resp.status().as_u16())));
    }
    let v: Value = resp
        .json()
        .await
        .map_err(|e| AppError::Other(format!("解析失败：{}", e)))?;

    let arr = v.get("skills").and_then(|s| s.as_array()).cloned().unwrap_or_default();
    let skills = arr
        .into_iter()
        .filter_map(|s| {
            Some(RemoteSkill {
                id: s.get("id")?.as_str()?.to_string(),
                name: s.get("name")?.as_str()?.to_string(),
                description: s.get("description").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                zh_description: s.get("zh_description").and_then(|x| x.as_str()).map(String::from),
                category: s.get("category").and_then(|x| x.as_str()).unwrap_or("未分类").to_string(),
                source_url: s.get("source_url").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                tags: s
                    .get("tags")
                    .and_then(|t| t.as_array())
                    .map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect())
                    .unwrap_or_default(),
                featured: s.get("featured").and_then(|x| x.as_bool()).unwrap_or(false),
                status: s.get("status").and_then(|x| x.as_str()).map(String::from),
                safety_label: s.get("safety_label").and_then(|x| x.as_str()).map(String::from),
                scan_score: s.get("scan_score").and_then(|x| x.as_i64()),
                install_command: s.get("install_command").and_then(|x| x.as_str()).map(String::from),
                preview_url: s.get("preview_url").and_then(|x| x.as_str()).map(String::from),
                detail_url: s.get("detail_url").and_then(|x| x.as_str()).map(String::from),
                usage_guide: s.get("usage_guide").and_then(|x| x.as_str()).map(String::from),
                metadata: s.get("metadata").cloned().unwrap_or_else(|| serde_json::json!({})),
                stars: s.get("stars").and_then(|x| x.as_i64()),
            })
        })
        .collect();
    Ok(skills)
}
