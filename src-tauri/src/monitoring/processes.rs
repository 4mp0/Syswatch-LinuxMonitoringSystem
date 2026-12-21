use std::cmp::Ordering;

use sysinfo::{ProcessStatus, System};

use crate::models::{ProcessInfo, ProcessesSnapshot};
use crate::monitoring::current_time_ms;

/// Builds a process snapshot from an already-refreshed `System`.
///
/// Processes are sorted by descending CPU usage, then descending memory usage,
/// with PID as the deterministic tie-breaker.
pub fn collect(system: &System) -> ProcessesSnapshot {
    let total_memory = system.total_memory();

    let mut processes: Vec<ProcessInfo> = system
        .processes()
        .values()
        .map(|process| {
            let parent = process.parent();
            let memory_bytes = process.memory();

            ProcessInfo {
                pid: process.pid().as_u32(),
                name: process.name().to_string_lossy().into_owned(),
                cpu_usage_percent: finite_non_negative(process.cpu_usage()),
                memory_bytes,
                memory_percent: percentage(memory_bytes, total_memory),
                virtual_memory_bytes: process.virtual_memory(),
                status: status_label(process.status()),
                parent_pid: parent.map(|pid| pid.as_u32()),
                parent_name: parent
                    .and_then(|pid| system.process(pid))
                    .map(|parent_process| parent_process.name().to_string_lossy().into_owned()),
                run_time_seconds: process.run_time(),
            }
        })
        .collect();

    processes.sort_by(|a, b| {
        b.cpu_usage_percent
            .partial_cmp(&a.cpu_usage_percent)
            .unwrap_or(Ordering::Equal)
            .then_with(|| b.memory_bytes.cmp(&a.memory_bytes))
            .then_with(|| a.pid.cmp(&b.pid))
    });

    let total_count = processes.len();
    ProcessesSnapshot {
        processes,
        total_count,
        timestamp_ms: current_time_ms(),
    }
}

fn finite_non_negative(value: f32) -> f32 {
    if value.is_finite() && value > 0.0 {
        value
    } else {
        0.0
    }
}

fn percentage(part: u64, total: u64) -> f32 {
    if total == 0 {
        0.0
    } else {
        ((part as f64 / total as f64) * 100.0).clamp(0.0, 100.0) as f32
    }
}

fn status_label(status: ProcessStatus) -> String {
    match status {
        ProcessStatus::Idle => "Idle",
        ProcessStatus::Run => "Running",
        ProcessStatus::Sleep => "Sleeping",
        ProcessStatus::Stop => "Stopped",
        ProcessStatus::Zombie => "Zombie",
        ProcessStatus::Tracing => "Tracing",
        ProcessStatus::Dead => "Dead",
        ProcessStatus::Wakekill => "Wakekill",
        ProcessStatus::Waking => "Waking",
        ProcessStatus::Parked => "Parked",
        ProcessStatus::LockBlocked => "Lock Blocked",
        ProcessStatus::UninterruptibleDiskSleep => "Disk Sleep",
        _ => "Unknown",
    }
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate};

    #[test]
    fn collects_current_process_and_parent_metadata() {
        let mut system = System::new();
        let kind = ProcessRefreshKind::nothing()
            .with_cpu()
            .with_memory()
            .without_tasks();
        system.refresh_processes_specifics(ProcessesToUpdate::All, true, kind);
        std::thread::sleep(Duration::from_millis(300));
        system.refresh_processes_specifics(ProcessesToUpdate::All, true, kind);

        let snapshot = collect(&system);
        let own_pid = std::process::id();

        assert!(snapshot.total_count > 0);
        assert_eq!(snapshot.total_count, snapshot.processes.len());
        assert!(snapshot
            .processes
            .iter()
            .any(|process| process.pid == own_pid));

        let own = snapshot
            .processes
            .iter()
            .find(|process| process.pid == own_pid)
            .expect("current process is listed");
        assert!(!own.name.is_empty());
        assert!(!own.status.is_empty());
        assert!(own.cpu_usage_percent >= 0.0);
        assert!(own.memory_bytes > 0);
        assert!((0.0..=100.0).contains(&own.memory_percent));

        // Sorted by descending CPU usage.
        for pair in snapshot.processes.windows(2) {
            assert!(pair[0].cpu_usage_percent >= pair[1].cpu_usage_percent);
        }
    }

    #[test]
    fn maps_process_states_to_readable_labels() {
        assert_eq!(status_label(ProcessStatus::Run), "Running");
        assert_eq!(status_label(ProcessStatus::Sleep), "Sleeping");
        assert_eq!(status_label(ProcessStatus::Zombie), "Zombie");
    }
}
