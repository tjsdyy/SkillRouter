//! IPC: Agent 发现
use crate::agents::{scanner::Scanner, DiscoveredAgent};
use crate::commands::agent_decisions::{apply_decisions, load_decisions};
use crate::error::AppResult;
use crate::state::{now_unix, AppState};
use tauri::State;

/// 强制重扫 Agent 并写入内存 + 磁盘缓存（未应用 decisions 的 raw）。
fn scan_agents_now(state: &AppState) -> Vec<DiscoveredAgent> {
    let raw = Scanner::with_default_platforms().scan_once();
    let at = now_unix();
    *state.agents_cache.lock().unwrap() = Some((raw.clone(), at));
    crate::state::save_cache("agents", &raw, at);
    raw
}

/// 读缓存（内存 → 磁盘 → 扫盘）。返回未应用 decisions 的 raw。
fn get_or_scan_agents(state: &AppState) -> Vec<DiscoveredAgent> {
    if let Some((data, _)) = state.agents_cache.lock().unwrap().as_ref() {
        return data.clone();
    }
    if let Some((data, at)) = crate::state::load_cache::<Vec<DiscoveredAgent>>("agents") {
        *state.agents_cache.lock().unwrap() = Some((data.clone(), at));
        return data;
    }
    scan_agents_now(state)
}

#[tauri::command]
pub fn list_agents(state: State<AppState>) -> AppResult<Vec<DiscoveredAgent>> {
    let raw = get_or_scan_agents(&state);
    let decisions = load_decisions(&state);
    Ok(apply_decisions(raw, &decisions))
}

/// 手动重扫 Agent（强制刷新缓存）
#[tauri::command]
pub fn discover_agents_now(state: State<AppState>) -> AppResult<Vec<DiscoveredAgent>> {
    let raw = scan_agents_now(&state);
    let decisions = load_decisions(&state);
    Ok(apply_decisions(raw, &decisions))
}

/// 列出 Agent 上的 MCP servers（读 agents 缓存）
#[tauri::command]
pub fn list_mcp_servers(
    state: State<AppState>,
    agent_id: Option<String>,
) -> AppResult<Vec<serde_json::Value>> {
    let agents = get_or_scan_agents(&state);
    let mut out = Vec::new();
    for ag in agents {
        let id = format!("{}/{}", ag.platform, ag.agent_name);
        if let Some(f) = &agent_id {
            if f != &id {
                continue;
            }
        }
        for srv in &ag.mcp_servers {
            out.push(serde_json::json!({
                "agent_id": id,
                "agent_platform": ag.platform,
                "agent_name": ag.agent_name,
                "server_name": srv,
                "config_path": ag.config_path,
            }));
        }
    }
    Ok(out)
}

/// 扫描状态（各域上次扫描的 unix 秒；0 = 尚未扫描）
#[tauri::command]
pub fn get_scan_status(state: State<AppState>) -> AppResult<serde_json::Value> {
    let agents_at = state.agents_cache.lock().unwrap().as_ref().map(|(_, t)| *t).unwrap_or(0);
    let skills_at = state.skills_cache.lock().unwrap().as_ref().map(|(_, t)| *t).unwrap_or(0);
    Ok(serde_json::json!({ "agents_at": agents_at, "skills_at": skills_at }))
}
