use sysinfo::System;

use crate::models::{CpuSnapshot, LoadAverage};

/// Builds a CPU snapshot from an already-refreshed `System`.
///
/// `System::refresh_cpu_usage()` must have been called at least twice with a
/// gap of at least `sysinfo::MINIMUM_CPU_UPDATE_INTERVAL` for meaningful usage.
pub fn collect(system: &System, timestamp_ms: u64) -> CpuSnapshot {
    let cpus = system.cpus();
    let logical_cores = cpus.len();

    let per_core_percent: Vec<f32> = cpus
        .iter()
        .map(|cpu| sanitize_percent(cpu.cpu_usage()))
        .collect();

    let usage_percent = if logical_cores == 0 {
        0.0
    } else {
        sanitize_percent(system.global_cpu_usage())
    };

    let model = cpus
        .first()
        .map(|cpu| cpu.brand().trim())
        .filter(|brand| !brand.is_empty())
        .unwrap_or("Unknown CPU")
        .to_string();

    let vendor = cpus
        .first()
        .map(|cpu| cpu.vendor_id().trim())
        .filter(|vendor| !vendor.is_empty())
        .map(str::to_string);

    let frequencies: Vec<u64> = cpus
        .iter()
        .map(|cpu| cpu.frequency())
        .filter(|mhz| *mhz > 0)
        .collect();
    let frequency_mhz = if frequencies.is_empty() {
        None
    } else {
        Some(frequencies.iter().sum::<u64>() / frequencies.len() as u64)
    };

    let load = System::load_average();
    let load_average = LoadAverage {
        one: finite_or_zero(load.one),
        five: finite_or_zero(load.five),
        fifteen: finite_or_zero(load.fifteen),
    };

    CpuSnapshot {
        model,
        vendor,
        logical_cores,
        physical_cores: System::physical_core_count(),
        frequency_mhz,
        usage_percent,
        per_core_percent,
        load_average,
        timestamp_ms,
    }
}

fn sanitize_percent(value: f32) -> f32 {
    if value.is_finite() {
        value.clamp(0.0, 100.0)
    } else {
        0.0
    }
}

fn finite_or_zero(value: f64) -> f64 {
    if value.is_finite() && value >= 0.0 {
        value
    } else {
        0.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn collects_sane_cpu_snapshot() {
        let mut system = System::new();
        system.refresh_cpu_all();
        system.refresh_memory();
        std::thread::sleep(Duration::from_millis(300));
        system.refresh_cpu_usage();

        let snapshot = collect(&system, 1_234);

        assert_eq!(snapshot.timestamp_ms, 1_234);
        assert!(snapshot.logical_cores > 0);
        assert_eq!(snapshot.per_core_percent.len(), snapshot.logical_cores);
        assert!((0.0..=100.0).contains(&snapshot.usage_percent));
        assert!(snapshot
            .per_core_percent
            .iter()
            .all(|value| value.is_finite() && (0.0..=100.0).contains(value)));
        assert!(!snapshot.model.is_empty());
        if let Some(frequency) = snapshot.frequency_mhz {
            assert!(frequency > 0);
        }
        assert!(snapshot.load_average.one >= 0.0);
        assert!(snapshot.load_average.five >= 0.0);
        assert!(snapshot.load_average.fifteen >= 0.0);
    }
}
