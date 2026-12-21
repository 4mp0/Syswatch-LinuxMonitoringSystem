use tauri::State;

use crate::database::{
    acknowledge_alert, get_metrics_history, get_setting, list_alerts, set_setting,
};
use crate::errors::{AppError, AppResult};
use crate::models::{AlertInfo, AppSettings, MetricHistoryPoint};
use crate::services::state::AppState;

fn db_error(message: impl Into<String>) -> AppError {
    AppError::Monitoring(message.into())
}

#[tauri::command(async)]
pub async fn get_analytics_settings(state: State<'_, AppState>) -> AppResult<AppSettings> {
    let pool = state.database().map_err(db_error)?;
    let value = get_setting(&pool, "analytics.settings")
        .await
        .map_err(|error| db_error(error.to_string()))?;
    let Some(value) = value else {
        return Ok(AppSettings::default());
    };
    match AppSettings::try_from_saved_json(&value) {
        Some(settings) => Ok(settings),
        None => {
            tracing::warn!("saved analytics settings are invalid; using defaults");
            Ok(AppSettings::default())
        }
    }
}

#[tauri::command(async)]
pub async fn save_analytics_settings(
    settings: AppSettings,
    state: State<'_, AppState>,
) -> AppResult<AppSettings> {
    if !settings.is_valid() {
        return Err(db_error("settings values are outside supported ranges"));
    }

    let pool = state.database().map_err(db_error)?;
    let previous = state.analytics_settings().map_err(db_error)?;
    state
        .set_analytics_settings(settings.clone())
        .map_err(db_error)?;

    let value = serde_json::to_string(&settings).map_err(|error| db_error(error.to_string()))?;
    if let Err(error) = set_setting(&pool, "analytics.settings", &value).await {
        if let Err(rollback_error) = state.set_analytics_settings(previous) {
            tracing::error!(
                error = %rollback_error,
                "failed to rollback analytics runtime settings after database save failure"
            );
        }
        return Err(db_error(error.to_string()));
    }
    Ok(settings)
}

#[tauri::command(async)]
pub async fn get_analytics_history(
    hours: u32,
    state: State<'_, AppState>,
) -> AppResult<Vec<MetricHistoryPoint>> {
    if !(1..=24 * 30).contains(&hours) {
        return Err(db_error("history range must be between 1 hour and 30 days"));
    }
    let since_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|error| db_error(error.to_string()))?
        .as_millis() as i64
        - i64::from(hours) * 60 * 60 * 1000;
    let bucket_ms = (i64::from(hours) * 60 * 60 * 1000 / 600).max(1_000);
    let pool = state.database().map_err(db_error)?;
    get_metrics_history(&pool, since_ms, bucket_ms)
        .await
        .map_err(|error| db_error(error.to_string()))
        .map(|rows| {
            rows.into_iter()
                .map(
                    |(timestamp_ms, cpu_percent, memory_percent)| MetricHistoryPoint {
                        timestamp_ms: timestamp_ms.max(0) as u64,
                        cpu_percent,
                        memory_percent,
                    },
                )
                .collect()
        })
}

#[tauri::command(async)]
pub async fn get_alerts(state: State<'_, AppState>) -> AppResult<Vec<AlertInfo>> {
    let pool = state.database().map_err(db_error)?;
    list_alerts(&pool)
        .await
        .map_err(|error| db_error(error.to_string()))
}

#[tauri::command(async)]
pub async fn acknowledge_alert_command(id: i64, state: State<'_, AppState>) -> AppResult<bool> {
    let pool = state.database().map_err(db_error)?;
    acknowledge_alert(&pool, id)
        .await
        .map_err(|error| db_error(error.to_string()))
}
