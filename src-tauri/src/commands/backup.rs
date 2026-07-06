//! IPC: GitHub 备份 —— 把「模型 / MCP / 中心库技能」打包成 JSON 推到私有 Gist。
//!
//! - 不含真实 API key（provider key 存 Keychain，不外传）；只备份配置结构 + 技能内容。
//! - 首次创建 Gist，之后按 settings 里存的 gist_id 更新同一个。

use crate::error::{AppError, AppResult};
use crate::state::AppState;
use serde::Serialize;
use serde_json::{json, Value};
use tauri::State;

const GIST_ID_SETTING: &str = "github_gist_id";
const BACKUP_FILENAME: &str = "skillrouter-backup.json";

#[derive(Serialize)]
pub struct BackupResult {
    pub gist_id: String,
    pub url: String,
    pub providers: usize,
    pub mcp_servers: usize,
    pub skills: usize,
}

#[derive(Serialize)]
pub struct BackupInfo {
    pub gist_id: Option<String>,
}

/// 上次备份的 gist_id（有则 UI 显示"已备份"）。
#[tauri::command]
pub fn get_backup_info(state: State<AppState>) -> AppResult<BackupInfo> {
    #[cfg(feature = "storage")]
    {
        if let Some(db) = &state.db {
            let gist_id = crate::storage::queries::settings::get(db, GIST_ID_SETTING)
                .ok()
                .flatten()
                .filter(|s| !s.is_empty());
            return Ok(BackupInfo { gist_id });
        }
    }
    let _ = state;
    Ok(BackupInfo { gist_id: None })
}

/// 收集要备份的数据（同步读 DB + 中心库目录），返回 (bundle_json, counts)。
#[cfg(feature = "storage")]
fn collect_bundle(
    db: &crate::storage::conn::SharedConnection,
) -> Result<(Value, usize, usize, usize), String> {
    // 模型 profiles（不含 key）
    let providers: Vec<Value> = crate::storage::queries::providers::list(db)
        .map_err(|e| e.to_string())?
        .into_iter()
        .map(|p| {
            json!({
                "id": p.id, "name": p.name, "provider_kind": p.provider_kind,
                "protocol": p.protocol, "base_url": p.base_url,
                "default_model": p.default_model, "headers_json": p.headers_json,
                "is_default": p.is_default, "enabled": p.enabled,
            })
        })
        .collect();

    // MCP 实例（含连接配置；env 里的 secret 也在其中，属于用户自己的私有 gist）
    let mcp: Vec<Value> = crate::storage::queries::mcp_servers::list(db)
        .map_err(|e| e.to_string())?
        .into_iter()
        .map(|m| {
            json!({
                "id": m.id, "name": m.name, "preset_id": m.preset_id, "transport": m.transport,
                "command": m.command, "args_json": m.args_json, "url": m.url,
                "env_json": m.env_json, "agent_ids_json": m.agent_ids_json, "enabled": m.enabled,
            })
        })
        .collect();

    // 中心库技能：读 ~/.agents/skills/<id>/SKILL.md
    let mut skills: Vec<Value> = Vec::new();
    if let Some(home) = dirs::home_dir() {
        let dir = home.join(".agents/skills");
        if let Ok(entries) = std::fs::read_dir(&dir) {
            for e in entries.flatten() {
                if !e.path().is_dir() {
                    continue;
                }
                let id = e.file_name().to_string_lossy().to_string();
                for cand in &["SKILL.md", "skill.md"] {
                    if let Ok(content) = std::fs::read_to_string(e.path().join(cand)) {
                        skills.push(json!({ "id": id, "skill_md": content }));
                        break;
                    }
                }
            }
        }
    }

    let bundle = json!({
        "version": 1,
        "app": "SkillRouter",
        "exported_at": crate::state::now_unix(),
        "providers": providers,
        "mcp_servers": mcp,
        "skills": skills,
    });
    Ok((bundle, providers.len(), mcp.len(), skills.len()))
}

/// 备份到 GitHub Gist（私有）。首次创建，之后更新同一 gist。
#[tauri::command]
pub async fn github_backup(state: State<'_, AppState>, token: String) -> AppResult<BackupResult> {
    let token = token.trim().to_string();
    if token.is_empty() {
        return Err(AppError::Other("请填写 GitHub Token".into()));
    }

    #[cfg(feature = "storage")]
    {
        let (bundle, np, nm, ns, existing_gist) = {
            let db = state
                .db
                .as_ref()
                .ok_or_else(|| AppError::Other("storage 未启用".into()))?;
            let (bundle, np, nm, ns) = collect_bundle(db).map_err(AppError::Other)?;
            let existing = crate::storage::queries::settings::get(db, GIST_ID_SETTING)
                .ok()
                .flatten()
                .filter(|s| !s.is_empty());
            (bundle, np, nm, ns, existing)
        };
        let http = reqwest::Client::new();

        let content = serde_json::to_string_pretty(&bundle)
            .map_err(|e| AppError::Other(format!("序列化失败：{}", e)))?;
        let body = json!({
            "description": "SkillRouter 备份（模型 / MCP / 中心库技能）",
            "public": false,
            "files": { BACKUP_FILENAME: { "content": content } },
        });

        let (method, url) = match &existing_gist {
            Some(id) => ("PATCH", format!("https://api.github.com/gists/{}", id)),
            None => ("POST", "https://api.github.com/gists".to_string()),
        };
        let req = if method == "PATCH" {
            http.patch(&url)
        } else {
            http.post(&url)
        };
        let resp = req
            .header("Authorization", format!("Bearer {}", token))
            .header("User-Agent", "SkillRouter")
            .header("Accept", "application/vnd.github+json")
            .json(&body)
            .send()
            .await
            .map_err(|e| AppError::Other(format!("请求 GitHub 失败：{}", e)))?;

        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        if !status.is_success() {
            return Err(AppError::Other(format!(
                "GitHub 返回 {}：{}",
                status.as_u16(),
                text.chars().take(200).collect::<String>()
            )));
        }
        let v: Value = serde_json::from_str(&text)
            .map_err(|e| AppError::Other(format!("解析 GitHub 响应失败：{}", e)))?;
        let gist_id = v
            .get("id")
            .and_then(|x| x.as_str())
            .unwrap_or_default()
            .to_string();
        let html_url = v
            .get("html_url")
            .and_then(|x| x.as_str())
            .unwrap_or_default()
            .to_string();

        if let Some(db) = &state.db {
            let _ = crate::storage::queries::settings::set(db, GIST_ID_SETTING, &gist_id);
        }
        return Ok(BackupResult {
            gist_id,
            url: html_url,
            providers: np,
            mcp_servers: nm,
            skills: ns,
        });
    }
    #[cfg(not(feature = "storage"))]
    {
        let _ = (state, token);
        Err(AppError::NotImplemented("storage feature disabled"))
    }
}
