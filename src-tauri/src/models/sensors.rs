use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SensorInfo {
    pub name: String,
    pub label: String,
    pub temperature_celsius: f64,
    pub high_threshold_celsius: Option<f64>,
    pub critical_threshold_celsius: Option<f64>,
}
