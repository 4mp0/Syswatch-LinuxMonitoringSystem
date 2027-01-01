use serde::{Deserialize, Serialize};
use std::time::Duration;

/// Minimum accepted cooldown between repeated spoken warnings.
pub const MIN_GUARDIAN_COOLDOWN_SECS: u64 = 10;
/// Maximum accepted cooldown between repeated spoken warnings (24 hours).
pub const MAX_GUARDIAN_COOLDOWN_SECS: u64 = 86_400;
/// Maximum accepted length for a custom voice command string.
pub const MAX_GUARDIAN_VOICE_COMMAND_LEN: usize = 200;

/// Persisted preferences for the background RAM guardian and its TTS warnings.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GuardianSettings {
    /// Whether the background guardian evaluates memory and reports culprits.
    pub enabled: bool,
    /// Whether threshold warnings are spoken through the configured TTS engine.
    pub tts_enabled: bool,
    pub warning_percent: f64,
    pub critical_percent: f64,
    pub cooldown_secs: u64,
    /// Optional user override for the speech command; empty means auto-detect.
    pub voice_command: String,
}

impl Default for GuardianSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            tts_enabled: false,
            warning_percent: 85.0,
            critical_percent: 95.0,
            cooldown_secs: 300,
            voice_command: String::new(),
        }
    }
}

impl GuardianSettings {
    pub fn is_valid(&self) -> bool {
        self.warning_percent.is_finite()
            && self.critical_percent.is_finite()
            && (1.0..=99.0).contains(&self.warning_percent)
            && (1.0..=100.0).contains(&self.critical_percent)
            && self.warning_percent < self.critical_percent
            && (MIN_GUARDIAN_COOLDOWN_SECS..=MAX_GUARDIAN_COOLDOWN_SECS)
                .contains(&self.cooldown_secs)
            && self.voice_command.len() <= MAX_GUARDIAN_VOICE_COMMAND_LEN
            && !self
                .voice_command
                .chars()
                .any(|character| character == '\0' || character == '\n' || character == '\r')
    }

    /// Deserialize saved preferences only when every stored value is valid.
    pub fn try_from_saved_json(value: &str) -> Option<Self> {
        serde_json::from_str::<Self>(value)
            .ok()
            .filter(Self::is_valid)
    }

    pub fn cooldown(&self) -> Duration {
        Duration::from_secs(self.cooldown_secs)
    }
}

/// A background server or database process that is contributing to RAM usage.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GuardianCulprit {
    pub pid: u32,
    pub name: String,
    pub memory_bytes: u64,
    pub memory_percent: f32,
    pub category: String,
    pub ports: Vec<u16>,
    /// True only when the process is owned by the current user and safe to signal.
    pub can_stop: bool,
}

/// Latest guardian evaluation emitted through the `guardian-status` event.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GuardianStatus {
    pub enabled: bool,
    pub tts_enabled: bool,
    pub tts_available: bool,
    pub tts_engine: Option<String>,
    pub voice_command: String,
    /// One of `ok`, `warning`, `critical` or `disabled`.
    pub severity: String,
    pub memory_used_percent: f32,
    pub memory_used_bytes: u64,
    pub memory_total_bytes: u64,
    pub warning_percent: f64,
    pub critical_percent: f64,
    pub cooldown_secs: u64,
    pub culprits: Vec<GuardianCulprit>,
    pub last_spoken_at_ms: Option<u64>,
    pub last_message: Option<String>,
    pub last_error: Option<String>,
    pub updated_at_ms: u64,
}

