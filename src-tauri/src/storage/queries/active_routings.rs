//! Active routings —— Agent → Provider Profile 的实时路由映射。
//! 代理收到请求时以 virtual_key 反查 profile_id；UI 据此展示每个 Agent 当前走哪个 provider。
#![cfg(feature = "storage")]

use crate::storage::conn::SharedConnection;
use rusqlite::params;

#[derive(Debug, Clone)]
pub struct ActiveRoutingRow {
    pub agent_id: String,
    pub profile_id: String,
    pub virtual_key: String,
    pub updated_at: String,
}

fn row_from(row: &rusqlite::Row) -> rusqlite::Result<ActiveRoutingRow> {
    Ok(ActiveRoutingRow {
        agent_id: row.get(0)?,
        profile_id: row.get(1)?,
        virtual_key: row.get(2)?,
        updated_at: row.get(3)?,
    })
}

const SELECT_COLS: &str = "agent_id, profile_id, virtual_key, updated_at";

/// 列出全部路由映射（按更新时间倒序）。
pub fn list(conn: &SharedConnection) -> rusqlite::Result<Vec<ActiveRoutingRow>> {
    let c = conn.lock().unwrap();
    let mut stmt = c.prepare(&format!(
        "SELECT {} FROM active_routings ORDER BY updated_at DESC",
        SELECT_COLS
    ))?;
    let rows = stmt.query_map([], row_from)?;
    rows.collect()
}

/// 取某 Agent 的当前路由。
pub fn get(conn: &SharedConnection, agent_id: &str) -> rusqlite::Result<Option<ActiveRoutingRow>> {
    let c = conn.lock().unwrap();
    match c.query_row(
        &format!("SELECT {} FROM active_routings WHERE agent_id = ?1", SELECT_COLS),
        params![agent_id],
        row_from,
    ) {
        Ok(r) => Ok(Some(r)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(e),
    }
}

/// 按 Agent 固定虚拟 key 反查当前路由。
/// 中央动态路由的核心：代理收到 Agent 的固定 key → 查出它当前指向哪个 profile。
pub fn get_by_virtual_key(
    conn: &SharedConnection,
    virtual_key: &str,
) -> rusqlite::Result<Option<ActiveRoutingRow>> {
    let c = conn.lock().unwrap();
    match c.query_row(
        &format!(
            "SELECT {} FROM active_routings WHERE virtual_key = ?1",
            SELECT_COLS
        ),
        params![virtual_key],
        row_from,
    ) {
        Ok(r) => Ok(Some(r)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(e),
    }
}

/// 设置/更新某 Agent 的路由到指定 profile（agent_id 为主键，upsert）。
pub fn upsert(
    conn: &SharedConnection,
    agent_id: &str,
    profile_id: &str,
    virtual_key: &str,
) -> rusqlite::Result<()> {
    let c = conn.lock().unwrap();
    c.execute(
        "INSERT INTO active_routings(agent_id, profile_id, virtual_key, updated_at)
         VALUES (?1, ?2, ?3, datetime('now'))
         ON CONFLICT(agent_id) DO UPDATE SET
           profile_id = excluded.profile_id,
           virtual_key = excluded.virtual_key,
           updated_at = datetime('now')",
        params![agent_id, profile_id, virtual_key],
    )?;
    Ok(())
}

/// 清除某 Agent 的路由（取消路由）。
pub fn delete(conn: &SharedConnection, agent_id: &str) -> rusqlite::Result<()> {
    let c = conn.lock().unwrap();
    c.execute("DELETE FROM active_routings WHERE agent_id = ?1", params![agent_id])?;
    Ok(())
}
