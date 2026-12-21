use std::collections::HashMap;
use std::fs;
use std::path::Path;

use crate::errors::{AppError, AppResult};

/// Kernel file with per-interface byte/packet/error/drop counters.
pub const PROC_NET_DEV_PATH: &str = "/proc/net/dev";

/// Intervals shorter than this are treated as invalid to avoid inflating rates
/// when two samples are taken almost back-to-back.
pub const MIN_SAMPLE_INTERVAL_SECONDS: f64 = 0.05;

/// Cumulative counters for one interface as reported by `/proc/net/dev`.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct NetCounters {
    pub rx_bytes: u64,
    pub tx_bytes: u64,
    pub rx_packets: u64,
    pub tx_packets: u64,
    pub rx_errors: u64,
    pub tx_errors: u64,
    pub rx_dropped: u64,
    pub tx_dropped: u64,
}

/// Throughput derived from two counter samples.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct ByteRates {
    pub rx_bytes_per_second: u64,
    pub tx_bytes_per_second: u64,
}

/// Parses the table exposed by `/proc/net/dev`.
///
/// Header lines, blank lines and malformed rows are skipped so a single odd
/// interface cannot prevent the rest from being reported.
pub fn parse_proc_net_dev(contents: &str) -> HashMap<String, NetCounters> {
    let mut counters = HashMap::new();

    for line in contents.lines() {
        let Some((name, rest)) = line.split_once(':') else {
            continue;
        };
        let name = name.trim();
        if name.is_empty() || name.contains('|') {
            continue;
        }

        let fields: Vec<&str> = rest.split_whitespace().collect();
        if fields.len() < 12 {
            continue;
        }
        let value = |index: usize| fields[index].parse::<u64>().ok();
        let (
            Some(rx_bytes),
            Some(rx_packets),
            Some(rx_errors),
            Some(rx_dropped),
            Some(tx_bytes),
            Some(tx_packets),
            Some(tx_errors),
            Some(tx_dropped),
        ) = (
            value(0),
            value(1),
            value(2),
            value(3),
            value(8),
            value(9),
            value(10),
            value(11),
        )
        else {
            continue;
        };

        counters.insert(
            name.to_string(),
            NetCounters {
                rx_bytes,
                tx_bytes,
                rx_packets,
                tx_packets,
                rx_errors,
                tx_errors,
                rx_dropped,
                tx_dropped,
            },
        );
    }

    counters
}

/// Reads and parses `/proc/net/dev`.
pub fn read_proc_net_dev() -> AppResult<HashMap<String, NetCounters>> {
    read_proc_net_dev_from(Path::new(PROC_NET_DEV_PATH))
}

fn read_proc_net_dev_from(path: &Path) -> AppResult<HashMap<String, NetCounters>> {
    let contents = fs::read_to_string(path).map_err(|error| {
        AppError::Network(format!(
            "failed to read network counters from {}: {error}",
            path.display()
        ))
    })?;
    Ok(parse_proc_net_dev(&contents))
}

/// Computes byte-per-second rates from cumulative counters.
///
/// Counter resets (current < previous) and non-finite / too-short sampling
/// intervals yield zero instead of wrapping or dividing by zero.
pub fn compute_rates(
    current: &NetCounters,
    previous: &NetCounters,
    elapsed_seconds: f64,
) -> ByteRates {
    if !elapsed_seconds.is_finite() || elapsed_seconds < MIN_SAMPLE_INTERVAL_SECONDS {
        return ByteRates::default();
    }

    let rx_delta = current.rx_bytes.saturating_sub(previous.rx_bytes);
    let tx_delta = current.tx_bytes.saturating_sub(previous.tx_bytes);

    ByteRates {
        rx_bytes_per_second: (rx_delta as f64 / elapsed_seconds).round() as u64,
        tx_bytes_per_second: (tx_delta as f64 / elapsed_seconds).round() as u64,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    const SAMPLE: &str = "\
Inter-|   Receive                                                |  Transmit
 face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed
    lo: 1000 10 0 0 0 0 0 0 2000 20 0 0 0 0 0 0
 wlan0: 5000000 4000 2 3 0 0 0 12 9000000 7000 4 5 0 0 0 0
";

    fn counters(rx_bytes: u64, tx_bytes: u64) -> NetCounters {
        NetCounters {
            rx_bytes,
            tx_bytes,
            ..NetCounters::default()
        }
    }

    #[test]
    fn parses_proc_net_dev_rows_and_skips_headers() {
        let parsed = parse_proc_net_dev(SAMPLE);
        assert_eq!(parsed.len(), 2);

        let wlan0 = parsed.get("wlan0").expect("wlan0 row");
        assert_eq!(
            *wlan0,
            NetCounters {
                rx_bytes: 5_000_000,
                rx_packets: 4000,
                rx_errors: 2,
                rx_dropped: 3,
                tx_bytes: 9_000_000,
                tx_packets: 7000,
                tx_errors: 4,
                tx_dropped: 5,
            }
        );

        let lo = parsed.get("lo").expect("lo row");
        assert_eq!(lo.rx_bytes, 1000);
        assert_eq!(lo.tx_packets, 20);
    }

    #[test]
    fn ignores_malformed_rows_without_dropping_valid_ones() {
        let input = "\
bad line without colon
 truncated: 1 2 3
 nonnumeric: a b c d e f g h i j k l
 valid: 1 2 3 4 5 6 7 8 9 10 11 12
";
        let parsed = parse_proc_net_dev(input);
        assert_eq!(parsed.len(), 1);
        assert_eq!(parsed.get("valid").expect("valid row").rx_errors, 3);
    }

    #[test]
    fn computes_rates_from_counter_differences() {
        let previous = counters(1_000, 2_000);
        let current = counters(3_000, 6_000);
        let rates = compute_rates(&current, &previous, 2.0);
        assert_eq!(
            rates,
            ByteRates {
                rx_bytes_per_second: 1_000,
                tx_bytes_per_second: 2_000,
            }
        );
    }

    #[test]
    fn treats_counter_resets_as_zero_instead_of_underflowing() {
        let previous = counters(10_000, 20_000);
        let current = counters(500, 800);
        let rates = compute_rates(&current, &previous, 1.0);
        assert_eq!(rates, ByteRates::default());
    }

    #[test]
    fn rejects_invalid_sampling_intervals() {
        let previous = counters(0, 0);
        let current = counters(10_000, 20_000);

        for elapsed in [0.0, -1.0, 0.01, f64::NAN, f64::INFINITY] {
            assert_eq!(
                compute_rates(&current, &previous, elapsed),
                ByteRates::default(),
                "elapsed {elapsed:?} must be rejected"
            );
        }

        // Exactly the minimum interval is valid.
        let rates = compute_rates(&current, &previous, MIN_SAMPLE_INTERVAL_SECONDS);
        assert_eq!(rates.rx_bytes_per_second, 200_000);
        assert_eq!(rates.tx_bytes_per_second, 400_000);
    }

    #[test]
    fn reads_counters_from_a_file_and_reports_errors() {
        let path = std::env::temp_dir().join(format!(
            "syswatch-net-dev-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|duration| duration.as_nanos())
                .unwrap_or(0)
        ));
        fs::write(&path, SAMPLE).expect("write fixture");
        let parsed = read_proc_net_dev_from(&path).expect("reads fixture");
        assert_eq!(parsed.len(), 2);
        let _ = fs::remove_file(&path);

        let missing = path.with_extension("missing");
        let error = read_proc_net_dev_from(&missing).expect_err("must fail");
        assert!(matches!(error, AppError::Network(_)));
    }
}