impl GuardianStatus {
    pub fn initial(settings: &GuardianSettings) -> Self {
        Self {
            enabled: settings.enabled,
            tts_enabled: settings.tts_enabled,
            tts_available: false,
            tts_engine: None,
            voice_command: settings.voice_command.clone(),
            severity: if settings.enabled { "ok" } else { "disabled" }.to_string(),
            memory_used_percent: 0.0,
            memory_used_bytes: 0,
            memory_total_bytes: 0,
            warning_percent: settings.warning_percent,
            critical_percent: settings.critical_percent,
            cooldown_secs: settings.cooldown_secs,
            culprits: Vec::new(),
            last_spoken_at_ms: None,
            last_message: None,
            last_error: None,
            updated_at_ms: 0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_are_valid_and_voice_is_opt_in() {
        let settings = GuardianSettings::default();
        assert!(settings.is_valid());
        assert!(settings.enabled);
        assert!(!settings.tts_enabled);
        assert_eq!(settings.warning_percent, 85.0);
        assert_eq!(settings.critical_percent, 95.0);
        assert_eq!(settings.cooldown_secs, 300);
        assert!(settings.voice_command.is_empty());
    }

    #[test]
    fn rejects_invalid_guardian_values() {
        let valid = GuardianSettings::default();

        let mut invalid = valid.clone();
        invalid.warning_percent = 95.0;
        assert!(!invalid.is_valid());

        let mut invalid = valid.clone();
        invalid.critical_percent = 101.0;
        assert!(!invalid.is_valid());

        let mut invalid = valid.clone();
        invalid.warning_percent = f64::NAN;
        assert!(!invalid.is_valid());

        let mut invalid = valid.clone();
        invalid.cooldown_secs = 9;
        assert!(!invalid.is_valid());

        let mut invalid = valid.clone();
        invalid.cooldown_secs = 86_401;
        assert!(!invalid.is_valid());

        let mut invalid = valid.clone();
        invalid.voice_command = "x".repeat(MAX_GUARDIAN_VOICE_COMMAND_LEN + 1);
        assert!(!invalid.is_valid());

        let mut invalid = valid;
        invalid.voice_command = "espeak-ng\nrm -rf".into();
        assert!(!invalid.is_valid());
    }

    #[test]
    fn saved_settings_reject_malformed_or_invalid_json() {
        let settings = GuardianSettings {
            tts_enabled: true,
            cooldown_secs: 60,
            voice_command: "espeak-ng -s 160".into(),
            ..GuardianSettings::default()
        };
        let json = serde_json::to_string(&settings).expect("serializes settings");
        assert_eq!(GuardianSettings::try_from_saved_json(&json), Some(settings));

        let invalid = GuardianSettings {
            warning_percent: 99.0,
            critical_percent: 50.0,
            ..GuardianSettings::default()
        };
        let invalid_json = serde_json::to_string(&invalid).expect("serializes invalid settings");
        assert!(GuardianSettings::try_from_saved_json(&invalid_json).is_none());
        assert!(GuardianSettings::try_from_saved_json("not json").is_none());
    }

    #[test]
    fn status_serializes_with_camel_case_fields() {
        let status = GuardianStatus {
            enabled: true,
            tts_enabled: true,
            tts_available: true,
            tts_engine: Some("espeak-ng".into()),
            voice_command: String::new(),
            severity: "warning".into(),
            memory_used_percent: 88.5,
            memory_used_bytes: 1_000,
            memory_total_bytes: 2_000,
            warning_percent: 85.0,
            critical_percent: 95.0,
            cooldown_secs: 300,
            culprits: vec![GuardianCulprit {
                pid: 42,
                name: "node".into(),
                memory_bytes: 500,
                memory_percent: 25.0,
                category: "dev-server".into(),
                ports: vec![3000],
                can_stop: true,
            }],
            last_spoken_at_ms: Some(1_700_000_000_000),
            last_message: Some("Memory warning".into()),
            last_error: None,
            updated_at_ms: 1_700_000_000_000,
        };

        let value = serde_json::to_value(&status).expect("serialises");
        assert_eq!(value["ttsEnabled"], true);
        assert_eq!(value["ttsEngine"], "espeak-ng");
        assert_eq!(value["memoryUsedPercent"], 88.5);
        assert_eq!(value["culprits"][0]["canStop"], true);
        assert_eq!(value["culprits"][0]["ports"][0], 3000);
        assert_eq!(value["lastSpokenAtMs"], 1_700_000_000_000u64);
    }
}
