use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MetricHistoryPoint {
    pub timestamp_ms: u64,
    pub cpu_percent: f64,
    pub memory_percent: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlertInfo {
    pub id: i64,
    pub title: String,
    pub severity: String,
    pub message: String,
    pub timestamp_ms: u64,
    pub acknowledged: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub collection_interval_secs: u32,
    pub retention_days: u32,
    pub cpu_warning_percent: f64,
    pub cpu_critical_percent: f64,
    pub memory_warning_percent: f64,
    pub memory_critical_percent: f64,
    pub log_level: String,
}

impl AppSettings {
    pub fn is_valid(&self) -> bool {
        [1, 2, 5, 10].contains(&self.collection_interval_secs)
            && (1..=365).contains(&self.retention_days)
            && valid_thresholds(self.cpu_warning_percent, self.cpu_critical_percent)
            && valid_thresholds(self.memory_warning_percent, self.memory_critical_percent)
            && ["error", "warn", "info", "debug", "trace"].contains(&self.log_level.as_str())
    }

    /// Deserialize saved preferences only when every stored value is valid.
    pub fn try_from_saved_json(value: &str) -> Option<Self> {
        serde_json::from_str::<Self>(value)
            .ok()
            .filter(Self::is_valid)
    }

    /// Runtime cadence for the system metrics sampler.
    pub fn collection_interval(&self) -> std::time::Duration {
        std::time::Duration::from_secs(u64::from(self.collection_interval_secs))
    }
}

fn valid_thresholds(warning: f64, critical: f64) -> bool {
    warning.is_finite()
        && critical.is_finite()
        && (1.0..=99.0).contains(&warning)
        && (1.0..=100.0).contains(&critical)
        && warning < critical
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            collection_interval_secs: 1,
            retention_days: 7,
            cpu_warning_percent: 80.0,
            cpu_critical_percent: 95.0,
            memory_warning_percent: 85.0,
            memory_critical_percent: 95.0,
            log_level: "info".to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::AppSettings;

    #[test]
    fn settings_accept_only_supported_collection_intervals() {
        let mut settings = AppSettings::default();
        for (seconds, expected) in [(1, 1), (2, 2), (5, 5), (10, 10)] {
            settings.collection_interval_secs = seconds;
            assert!(settings.is_valid(), "{seconds}s is supported");
            assert_eq!(settings.collection_interval().as_secs(), expected);
        }

        for seconds in [0, 3, 4, 6, 9, 11] {
            settings.collection_interval_secs = seconds;
            assert!(!settings.is_valid(), "{seconds}s is unsupported");
        }
    }

    #[test]
    fn saved_settings_reject_malformed_or_invalid_values() {
        let saved = AppSettings {
            collection_interval_secs: 5,
            ..AppSettings::default()
        };
        let json = serde_json::to_string(&saved).expect("serializes settings");
        assert_eq!(
            AppSettings::try_from_saved_json(&json)
                .expect("valid settings load")
                .collection_interval_secs,
            5
        );

        let invalid = AppSettings {
            collection_interval_secs: 3,
            ..AppSettings::default()
        };
        let invalid_json = serde_json::to_string(&invalid).expect("serializes invalid settings");
        assert!(AppSettings::try_from_saved_json(&invalid_json).is_none());
        assert!(AppSettings::try_from_saved_json("not json").is_none());
    }

    #[test]
    fn settings_validation_rejects_out_of_range_or_inverted_thresholds() {
        let valid = AppSettings::default();
        assert!(valid.is_valid());

        let mut invalid = valid.clone();
        invalid.retention_days = 0;
        assert!(!invalid.is_valid());

        let mut invalid = valid.clone();
        invalid.cpu_warning_percent = 95.0;
        assert!(!invalid.is_valid());

        let mut invalid = valid.clone();
        invalid.collection_interval_secs = 3;
        assert!(!invalid.is_valid());

        let mut invalid = valid;
        invalid.log_level = "verbose".into();
        assert!(!invalid.is_valid());
    }
}
