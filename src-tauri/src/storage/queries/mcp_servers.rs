//! MCP 服务器实例的持久化（用户接入的 MCP，含完整连接配置 + 应用到哪些 Agent）。
#![cfg(feature = "storage")]

use crate::storage::conn::SharedConnection;
use rusqlite::params;

#[derive(Debug, Clone)]
pub struct McpServerRow {
    pub id: String,
    pub name: String,
    pub preset_id: Option<String>,
    pub transport: String,
    pub command: Option<String>,
    pub args_json: Option<String>,
    pub url: Option<String>,
    pub env_json: Option<String>,
    pub agent_ids_json: Option<String>,
    pub enabled: bool,
    pub created_at: String,
    pub updated_at: String,
}

const COLS: &str = "id, name, preset_id, transport, command, args_json, url, env_json, agent_ids_json, enabled, created_at, updated_at";

fn row_from(r: &rusqlite::Row) -> rusqlite::Result<McpServerRow> {
    Ok(McpServerRow {
        id: r.get(0)?,
        name: r.get(1)?,
        preset_id: r.get(2)?,
        transport: r.get(3)?,
        command: r.get(4)?,
        args_json: r.get(5)?,
        url: r.get(6)?,
        env_json: r.get(7)?,
        agent_ids_json: r.get(8)?,
        enabled: r.get::<_, i32>(9)? != 0,
        created_at: r.get(10)?,
        updated_at: r.get(11)?,
    })
}

pub fn list(conn: &SharedConnection) -> rusqlite::Result<Vec<McpServerRow>> {
    let c = conn.lock().unwrap();
    let mut stmt = c.prepare(&format!("SELECT {} FROM mcp_servers ORDER BY created_at", COLS))?;
    let rows = stmt.query_map([], row_from)?;
    rows.collect()
}

pub fn get(conn: &SharedConnection, id: &str) -> rusqlite::Result<Option<McpServerRow>> {
    let c = conn.lock().unwrap();
    match c.query_row(
        &format!("SELECT {} FROM mcp_servers WHERE id = ?1", COLS),
        params![id],
        row_from,
    ) {
        Ok(r) => Ok(Some(r)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(e),
    }
}

/// 新增或更新一条 MCP 实例（id 为主键 upsert）。
#[allow(clippy::too_many_arguments)]
pub fn upsert(conn: &SharedConnection, row: &McpServerRow) -> rusqlite::Result<()> {
    let c = conn.lock().unwrap();
    c.execute(
        "INSERT INTO mcp_servers(id, name, preset_id, transport, command, args_json, url, env_json, agent_ids_json, enabled, created_at, updated_at)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
         ON CONFLICT(id) DO UPDATE SET
           name=excluded.name, preset_id=excluded.preset_id, transport=excluded.transport,
           command=excluded.command, args_json=excluded.args_json, url=excluded.url,
           env_json=excluded.env_json, agent_ids_json=excluded.agent_ids_json,
           enabled=excluded.enabled, updated_at=excluded.updated_at",
        params![
            row.id, row.name, row.preset_id, row.transport, row.command, row.args_json,
            row.url, row.env_json, row.agent_ids_json, row.enabled as i32,
            row.created_at, row.updated_at
        ],
    )?;
    Ok(())
}

pub fn set_enabled(conn: &SharedConnection, id: &str, enabled: bool, now: &str) -> rusqlite::Result<()> {
    let c = conn.lock().unwrap();
    c.execute(
        "UPDATE mcp_servers SET enabled = ?2, updated_at = ?3 WHERE id = ?1",
        params![id, enabled as i32, now],
    )?;
    Ok(())
}

pub fn delete(conn: &SharedConnection, id: &str) -> rusqlite::Result<()> {
    let c = conn.lock().unwrap();
    c.execute("DELETE FROM mcp_servers WHERE id = ?1", params![id])?;
    Ok(())
}
