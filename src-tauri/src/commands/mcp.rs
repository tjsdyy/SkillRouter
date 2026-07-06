//! IPC: MCP 服务器实例管理 + 一键写入各 Agent 的 mcpServers 配置。
//!
//! 设计：
//! - 用户从预设/自定义接入 → 存 mcp_servers 表（完整连接配置 + 应用到哪些 Agent）。
//! - 每次变更后 `sync_all_agents`：把 enabled 且分配到该平台的实例写进对应 Agent 的 mcp 配置文件；
//!   只增删「我们管理的」key（名字在实例集合里的），绝不动用户手配的其它 MCP。
//! - transport=stdio → {command,args,env}；http → {type,url,headers}。

use crate::error::{AppError, AppResult};
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use tauri::State;

#[derive(Serialize)]
pub struct McpServerDto {
    pub id: String,
    pub name: String,
    pub preset_id: Option<String>,
    pub transport: String,
    pub command: Option<String>,
    pub args: Vec<String>,
    pub url: Option<String>,
    pub env: Map<String, Value>,
    pub agent_ids: Vec<String>,
    pub enabled: bool,
}

#[derive(Deserialize)]
pub struct McpUpsertInput {
    pub id: String,
    pub name: String,
    pub preset_id: Option<String>,
    pub transport: String,
    pub command: Option<String>,
    pub args: Option<Vec<String>>,
    pub url: Option<String>,
    pub env: Option<Map<String, Value>>,
    pub agent_ids: Option<Vec<String>>,
    pub enabled: Option<bool>,
}

#[cfg(feature = "storage")]
fn row_to_dto(r: crate::storage::queries::mcp_servers::McpServerRow) -> McpServerDto {
    McpServerDto {
        id: r.id,
        name: r.name,
        preset_id: r.preset_id,
        transport: r.transport,
        command: r.command,
        args: r
            .args_json
            .as_deref()
            .and_then(|s| serde_json::from_str(s).ok())
            .unwrap_or_default(),
        url: r.url,
        env: r
            .env_json
            .as_deref()
            .and_then(|s| serde_json::from_str(s).ok())
            .unwrap_or_default(),
        agent_ids: r
            .agent_ids_json
            .as_deref()
            .and_then(|s| serde_json::from_str(s).ok())
            .unwrap_or_default(),
        enabled: r.enabled,
    }
}

#[tauri::command]
pub fn list_mcp_instances(state: State<AppState>) -> AppResult<Vec<McpServerDto>> {
    #[cfg(feature = "storage")]
    {
        if let Some(db) = &state.db {
            let rows = crate::storage::queries::mcp_servers::list(db)
                .map_err(|e| AppError::Other(format!("DB error: {}", e)))?;
            return Ok(rows.into_iter().map(row_to_dto).collect());
        }
    }
    let _ = state;
    Ok(vec![])
}

#[tauri::command]
pub fn upsert_mcp_instance(state: State<AppState>, input: McpUpsertInput) -> AppResult<McpServerDto> {
    #[cfg(feature = "storage")]
    {
        if let Some(db) = &state.db {
            use crate::storage::queries::mcp_servers::{self, McpServerRow};
            let now = crate::state::now_unix().to_string();
            let created_at = mcp_servers::get(db, &input.id)
                .map_err(|e| AppError::Other(format!("DB error: {}", e)))?
                .map(|r| r.created_at)
                .unwrap_or_else(|| now.clone());
            let transport = if input.transport == "http" { "http" } else { "stdio" };
            let row = McpServerRow {
                id: input.id,
                name: input.name,
                preset_id: input.preset_id,
                transport: transport.to_string(),
                command: input.command,
                args_json: Some(serde_json::to_string(&input.args.unwrap_or_default()).unwrap_or_else(|_| "[]".into())),
                url: input.url,
                env_json: Some(
                    serde_json::to_string(&input.env.unwrap_or_default()).unwrap_or_else(|_| "{}".into()),
                ),
                agent_ids_json: Some(
                    serde_json::to_string(&input.agent_ids.unwrap_or_default()).unwrap_or_else(|_| "[]".into()),
                ),
                enabled: input.enabled.unwrap_or(true),
                created_at,
                updated_at: now,
            };
            mcp_servers::upsert(db, &row).map_err(|e| AppError::Other(format!("DB error: {}", e)))?;
            sync_all_agents(db).map_err(AppError::Other)?;
            return Ok(row_to_dto(row));
        }
    }
    let _ = (state, input);
    Err(AppError::NotImplemented("storage feature disabled"))
}

