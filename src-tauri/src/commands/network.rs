use tauri::State;

use crate::errors::AppResult;
use crate::models::{NetworkHistory, NetworkSnapshot};
use crate::services::state::AppState;

/// Latest network interfaces, counters and throughput. Returns `None` until
/// the first background sample completes (normally within ~300 ms of startup).
#[tauri::command(async)]
pub fn get_network_metrics(state: State<'_, AppState>) -> AppResult<Option<NetworkSnapshot>> {
    let snapshot = state.network_monitor().current_snapshot()?;
    match &snapshot {
        Some(snapshot) => tracing::debug!(
            interfaces = snapshot.interfaces.len(),
            primary = ?snapshot.primary_interface,
            rx_bytes_per_second = snapshot.totals.rx_bytes_per_second,
            tx_bytes_per_second = snapshot.totals.tx_bytes_per_second,
            "served network metrics"
        ),
        None => tracing::debug!("served network metrics: first sample pending"),
    }
    Ok(snapshot)
}

/// In-memory aggregate download/upload history (newest 120 one-second samples).
#[tauri::command(async)]
pub fn get_network_history(state: State<'_, AppState>) -> AppResult<NetworkHistory> {
    let history = state.network_monitor().history()?;
    tracing::debug!(
        download_samples = history.download_bytes_per_second.len(),
        upload_samples = history.upload_bytes_per_second.len(),
        "served network history"
    );
    Ok(history)
}
