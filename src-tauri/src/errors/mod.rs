use serde::{Serialize, Serializer};

/// Errors surfaced to the frontend through Tauri commands.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    /// A Linux system interface could not be read or parsed.
    #[error("failed to read system information: {0}")]
    SystemInfo(String),
    /// A monitoring collector or its shared state failed.
    #[error("system monitoring failed: {0}")]
    Monitoring(String),
    /// The network collector or its shared state failed.
    #[error("network monitoring failed: {0}")]
    Network(String),
    /// The RAM guardian, TTS or background-server control failed.
    #[error("RAM guardian failed: {0}")]
    Guardian(String),
}

impl AppError {
    /// Stable machine-readable code consumed by the frontend.
    pub fn code(&self) -> &'static str {
        match self {
            AppError::SystemInfo(_) => "system_info_error",
            AppError::Monitoring(_) => "monitoring_error",
            AppError::Network(_) => "network_error",
            AppError::Guardian(_) => "guardian_error",
        }
    }
}

/// Tauri requires command errors to be serialisable. The frontend receives
/// `{ "code": "...", "message": "..." }`.
impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        use serde::ser::SerializeStruct;

        let mut state = serializer.serialize_struct("AppError", 2)?;
        state.serialize_field("code", self.code())?;
        state.serialize_field("message", &self.to_string())?;
        state.end()
    }
}

pub type AppResult<T> = Result<T, AppError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_to_code_and_message() {
        let error = AppError::SystemInfo("cannot read /proc/uptime".into());
        let value = serde_json::to_value(&error).expect("serialises");

        assert_eq!(value["code"], "system_info_error");
        assert_eq!(
            value["message"],
            "failed to read system information: cannot read /proc/uptime"
        );
    }

    #[test]
    fn monitoring_errors_have_a_distinct_code() {
        let error = AppError::Monitoring("collector unavailable".into());
        let value = serde_json::to_value(&error).expect("serialises");

        assert_eq!(value["code"], "monitoring_error");
        assert_eq!(
            value["message"],
            "system monitoring failed: collector unavailable"
        );
    }

    #[test]
    fn guardian_errors_have_a_distinct_code() {
        let error = AppError::Guardian("no speech engine found".into());
        let value = serde_json::to_value(&error).expect("serialises");

        assert_eq!(value["code"], "guardian_error");
        assert_eq!(
            value["message"],
            "RAM guardian failed: no speech engine found"
        );
    }

    #[test]
    fn network_errors_have_a_distinct_code() {
        let error = AppError::Network("cannot read /proc/net/dev".into());
        let value = serde_json::to_value(&error).expect("serialises");

        assert_eq!(value["code"], "network_error");
        assert_eq!(
            value["message"],
            "network monitoring failed: cannot read /proc/net/dev"
        );
    }
}