#[tauri::command]
pub fn set_mcp_instance_enabled(state: State<AppState>, id: String, enabled: bool) -> AppResult<()> {
    #[cfg(feature = "storage")]
    {
        if let Some(db) = &state.db {
            let now = crate::state::now_unix().to_string();
            crate::storage::queries::mcp_servers::set_enabled(db, &id, enabled, &now)
                .map_err(|e| AppError::Other(format!("DB error: {}", e)))?;
            sync_all_agents(db).map_err(AppError::Other)?;
            return Ok(());
        }
    }
    let _ = (state, id, enabled);
    Ok(())
}

#[tauri::command]
pub fn delete_mcp_instance(state: State<AppState>, id: String) -> AppResult<()> {
    #[cfg(feature = "storage")]
    {
        if let Some(db) = &state.db {
            crate::storage::queries::mcp_servers::delete(db, &id)
                .map_err(|e| AppError::Other(format!("DB error: {}", e)))?;
            sync_all_agents(db).map_err(AppError::Other)?;
            return Ok(());
        }
    }
    let _ = (state, id);
    Ok(())
}

// ──────────────────────────────────────────────────────────────────
// 写入各 Agent 的 mcpServers 配置
// ──────────────────────────────────────────────────────────────────

/// 目前支持一键写入的平台（都用顶层 `mcpServers` JSON 对象）。
#[cfg(feature = "storage")]
const MCP_PLATFORMS: &[&str] = &["claude", "cursor", "gemini", "openeva"];

#[cfg(feature = "storage")]
fn mcp_file_for(platform: &str) -> Option<std::path::PathBuf> {
    let home = dirs::home_dir()?;
    Some(match platform {
        "claude" => home.join(".claude/.mcp.json"),
        "cursor" => home.join(".cursor/mcp.json"),
        "gemini" => home.join(".gemini/settings.json"),
        "openeva" => home.join(".openeva/mcp.json"),
        _ => return None,
    })
}

#[cfg(feature = "storage")]
fn entry_for(r: &crate::storage::queries::mcp_servers::McpServerRow) -> Value {
    let env: Value = r
        .env_json
        .as_deref()
        .and_then(|s| serde_json::from_str(s).ok())
        .unwrap_or_else(|| json!({}));
    let has_env = env.as_object().map(|o| !o.is_empty()).unwrap_or(false);
    if r.transport == "http" {
        let mut m = json!({ "type": "http", "url": r.url.clone().unwrap_or_default() });
        if has_env {
            m["headers"] = env;
        }
        m
    } else {
        let args: Value = r
            .args_json
            .as_deref()
            .and_then(|s| serde_json::from_str(s).ok())
            .unwrap_or_else(|| json!([]));
        let mut m = json!({ "command": r.command.clone().unwrap_or_default(), "args": args });
        if has_env {
            m["env"] = env;
        }
        m
    }
}

#[cfg(feature = "storage")]
fn read_json_obj(path: &std::path::Path) -> Map<String, Value> {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v.as_object().cloned())
        .unwrap_or_default()
}

/// 对每个支持的平台文件做一次全量对账：删掉我们上次写的 key，重写当前 enabled+已分配 的实例。
/// 不触碰用户手配的其它 MCP（名字不在我们实例集合里的 key 保留）。
#[cfg(feature = "storage")]
fn sync_all_agents(db: &crate::storage::conn::SharedConnection) -> Result<(), String> {
    let all = crate::storage::queries::mcp_servers::list(db).map_err(|e| e.to_string())?;
    let managed: std::collections::HashSet<String> = all.iter().map(|r| r.name.clone()).collect();

    for platform in MCP_PLATFORMS {
        let Some(path) = mcp_file_for(platform) else { continue };
        let prefix = format!("{}/", platform);

        let desired: Vec<&crate::storage::queries::mcp_servers::McpServerRow> = all
            .iter()
            .filter(|r| r.enabled)
            .filter(|r| {
                r.agent_ids_json
                    .as_deref()
                    .and_then(|s| serde_json::from_str::<Vec<String>>(s).ok())
                    .unwrap_or_default()
                    .iter()
                    .any(|a| a.starts_with(&prefix))
            })
            .collect();

        let exists = path.exists();
        if desired.is_empty() && !exists {
            continue;
        }

        let mut root = read_json_obj(&path);
        let servers_val = root
            .entry("mcpServers".to_string())
            .or_insert_with(|| Value::Object(Map::new()));
        if !servers_val.is_object() {
            *servers_val = Value::Object(Map::new());
        }
        let obj = servers_val.as_object_mut().unwrap();
        obj.retain(|k, _| !managed.contains(k)); // 清掉我们上次写的
        for r in &desired {
            obj.insert(r.name.clone(), entry_for(r));
        }

        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let s = serde_json::to_string_pretty(&Value::Object(root)).map_err(|e| e.to_string())?;
        std::fs::write(&path, format!("{}\n", s)).map_err(|e| e.to_string())?;
        tracing::info!(platform, path = %path.display(), n = desired.len(), "mcp config synced");
    }
    Ok(())
}
