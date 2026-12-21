use tauri::State;

use crate::errors::AppResult;
use crate::models::{DisksSnapshot, MetricsHistory, ProcessesSnapshot, SensorInfo, SystemMetrics};
use crate::monitoring::get_hw_sensors;
use crate::services::state::AppState;

/// Latest CPU, memory and disk snapshots. Returns `None` until the first
/// background sample completes (normally within ~300 ms of startup).
#[tauri::command(async)]
pub fn get_system_metrics(state: State<'_, AppState>) -> AppResult<Option<SystemMetrics>> {
    let metrics = state.monitor().current_metrics()?;
    match &metrics {
        Some(metrics) => tracing::debug!(
            cpu_percent = ?metrics.cpu.usage_percent,
            memory_percent = ?metrics.memory.used_percent,
            disks = metrics.disks.disks.len(),
            "served system metrics"
        ),
        None => tracing::debug!("served system metrics: first sample pending"),
    }
    Ok(metrics)
}

/// In-memory CPU and memory history (newest 120 one-second samples).
#[tauri::command(async)]
pub fn get_metrics_history(state: State<'_, AppState>) -> AppResult<MetricsHistory> {
    let history = state.monitor().history()?;
    tracing::debug!(
        cpu_samples = history.cpu_usage.len(),
        memory_samples = history.memory_used_percent.len(),
        "served metrics history"
    );
    Ok(history)
}

/// Process list refreshed at most once every 2 seconds.
#[tauri::command(async)]
pub fn get_processes(state: State<'_, AppState>) -> AppResult<ProcessesSnapshot> {
    let snapshot = state.monitor().processes()?;
    tracing::debug!(total = snapshot.total_count, "served process list");
    Ok(snapshot)
}

/// Forces a disk list / I/O refresh and returns the new snapshot.
#[tauri::command(async)]
pub fn refresh_disks(state: State<'_, AppState>) -> AppResult<DisksSnapshot> {
    let snapshot = state.monitor().refresh_disks()?;
    tracing::debug!(disks = snapshot.disks.len(), "refreshed disk snapshot");
    Ok(snapshot)
}

/// Discovers hardware sensors and temperatures.
#[tauri::command(async)]
pub async fn get_sensors() -> Vec<SensorInfo> {
    get_hw_sensors().await
}
