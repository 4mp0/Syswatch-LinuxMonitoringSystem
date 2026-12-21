use crate::models::AlertInfo;
use sqlx::{Pool, Sqlite};

pub async fn list_alerts(pool: &Pool<Sqlite>) -> Result<Vec<AlertInfo>, sqlx::Error> {
    let rows = sqlx::query_as::<_, (i64, String, String, String, i64, i64)>(
        "SELECT id, title, severity, message, timestamp_ms, acknowledged FROM alerts ORDER BY timestamp_ms DESC LIMIT 500",
    )
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(
            |(id, title, severity, message, timestamp_ms, acknowledged)| AlertInfo {
                id,
                title,
                severity,
                message,
                timestamp_ms: timestamp_ms.max(0) as u64,
                acknowledged: acknowledged != 0,
            },
        )
        .collect())
}

pub async fn acknowledge_alert(pool: &Pool<Sqlite>, id: i64) -> Result<bool, sqlx::Error> {
    let result = sqlx::query("UPDATE alerts SET acknowledged = 1 WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn add_alert(
    pool: &Pool<Sqlite>,
    title: &str,
    severity: &str,
    message: &str,
    timestamp_ms: i64,
) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO alerts (title, severity, message, timestamp_ms) VALUES (?, ?, ?, ?)")
        .bind(title)
        .bind(severity)
        .bind(message)
        .bind(timestamp_ms)
        .execute(pool)
        .await?;
    Ok(())
}
