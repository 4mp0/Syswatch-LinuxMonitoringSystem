use sqlx::{Pool, Sqlite};

pub async fn record_metrics(
    pool: &Pool<Sqlite>,
    timestamp_ms: i64,
    cpu_percent: f64,
    memory_percent: f64,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT OR REPLACE INTO metrics_history (timestamp_ms, cpu_percent, memory_percent) VALUES (?, ?, ?)",
    )
    .bind(timestamp_ms)
    .bind(cpu_percent)
    .bind(memory_percent)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn trim_alerts(pool: &Pool<Sqlite>, cutoff_ms: i64) -> Result<u64, sqlx::Error> {
    let result = sqlx::query("DELETE FROM alerts WHERE timestamp_ms < ?")
        .bind(cutoff_ms)
        .execute(pool)
        .await?;
    Ok(result.rows_affected())
}

pub async fn trim_metrics(pool: &Pool<Sqlite>, cutoff_ms: i64) -> Result<u64, sqlx::Error> {
    let result = sqlx::query("DELETE FROM metrics_history WHERE timestamp_ms < ?")
        .bind(cutoff_ms)
        .execute(pool)
        .await?;
    Ok(result.rows_affected())
}

pub async fn get_metrics_history(
    pool: &Pool<Sqlite>,
    since_ms: i64,
    bucket_ms: i64,
) -> Result<Vec<(i64, f64, f64)>, sqlx::Error> {
    sqlx::query_as(
        "SELECT (timestamp_ms / ?) * ? AS bucket_ms, AVG(cpu_percent), AVG(memory_percent) FROM metrics_history WHERE timestamp_ms >= ? GROUP BY bucket_ms ORDER BY bucket_ms ASC",
    )
    .bind(bucket_ms)
    .bind(bucket_ms)
    .bind(since_ms)
    .fetch_all(pool)
    .await
}
