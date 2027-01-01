pub mod culprits;
pub mod tts;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};

use crate::models::{GuardianCulprit, GuardianSettings, GuardianStatus, MemorySnapshot};
use crate::monitoring::{current_time_ms, Monitor};
use crate::networking::get_listening_ports;
use crate::services::state::AppState;

/// Event emitted whenever the background guardian completes an evaluation.
pub const GUARDIAN_STATUS_EVENT: &str = "guardian-status";
/// Evaluation cadence for the background RAM guardian.
const GUARDIAN_TICK_INTERVAL: Duration = Duration::from_secs(2);
/// Process and listening-port discovery cadence (also forced after stop/save).
const GUARDIAN_CULPRIT_REFRESH_INTERVAL: Duration = Duration::from_secs(10);

/// Shared runtime state for the RAM guardian and its settings.
pub struct Guardian {
    settings: RwLock<GuardianSettings>,
    status: RwLock<GuardianStatus>,
    refresh_requested: AtomicBool,
}

impl Guardian {
    pub fn new() -> Self {
        let settings = GuardianSettings::default();
        let status = GuardianStatus::initial(&settings);
        Self {
            settings: RwLock::new(settings),
            status: RwLock::new(status),
            refresh_requested: AtomicBool::new(false),
        }
    }

    pub fn settings(&self) -> Result<GuardianSettings, String> {
        self.settings
            .read()
            .map(|settings| settings.clone())
            .map_err(|_| "guardian settings lock poisoned".to_string())
    }

    pub fn set_settings(&self, settings: GuardianSettings) -> Result<(), String> {
        {
            let mut current = self
                .settings
                .write()
                .map_err(|_| "guardian settings lock poisoned".to_string())?;
            *current = settings.clone();
        }
        if let Ok(mut status) = self.status.write() {
            status.enabled = settings.enabled;
            status.tts_enabled = settings.tts_enabled;
            status.warning_percent = settings.warning_percent;
            status.critical_percent = settings.critical_percent;
            status.cooldown_secs = settings.cooldown_secs;
            status.voice_command = settings.voice_command;
            if !settings.enabled {
                status.severity = "disabled".to_string();
            } else if status.severity == "disabled" {
                status.severity = "ok".to_string();
            }
        }
        self.request_refresh();
        Ok(())
    }

    pub fn status(&self) -> Result<GuardianStatus, String> {
        self.status
            .read()
            .map(|status| status.clone())
            .map_err(|_| "guardian status lock poisoned".to_string())
    }

    pub fn set_status(&self, status: GuardianStatus) -> Result<(), String> {
        let mut current = self
            .status
            .write()
            .map_err(|_| "guardian status lock poisoned".to_string())?;
        *current = status;
        Ok(())
    }

    pub fn request_refresh(&self) {
        self.refresh_requested.store(true, Ordering::Relaxed);
    }

    fn take_refresh_requested(&self) -> bool {
        self.refresh_requested.swap(false, Ordering::Relaxed)
    }
}

impl Default for Guardian {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Default)]
struct SpeechTracker {
    announced_severity: Option<String>,
    last_attempt: Option<Instant>,
    last_spoken_at_ms: Option<u64>,
    last_message: Option<String>,
    last_error: Option<String>,
}

impl SpeechTracker {
    fn reset_alert_state(&mut self) {
        self.announced_severity = None;
        self.last_attempt = None;
    }
}

/// Classifies memory usage against the configured warning/critical thresholds.
pub fn classify_memory_severity(
    used_percent: f32,
    warning_percent: f64,
    critical_percent: f64,
) -> &'static str {
    let used = f64::from(used_percent);
    if used >= critical_percent {
        "critical"
    } else if used >= warning_percent {
        "warning"
    } else {
        "ok"
    }
}

/// Builds a concise spoken warning that names the top background RAM culprit.
pub fn build_warning_message(
    severity: &str,
    memory: &MemorySnapshot,
    culprits: &[GuardianCulprit],
) -> String {
    let prefix = if severity == "critical" {
        "Critical memory warning"
    } else {
        "Memory warning"
    };
    let percent = memory.used_percent.round() as i32;
    let mut message = format!("{prefix}. Memory usage is {percent} percent.");

    if let Some(top) = culprits.first() {
        message.push_str(&format!(
            " Background server {} with process id {} is using {}",
            top.name,
            top.pid,
            format_bytes_for_speech(top.memory_bytes)
        ));
        if !top.ports.is_empty() {
            let ports = top
                .ports
                .iter()
                .map(u16::to_string)
                .collect::<Vec<_>>()
                .join(", ");
            message.push_str(&format!(" on port {ports}"));
        }
        message.push_str(". Consider stopping it to free memory.");
        if culprits.len() > 1 {
            let others = culprits
                .iter()
                .skip(1)
                .take(2)
                .map(|culprit| culprit.name.as_str())
                .collect::<Vec<_>>()
                .join(" and ");
            message.push_str(&format!(" Other background servers: {others}."));
        }
    } else {
        message.push_str(
            " No background servers were identified; close memory-heavy applications to free RAM.",
        );
    }

    message
}

