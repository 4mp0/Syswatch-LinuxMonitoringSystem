use sysinfo::System;

use crate::models::MemorySnapshot;

/// Builds a memory snapshot from an already-refreshed `System`.
pub fn collect(system: &System, cached_bytes: Option<u64>, timestamp_ms: u64) -> MemorySnapshot {
    let total = system.total_memory();
    let used = system.used_memory();
    let available = system.available_memory();
    let free = system.free_memory();
    let swap_total = system.total_swap();
    let swap_used = system.used_swap();
    let swap_free = system.free_swap();

    MemorySnapshot {
        total_bytes: total,
        used_bytes: used,
        available_bytes: available,
        free_bytes: free,
        cached_bytes,
        used_percent: percentage(used, total),
        swap_total_bytes: swap_total,
        swap_used_bytes: swap_used,
        swap_free_bytes: swap_free,
        swap_used_percent: percentage(swap_used, swap_total),
        timestamp_ms,
    }
}

/// Reads `Cached:` from `/proc/meminfo` (in kB) and converts it to bytes.
///
/// sysinfo does not expose cached memory, so this is read directly. Returns
/// `None` when the file or field is unavailable.
pub fn cached_memory_bytes() -> Option<u64> {
    let contents = std::fs::read_to_string("/proc/meminfo").ok()?;
    parse_cached_memory_kib(&contents).map(|kib| kib.saturating_mul(1024))
}

fn parse_cached_memory_kib(meminfo: &str) -> Option<u64> {
    meminfo.lines().find_map(|line| {
        let value = line.trim().strip_prefix("Cached:")?;
        value.split_whitespace().next()?.parse::<u64>().ok()
    })
}

fn percentage(part: u64, total: u64) -> f32 {
    if total == 0 {
        0.0
    } else {
        ((part as f64 / total as f64) * 100.0).clamp(0.0, 100.0) as f32
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE_MEMINFO: &str = "\
MemTotal:        6959256 kB
MemFree:          276492 kB
MemAvailable:    4609124 kB
Buffers:           75484 kB
Cached:          4324288 kB
SwapCached:          668 kB
SwapTotal:       3479548 kB
SwapFree:        2483880 kB
";

    #[test]
    fn parses_cached_memory_from_meminfo() {
        assert_eq!(parse_cached_memory_kib(SAMPLE_MEMINFO), Some(4_324_288));
        assert_eq!(parse_cached_memory_kib("MemTotal: 100 kB\n"), None);
        assert_eq!(parse_cached_memory_kib("Cached:\n"), None);
    }

    #[test]
    fn collects_sane_memory_snapshot() {
        let mut system = System::new();
        system.refresh_memory();

        let snapshot = collect(&system, Some(1_024), 55);

        assert_eq!(snapshot.timestamp_ms, 55);
        assert!(snapshot.total_bytes > 0);
        assert!(snapshot.available_bytes <= snapshot.total_bytes);
        assert!(snapshot.free_bytes <= snapshot.total_bytes);
        assert!((0.0..=100.0).contains(&snapshot.used_percent));
        assert!((0.0..=100.0).contains(&snapshot.swap_used_percent));
        assert_eq!(snapshot.cached_bytes, Some(1_024));
        assert!(snapshot.swap_used_bytes <= snapshot.swap_total_bytes);
    }

    #[test]
    fn percentage_handles_zero_total() {
        assert_eq!(percentage(0, 0), 0.0);
        assert_eq!(percentage(50, 100), 50.0);
    }
}
