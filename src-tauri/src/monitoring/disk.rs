use std::time::Duration;

use sysinfo::Disks;

use crate::models::{DiskInfo, DisksSnapshot};

/// Builds a disk snapshot from an already-refreshed `Disks`.
///
/// I/O rates are derived from the bytes transferred since the previous
/// refresh divided by `elapsed`. When no reliable elapsed interval is known
/// (first sample or very fast refreshes) the rates are reported as zero while
/// the cumulative counters remain available.
pub fn collect(disks: &Disks, elapsed: Option<Duration>, timestamp_ms: u64) -> DisksSnapshot {
    let elapsed_seconds = elapsed
        .map(|duration| duration.as_secs_f64())
        .filter(|seconds| *seconds >= 0.05);

    let mut items: Vec<DiskInfo> = disks
        .list()
        .iter()
        .map(|disk| {
            let total = disk.total_space();
            let available = disk.available_space();
            let used = total.saturating_sub(available);
            let usage = disk.usage();

            DiskInfo {
                name: disk.name().to_string_lossy().into_owned(),
                mount_point: disk.mount_point().display().to_string(),
                file_system: disk.file_system().to_string_lossy().into_owned(),
                kind: disk_kind_label(&disk.kind()),
                total_bytes: total,
                used_bytes: used,
                available_bytes: available,
                usage_percent: percentage(used, total),
                is_removable: disk.is_removable(),
                is_read_only: disk.is_read_only(),
                read_bytes_per_second: rate(usage.read_bytes, elapsed_seconds),
                write_bytes_per_second: rate(usage.written_bytes, elapsed_seconds),
                total_read_bytes: usage.total_read_bytes,
                total_written_bytes: usage.total_written_bytes,
            }
        })
        .collect();

    items.sort_by(|a, b| {
        a.mount_point
            .cmp(&b.mount_point)
            .then_with(|| a.name.cmp(&b.name))
    });

    DisksSnapshot {
        disks: items,
        timestamp_ms,
    }
}

fn percentage(part: u64, total: u64) -> f32 {
    if total == 0 {
        0.0
    } else {
        ((part as f64 / total as f64) * 100.0).clamp(0.0, 100.0) as f32
    }
}

fn rate(bytes: u64, elapsed_seconds: Option<f64>) -> u64 {
    match elapsed_seconds {
        Some(seconds) if seconds > 0.0 => (bytes as f64 / seconds).round() as u64,
        _ => 0,
    }
}

fn disk_kind_label(kind: &sysinfo::DiskKind) -> String {
    format!("{kind:?}")
}

#[cfg(test)]
mod tests {
    use super::*;
    use sysinfo::{DiskRefreshKind, Disks};

    #[test]
    fn collects_disks_with_sane_usage_values() {
        let disks = Disks::new_with_refreshed_list_specifics(DiskRefreshKind::everything());
        let snapshot = collect(&disks, Some(Duration::from_secs(2)), 999);

        assert_eq!(snapshot.timestamp_ms, 999);
        assert_eq!(snapshot.disks.len(), disks.list().len());

        for disk in &snapshot.disks {
            assert_eq!(disk.used_bytes + disk.available_bytes, disk.total_bytes);
            assert!((0.0..=100.0).contains(&disk.usage_percent));
            assert!(disk.available_bytes <= disk.total_bytes);
            assert!(!disk.mount_point.is_empty());
        }
    }

    #[test]
    fn rate_conversion_handles_missing_interval() {
        assert_eq!(rate(1_000, None), 0);
        assert_eq!(rate(1_000, Some(0.0)), 0);
        assert_eq!(rate(2_000, Some(2.0)), 1_000);
    }

    #[test]
    fn percentage_handles_zero_total() {
        assert_eq!(percentage(10, 0), 0.0);
        assert_eq!(percentage(1, 4), 25.0);
    }
}
