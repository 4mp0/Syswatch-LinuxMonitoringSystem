use serde::Serialize;

/// One-minute, five-minute and fifteen-minute load averages.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadAverage {
    pub one: f64,
    pub five: f64,
    pub fifteen: f64,
}

/// Point-in-time CPU reading, including per-core usage and static processor details.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuSnapshot {
    pub model: String,
    pub vendor: Option<String>,
    pub logical_cores: usize,
    pub physical_cores: Option<usize>,
    pub frequency_mhz: Option<u64>,
    pub usage_percent: f32,
    pub per_core_percent: Vec<f32>,
    pub load_average: LoadAverage,
    pub timestamp_ms: u64,
}

/// Point-in-time memory and swap reading. All sizes are bytes.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MemorySnapshot {
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub available_bytes: u64,
    pub free_bytes: u64,
    pub cached_bytes: Option<u64>,
    pub used_percent: f32,
    pub swap_total_bytes: u64,
    pub swap_used_bytes: u64,
    pub swap_free_bytes: u64,
    pub swap_used_percent: f32,
    pub timestamp_ms: u64,
}

/// One process row for the process inspector.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessInfo {
    pub pid: u32,
    pub name: String,
    /// Single-core CPU usage as reported by sysinfo; can exceed 100 for multi-threaded processes.
    pub cpu_usage_percent: f32,
    pub memory_bytes: u64,
    pub memory_percent: f32,
    pub virtual_memory_bytes: u64,
    pub status: String,
    pub parent_pid: Option<u32>,
    pub parent_name: Option<String>,
    pub run_time_seconds: u64,
}

/// Snapshot of all processes visible to the current user.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessesSnapshot {
    pub processes: Vec<ProcessInfo>,
    pub total_count: usize,
    pub timestamp_ms: u64,
}

/// One mounted disk or partition and its usage / I/O counters.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskInfo {
    pub name: String,
    pub mount_point: String,
    pub file_system: String,
    pub kind: String,
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub available_bytes: u64,
    pub usage_percent: f32,
    pub is_removable: bool,
    pub is_read_only: bool,
    pub read_bytes_per_second: u64,
    pub write_bytes_per_second: u64,
    pub total_read_bytes: u64,
    pub total_written_bytes: u64,
}

/// Snapshot of every disk/partition discovered by sysinfo.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisksSnapshot {
    pub disks: Vec<DiskInfo>,
    pub timestamp_ms: u64,
}

/// Combined live system metrics pushed to the frontend once per second.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemMetrics {
    pub cpu: CpuSnapshot,
    pub memory: MemorySnapshot,
    pub disks: DisksSnapshot,
}

/// One value in an in-memory history series.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryPoint {
    pub timestamp_ms: u64,
    pub value: f32,
}

/// In-memory history for the CPU and memory charts (oldest sample first).
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MetricsHistory {
    pub cpu_usage: Vec<HistoryPoint>,
    pub memory_used_percent: Vec<HistoryPoint>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn system_metrics_uses_camel_case_field_names() {
        let metrics = SystemMetrics {
            cpu: CpuSnapshot {
                model: "Test CPU".into(),
                vendor: Some("TestVendor".into()),
                logical_cores: 4,
                physical_cores: Some(2),
                frequency_mhz: Some(3_600),
                usage_percent: 12.5,
                per_core_percent: vec![10.0, 15.0, 10.0, 15.0],
                load_average: LoadAverage {
                    one: 0.5,
                    five: 0.4,
                    fifteen: 0.3,
                },
                timestamp_ms: 1_700_000_000_000,
            },
            memory: MemorySnapshot {
                total_bytes: 16_000,
                used_bytes: 8_000,
                available_bytes: 8_000,
                free_bytes: 4_000,
                cached_bytes: Some(2_000),
                used_percent: 50.0,
                swap_total_bytes: 1_000,
                swap_used_bytes: 250,
                swap_free_bytes: 750,
                swap_used_percent: 25.0,
                timestamp_ms: 1_700_000_000_000,
            },
            disks: DisksSnapshot {
                disks: vec![DiskInfo {
                    name: "/dev/nvme0n1p2".into(),
                    mount_point: "/".into(),
                    file_system: "ext4".into(),
                    kind: "SSD".into(),
                    total_bytes: 100_000,
                    used_bytes: 40_000,
                    available_bytes: 60_000,
                    usage_percent: 40.0,
                    is_removable: false,
                    is_read_only: false,
                    read_bytes_per_second: 1_024,
                    write_bytes_per_second: 2_048,
                    total_read_bytes: 10_000,
                    total_written_bytes: 20_000,
                }],
                timestamp_ms: 1_700_000_000_000,
            },
        };

        let value = serde_json::to_value(&metrics).expect("serialises");

        assert_eq!(value["cpu"]["usagePercent"], 12.5);
        assert_eq!(value["cpu"]["logicalCores"], 4);
        assert_eq!(value["cpu"]["frequencyMhz"], 3_600);
        assert_eq!(value["cpu"]["loadAverage"]["fifteen"], 0.3);
        assert_eq!(value["memory"]["availableBytes"], 8_000);
        assert_eq!(value["memory"]["cachedBytes"], 2_000);
        assert_eq!(value["disks"]["disks"][0]["mountPoint"], "/");
        assert_eq!(value["disks"]["disks"][0]["readBytesPerSecond"], 1_024);
    }

    #[test]
    fn processes_and_history_serialise_as_camel_case() {
        let snapshot = ProcessesSnapshot {
            processes: vec![ProcessInfo {
                pid: 42,
                name: "syswatch".into(),
                cpu_usage_percent: 1.5,
                memory_bytes: 4_096,
                memory_percent: 0.25,
                virtual_memory_bytes: 65_536,
                status: "Running".into(),
                parent_pid: Some(1),
                parent_name: Some("systemd".into()),
                run_time_seconds: 30,
            }],
            total_count: 1,
            timestamp_ms: 99,
        };
        let value = serde_json::to_value(&snapshot).expect("serialises");
        assert_eq!(value["processes"][0]["cpuUsagePercent"], 1.5);
        assert_eq!(value["processes"][0]["parentPid"], 1);
        assert_eq!(value["totalCount"], 1);

        let history = MetricsHistory {
            cpu_usage: vec![HistoryPoint {
                timestamp_ms: 1_000,
                value: 42.0,
            }],
            memory_used_percent: vec![],
        };
        let value = serde_json::to_value(&history).expect("serialises");
        assert_eq!(value["cpuUsage"][0]["timestampMs"], 1_000);
        assert!(value["memoryUsedPercent"].as_array().unwrap().is_empty());
    }
}