fn format_bytes_for_speech(bytes: u64) -> String {
    const MIB: f64 = 1024.0 * 1024.0;
    const GIB: f64 = MIB * 1024.0;
    let bytes_f = bytes as f64;
    if bytes_f >= GIB {
        format!("{} gigabytes", trim_decimal(bytes_f / GIB))
    } else if bytes_f >= MIB {
        format!("{} megabytes", trim_decimal(bytes_f / MIB))
    } else {
        format!("{} kilobytes", bytes / 1024)
    }
}

fn trim_decimal(value: f64) -> String {
    let formatted = format!("{value:.1}");
    formatted
        .strip_suffix(".0")
        .map(str::to_string)
        .unwrap_or(formatted)
}

/// Spawns the background RAM guardian task for the lifetime of the app.
pub fn spawn_guardian(app: AppHandle, monitor: Arc<Monitor>) {
    tauri::async_runtime::spawn(async move {
        let mut ticks = tokio::time::interval(GUARDIAN_TICK_INTERVAL);
        ticks.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

        let mut last_culprit_refresh: Option<Instant> = None;
        let mut culprits: Vec<GuardianCulprit> = Vec::new();
        let mut tracker = SpeechTracker::default();
        let mut last_settings: Option<GuardianSettings> = None;

        loop {
            ticks.tick().await;

            let Some(guardian) = app.try_state::<AppState>().map(|state| state.guardian()) else {
                continue;
            };
            let settings = guardian.settings().unwrap_or_default();
            if last_settings.as_ref() != Some(&settings) {
                last_settings = Some(settings.clone());
                tracker.reset_alert_state();
                tracker.last_error = None;
            }
            let force_refresh = guardian.take_refresh_requested();
            let now = Instant::now();
            let should_refresh = force_refresh
                || last_culprit_refresh.is_none_or(|at| {
                    now.saturating_duration_since(at) >= GUARDIAN_CULPRIT_REFRESH_INTERVAL
                });

            if should_refresh {
                match monitor.processes() {
                    Ok(snapshot) => {
                        let ports = get_listening_ports().await;
                        culprits = culprits::detect_culprits(&snapshot.processes, &ports);
                        last_culprit_refresh = Some(Instant::now());
                    }
                    Err(error) => {
                        tracing::warn!(
                            error = ?error,
                            "RAM guardian could not refresh process metadata"
                        );
                    }
                }
            }

            let metrics = match monitor.current_metrics() {
                Ok(Some(metrics)) => metrics,
                Ok(None) => continue,
                Err(error) => {
                    tracing::warn!(
                        error = ?error,
                        "RAM guardian could not read current memory metrics"
                    );
                    continue;
                }
            };

            let engine = tts::resolve_speech_engine(&settings.voice_command);
            let severity = if settings.enabled {
                classify_memory_severity(
                    metrics.memory.used_percent,
                    settings.warning_percent,
                    settings.critical_percent,
                )
            } else {
                "disabled"
            };

            if !settings.enabled || severity == "ok" {
                tracker.reset_alert_state();
            } else if settings.tts_enabled {
                let due = tracker.announced_severity.as_deref() != Some(severity)
                    || tracker
                        .last_attempt
                        .is_none_or(|at| at.elapsed() >= settings.cooldown());
                if due {
                    let message = build_warning_message(severity, &metrics.memory, &culprits);
                    tracker.announced_severity = Some(severity.to_string());
                    tracker.last_attempt = Some(Instant::now());
                    match &engine {
                        Some(engine) => match tts::speak_with_engine(engine, &message).await {
                            Ok(_) => {
                                tracker.last_spoken_at_ms = Some(current_time_ms());
                                tracker.last_message = Some(message);
                                tracker.last_error = None;
                                tracing::info!(
                                    severity,
                                    engine = %engine.display_name(),
                                    "RAM guardian spoke a memory warning"
                                );
                            }
                            Err(error) => {
                                tracker.last_error = Some(error.clone());
                                tracing::warn!(
                                    error = %error,
                                    "RAM guardian speech warning failed"
                                );
                            }
                        },
                        None => {
                            let error = tts::missing_engine_message().to_string();
                            tracker.last_error = Some(error);
                            tracing::warn!("RAM guardian speech unavailable");
                        }
                    }
                }
            } else {
                // Do not mark the alert as announced while TTS is off so that
                // enabling voice warnings during a high-memory event speaks
                // immediately.
                tracker.reset_alert_state();
            }

            let status = GuardianStatus {
                enabled: settings.enabled,
                tts_enabled: settings.tts_enabled,
                tts_available: engine.is_some(),
                tts_engine: engine.as_ref().map(tts::SpeechEngine::display_name),
                voice_command: settings.voice_command.clone(),
                severity: severity.to_string(),
                memory_used_percent: metrics.memory.used_percent,
                memory_used_bytes: metrics.memory.used_bytes,
                memory_total_bytes: metrics.memory.total_bytes,
                warning_percent: settings.warning_percent,
                critical_percent: settings.critical_percent,
                cooldown_secs: settings.cooldown_secs,
                culprits: culprits.clone(),
                last_spoken_at_ms: tracker.last_spoken_at_ms,
                last_message: tracker.last_message.clone(),
                last_error: tracker.last_error.clone(),
                updated_at_ms: current_time_ms(),
            };

            if let Err(error) = guardian.set_status(status.clone()) {
                tracing::warn!(error = %error, "failed to store RAM guardian status");
            }
            if let Err(error) = app.emit(GUARDIAN_STATUS_EVENT, &status) {
                tracing::warn!(error = ?error, "failed to emit RAM guardian status");
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn memory(used_percent: f32) -> MemorySnapshot {
        MemorySnapshot {
            total_bytes: 16 * 1024 * 1024 * 1024,
            used_bytes: (16.0 * 1024.0 * 1024.0 * 1024.0 * f64::from(used_percent) / 100.0) as u64,
            available_bytes: 1024,
            free_bytes: 512,
            cached_bytes: Some(256),
            used_percent,
            swap_total_bytes: 0,
            swap_used_bytes: 0,
            swap_free_bytes: 0,
            swap_used_percent: 0.0,
            timestamp_ms: 1,
        }
    }

    fn culprit(pid: u32, name: &str, bytes: u64, ports: Vec<u16>) -> GuardianCulprit {
        GuardianCulprit {
            pid,
            name: name.into(),
            memory_bytes: bytes,
            memory_percent: 10.0,
            category: "dev-server".into(),
            ports,
            can_stop: true,
        }
    }

    #[test]
    fn severity_boundaries_match_warning_and_critical_thresholds() {
        assert_eq!(classify_memory_severity(84.9, 85.0, 95.0), "ok");
        assert_eq!(classify_memory_severity(85.0, 85.0, 95.0), "warning");
        assert_eq!(classify_memory_severity(94.9, 85.0, 95.0), "warning");
        assert_eq!(classify_memory_severity(95.0, 85.0, 95.0), "critical");
        assert_eq!(classify_memory_severity(100.0, 85.0, 95.0), "critical");
    }

    #[test]
    fn warning_message_names_the_top_culprit_and_ports() {
        let culprits = vec![
            culprit(4321, "node", 1_500_000_000, vec![3000, 3001]),
            culprit(5555, "postgres", 500_000_000, vec![5432]),
            culprit(7777, "redis-server", 100_000_000, vec![]),
        ];
        let message = build_warning_message("warning", &memory(87.0), &culprits);

        assert!(message.starts_with("Memory warning. Memory usage is 87 percent."));
        assert!(message.contains("node with process id 4321"));
        assert!(message.contains("1.4 gigabytes"));
        assert!(message.contains("port 3000, 3001"));
        assert!(message.contains("Consider stopping it"));
        assert!(message.contains("postgres and redis-server"));
    }

    #[test]
    fn critical_message_without_culprits_suggests_closing_apps() {
        let message = build_warning_message("critical", &memory(96.4), &[]);
        assert!(message.starts_with("Critical memory warning. Memory usage is 96 percent."));
        assert!(message.contains("No background servers were identified"));
    }

    #[test]
    fn speech_byte_formatting_is_pronounceable() {
        assert_eq!(
            format_bytes_for_speech(2 * 1024 * 1024 * 1024),
            "2 gigabytes"
        );
        assert_eq!(
            format_bytes_for_speech(1_500 * 1024 * 1024),
            "1.5 gigabytes"
        );
        assert_eq!(format_bytes_for_speech(512 * 1024 * 1024), "512 megabytes");
        assert_eq!(format_bytes_for_speech(512 * 1024), "512 kilobytes");
        assert_eq!(format_bytes_for_speech(0), "0 kilobytes");
    }

    #[test]
    fn guardian_settings_update_status_and_refresh_flag() {
        let guardian = Guardian::new();
        let status = guardian.status().expect("status");
        assert_eq!(status.severity, "ok");
        assert!(status.enabled);

        let updated = GuardianSettings {
            tts_enabled: true,
            warning_percent: 70.0,
            critical_percent: 90.0,
            cooldown_secs: 60,
            voice_command: "espeak-ng -s 160".into(),
            ..GuardianSettings::default()
        };
        guardian
            .set_settings(updated.clone())
            .expect("saves settings");
        let status = guardian.status().expect("status");
        assert!(status.tts_enabled);
        assert_eq!(status.warning_percent, 70.0);
        assert_eq!(status.cooldown_secs, 60);
        assert_eq!(status.voice_command, "espeak-ng -s 160");
        assert!(guardian.take_refresh_requested());
        assert_eq!(guardian.settings().expect("settings"), updated);

        let disabled = GuardianSettings {
            enabled: false,
            ..updated
        };
        guardian.set_settings(disabled).expect("disables guardian");
        let status = guardian.status().expect("status");
        assert_eq!(status.severity, "disabled");
        assert!(!status.enabled);
    }
}
