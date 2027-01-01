use tauri::State;

use crate::database::{get_setting, set_setting};
use crate::errors::{AppError, AppResult};
use crate::guardian::{culprits::terminate_culprit, tts};
use crate::models::{GuardianSettings, GuardianStatus};
use crate::services::state::AppState;

const GUARDIAN_SETTINGS_KEY: &str = "guardian.settings";

fn guardian_error(message: impl Into<String>) -> AppError {
    AppError::Guardian(message.into())
}

#[tauri::command(async)]
pub async fn get_guardian_status(state: State<'_, AppState>) -> AppResult<GuardianStatus> {
    state.guardian().status().map_err(guardian_error)
}

#[tauri::command(async)]
pub async fn get_guardian_settings(state: State<'_, AppState>) -> AppResult<GuardianSettings> {
    let pool = state
        .database()
        .map_err(|error| guardian_error(error.to_string()))?;
    let value = get_setting(&pool, GUARDIAN_SETTINGS_KEY)
        .await
        .map_err(|error| guardian_error(error.to_string()))?;
    let Some(value) = value else {
        return Ok(GuardianSettings::default());
    };
    match GuardianSettings::try_from_saved_json(&value) {
        Some(settings) => Ok(settings),
        None => {
            tracing::warn!("saved guardian settings are invalid; using defaults");
            Ok(GuardianSettings::default())
        }
    }
}

#[tauri::command(async)]
pub async fn save_guardian_settings(
    settings: GuardianSettings,
    state: State<'_, AppState>,
) -> AppResult<GuardianSettings> {
    if !settings.is_valid() {
        return Err(guardian_error(
            "guardian settings values are outside supported ranges",
        ));
    }

    let pool = state
        .database()
        .map_err(|error| guardian_error(error.to_string()))?;
    let guardian = state.guardian();
    let previous = guardian.settings().map_err(guardian_error)?;
    guardian
        .set_settings(settings.clone())
        .map_err(guardian_error)?;

    let value =
        serde_json::to_string(&settings).map_err(|error| guardian_error(error.to_string()))?;
    if let Err(error) = set_setting(&pool, GUARDIAN_SETTINGS_KEY, &value).await {
        if let Err(rollback_error) = guardian.set_settings(previous) {
            tracing::error!(
                error = %rollback_error,
                "failed to rollback RAM guardian settings after database save failure"
            );
        }
        return Err(guardian_error(error.to_string()));
    }
    Ok(settings)
}

#[tauri::command(async)]
pub async fn preview_guardian_voice(settings: GuardianSettings) -> AppResult<String> {
    if !settings.is_valid() {
        return Err(guardian_error(
            "guardian settings values are outside supported ranges",
        ));
    }
    tts::speak(
        "SysWatch voice check. RAM guardian warnings are ready.",
        &settings.voice_command,
    )
    .await
    .map_err(guardian_error)
}

#[tauri::command(async)]
pub async fn stop_guardian_culprit(
    pid: u32,
    expected_name: String,
    state: State<'_, AppState>,
) -> AppResult<bool> {
    terminate_culprit(pid, &expected_name)
        .await
        .map_err(guardian_error)?;
    state.guardian().request_refresh();
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guardian_settings_round_trip_validation() {
        let settings = GuardianSettings {
            tts_enabled: true,
            warning_percent: 80.0,
            critical_percent: 95.0,
            cooldown_secs: 120,
            voice_command: "espeak-ng -s 150".into(),
            ..GuardianSettings::default()
        };
        let json = serde_json::to_string(&settings).expect("serialises");
        assert_eq!(GuardianSettings::try_from_saved_json(&json), Some(settings));
    }
}
