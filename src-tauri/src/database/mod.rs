pub mod alerts;
pub mod metrics;
pub mod settings;

pub use alerts::{acknowledge_alert, add_alert, list_alerts};
pub use metrics::{get_metrics_history, record_metrics, trim_alerts, trim_metrics};
pub use settings::{get_setting, set_setting};

use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::{Pool, Sqlite};
use std::path::Path;

pub async fn init_database(data_dir: &Path) -> Result<Pool<Sqlite>, sqlx::Error> {
    tokio::fs::create_dir_all(data_dir).await?;
    #[cfg(unix)]
    tokio::fs::set_permissions(data_dir, std::fs::Permissions::from_mode(0o700)).await?;

    let db_path = data_dir.join("syswatch.db");
    let options = SqliteConnectOptions::new()
        .filename(&db_path)
        .create_if_missing(true)
        .journal_mode(sqlx::sqlite::SqliteJournalMode::Wal);

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(options)
        .await?;

    run_migrations(&pool).await?;
    #[cfg(unix)]
    tokio::fs::set_permissions(&db_path, std::fs::Permissions::from_mode(0o600)).await?;

    tracing::info!(path = ?db_path, "SQLite database initialised successfully");
    Ok(pool)
}

#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;

async fn run_migrations(pool: &Pool<Sqlite>) -> Result<(), sqlx::Error> {
    for statement in [
        "CREATE TABLE IF NOT EXISTS metrics_history (timestamp_ms INTEGER PRIMARY KEY, cpu_percent REAL NOT NULL, memory_percent REAL NOT NULL)",
        "CREATE INDEX IF NOT EXISTS idx_metrics_history_timestamp ON metrics_history(timestamp_ms)",
        "CREATE TABLE IF NOT EXISTS alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, severity TEXT NOT NULL, message TEXT NOT NULL, timestamp_ms INTEGER NOT NULL, acknowledged INTEGER NOT NULL DEFAULT 0)",
        "CREATE INDEX IF NOT EXISTS idx_alerts_timestamp ON alerts(timestamp_ms DESC)",
        "CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    ] {
        sqlx::query(statement).execute(pool).await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_are_repeatable_and_create_all_expected_tables() {
        tauri::async_runtime::block_on(async {
            let pool = SqlitePoolOptions::new()
                .max_connections(1)
                .connect("sqlite::memory:")
                .await
                .expect("in-memory database");

            run_migrations(&pool).await.expect("first migration run");
            run_migrations(&pool).await.expect("repeat migration run");

            let tables: Vec<String> = sqlx::query_scalar(
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
            )
            .fetch_all(&pool)
            .await
            .expect("query tables");
            assert_eq!(tables, ["alerts", "app_settings", "metrics_history"]);

            set_setting(&pool, "test", "stored")
                .await
                .expect("save setting");
            assert_eq!(
                get_setting(&pool, "test").await.expect("read setting"),
                Some("stored".into())
            );
            record_metrics(&pool, 1000, 25.0, 50.0)
                .await
                .expect("record metrics");
            assert_eq!(
                get_metrics_history(&pool, 0, 1000)
                    .await
                    .expect("read history"),
                [(1000, 25.0, 50.0)]
            );
            record_metrics(&pool, 1500, 35.0, 70.0)
                .await
                .expect("record a second metrics point");
            assert_eq!(
                get_metrics_history(&pool, 0, 1000)
                    .await
                    .expect("read downsampled history"),
                [(1000, 30.0, 60.0)]
            );
            add_alert(&pool, "CPU warning", "warning", "usage high", 1000)
                .await
                .expect("add alert");
            let alerts = list_alerts(&pool).await.expect("list alerts");
            assert_eq!(alerts.len(), 1);
            assert!(!alerts[0].acknowledged);
            assert!(acknowledge_alert(&pool, alerts[0].id)
                .await
                .expect("acknowledge alert"));
            assert!(list_alerts(&pool).await.expect("list acknowledged")[0].acknowledged);
            assert_eq!(trim_metrics(&pool, 1001).await.expect("trim history"), 1);
            add_alert(&pool, "Memory warning", "warning", "usage high", 2000)
                .await
                .expect("add recent alert");
            assert_eq!(trim_alerts(&pool, 1500).await.expect("trim alerts"), 1);
            let retained_alerts = list_alerts(&pool).await.expect("read retained alerts");
            assert_eq!(retained_alerts.len(), 1);
            assert_eq!(retained_alerts[0].timestamp_ms, 2000);
        });
    }
}
