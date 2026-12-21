pub mod connections;
pub mod interfaces;
pub mod routing;
pub mod traffic;

pub use connections::{get_connections, get_listening_ports};
pub use routing::get_routing_table;

use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter};

use crate::errors::{AppError, AppResult};
use crate::models::{
    HistoryPoint, NetworkHistory, NetworkInterface, NetworkSnapshot, NetworkTotals,
};
use crate::monitoring::current_time_ms;
use interfaces::{discover_metadata, select_primary_interface, InterfaceMetadata};
use traffic::{compute_rates, read_proc_net_dev, ByteRates, NetCounters};

/// Event emitted on every one-second sample with the network snapshot.
pub const NETWORK_METRICS_EVENT: &str = "network-metrics";
/// Sampling cadence for interface counters and throughput.
pub const NETWORK_SAMPLE_INTERVAL: Duration = Duration::from_secs(1);
/// Baseline time before the first throughput sample.
const NETWORK_WARMUP: Duration = Duration::from_millis(300);
/// Number of history points kept in memory per traffic series (2 minutes at 1 Hz).
pub const NETWORK_HISTORY_CAPACITY: usize = 120;

#[derive(Default)]
struct NetworkHistoryBuffer {
    download_bytes_per_second: VecDeque<HistoryPoint>,
    upload_bytes_per_second: VecDeque<HistoryPoint>,
}

impl NetworkHistoryBuffer {
    fn push(&mut self, timestamp_ms: u64, rates: ByteRates) {
        push_point(
            &mut self.download_bytes_per_second,
            HistoryPoint {
                timestamp_ms,
                value: rates.rx_bytes_per_second as f32,
            },
        );
        push_point(
            &mut self.upload_bytes_per_second,
            HistoryPoint {
                timestamp_ms,
                value: rates.tx_bytes_per_second as f32,
            },
        );
    }

    fn snapshot(&self) -> NetworkHistory {
        NetworkHistory {
            download_bytes_per_second: self.download_bytes_per_second.iter().cloned().collect(),
            upload_bytes_per_second: self.upload_bytes_per_second.iter().cloned().collect(),
        }
    }
}

fn push_point(buffer: &mut VecDeque<HistoryPoint>, point: HistoryPoint) {
    if let Some(last) = buffer.back_mut() {
        if last.timestamp_ms == point.timestamp_ms {
            last.value = point.value;
            return;
        }
    }
    buffer.push_back(point);
    while buffer.len() > NETWORK_HISTORY_CAPACITY {
        buffer.pop_front();
    }
}

struct PreviousSample {
    captured_at: Instant,
    counters: HashMap<String, NetCounters>,
}

#[derive(Default)]
struct NetworkState {
    snapshot: Option<NetworkSnapshot>,
    history: NetworkHistoryBuffer,
    baseline: Option<PreviousSample>,
}

/// Owns the network interface collector, cached snapshot and traffic history.
///
/// The background task calls [`NetworkMonitor::sample`] once per second. The
/// collector is independent from the system monitor and only reads `/sys`,
/// `/proc/net/dev` and the OS interface address list — no privileged calls.
pub struct NetworkMonitor {
    state: Mutex<NetworkState>,
}

impl Default for NetworkMonitor {
    fn default() -> Self {
        Self::new()
    }
}

impl NetworkMonitor {
    pub fn new() -> Self {
        Self {
            state: Mutex::new(NetworkState::default()),
        }
    }

    fn lock_state(&self) -> AppResult<MutexGuard<'_, NetworkState>> {
        self.state
            .lock()
            .map_err(|_| AppError::Network("network monitor lock poisoned".into()))
    }

    /// Captures the initial counter baseline so the first sample can compute a
    /// valid throughput without waiting a full interval.
    pub fn warmup(&self) -> AppResult<()> {
        let counters = read_proc_net_dev()?;
        let mut state = self.lock_state()?;
        state.baseline = Some(PreviousSample {
            captured_at: Instant::now(),
            counters,
        });
        Ok(())
    }

    /// Collects interface metadata and counters, derives throughput from the
    /// previous sample, updates history and caches the new snapshot.
    pub fn sample(&self) -> AppResult<NetworkSnapshot> {
        let metadata = discover_metadata()?;
        let counters = read_proc_net_dev()?;
        let captured_at = Instant::now();
        let timestamp_ms = current_time_ms();

        let mut state = self.lock_state()?;
        let baseline = state.baseline.take();
        let elapsed_seconds = baseline
            .as_ref()
            .map(|sample| {
                captured_at
                    .saturating_duration_since(sample.captured_at)
                    .as_secs_f64()
            })
            .unwrap_or(0.0);

        let mut interfaces = Vec::with_capacity(metadata.len());
        for meta in metadata {
            let current = counters.get(&meta.name).copied().unwrap_or_default();
            let rates = baseline
                .as_ref()
                .and_then(|sample| sample.counters.get(&meta.name))
                .map(|previous| compute_rates(&current, previous, elapsed_seconds))
                .unwrap_or_default();
            interfaces.push(build_interface(meta, current, rates));
        }

        let totals = compute_totals(&interfaces);
        let primary_interface = select_primary_interface(&interfaces);
        let snapshot = NetworkSnapshot {
            interfaces,
            totals,
            primary_interface,
            timestamp_ms,
        };

        state.baseline = Some(PreviousSample {
            captured_at,
            counters,
        });
        state.history.push(
            timestamp_ms,
            ByteRates {
                rx_bytes_per_second: snapshot.totals.rx_bytes_per_second,
                tx_bytes_per_second: snapshot.totals.tx_bytes_per_second,
            },
        );
        state.snapshot = Some(snapshot.clone());
        Ok(snapshot)
    }

    /// Latest network snapshot, or `None` before the first sample completes.
    pub fn current_snapshot(&self) -> AppResult<Option<NetworkSnapshot>> {
        Ok(self.lock_state()?.snapshot.clone())
    }

    /// In-memory download/upload traffic history (oldest sample first).
    pub fn history(&self) -> AppResult<NetworkHistory> {
        Ok(self.lock_state()?.history.snapshot())
    }
}

fn build_interface(
    metadata: InterfaceMetadata,
    counters: NetCounters,
    rates: ByteRates,
) -> NetworkInterface {
    NetworkInterface {
        name: metadata.name,
        kind: metadata.kind,
        oper_state: metadata.oper_state,
        is_up: metadata.is_up,
        is_loopback: metadata.is_loopback,
        mac_address: metadata.mac_address,
        ipv4_addresses: metadata.ipv4_addresses,
        ipv6_addresses: metadata.ipv6_addresses,
        mtu: metadata.mtu,
        speed_mbps: metadata.speed_mbps,
        rx_bytes: counters.rx_bytes,
        tx_bytes: counters.tx_bytes,
        rx_packets: counters.rx_packets,
        tx_packets: counters.tx_packets,
        rx_errors: counters.rx_errors,
        tx_errors: counters.tx_errors,
        rx_dropped: counters.rx_dropped,
        tx_dropped: counters.tx_dropped,
        rx_bytes_per_second: rates.rx_bytes_per_second,
        tx_bytes_per_second: rates.tx_bytes_per_second,
    }
}

/// Sums counters and rates across all non-loopback interfaces.
fn compute_totals(interfaces: &[NetworkInterface]) -> NetworkTotals {
    let mut totals = NetworkTotals::default();
    for interface in interfaces.iter().filter(|item| !item.is_loopback) {
        totals.rx_bytes = totals.rx_bytes.saturating_add(interface.rx_bytes);
        totals.tx_bytes = totals.tx_bytes.saturating_add(interface.tx_bytes);
        totals.rx_packets = totals.rx_packets.saturating_add(interface.rx_packets);
        totals.tx_packets = totals.tx_packets.saturating_add(interface.tx_packets);
        totals.rx_errors = totals.rx_errors.saturating_add(interface.rx_errors);
        totals.tx_errors = totals.tx_errors.saturating_add(interface.tx_errors);
        totals.rx_dropped = totals.rx_dropped.saturating_add(interface.rx_dropped);
        totals.tx_dropped = totals.tx_dropped.saturating_add(interface.tx_dropped);
        totals.rx_bytes_per_second = totals
            .rx_bytes_per_second
            .saturating_add(interface.rx_bytes_per_second);
        totals.tx_bytes_per_second = totals
            .tx_bytes_per_second
            .saturating_add(interface.tx_bytes_per_second);
    }
    totals
}

/// Spawns the background network collector on Tauri's async runtime.
///
/// The task lives for the whole application lifetime; Tauri aborts it on exit.
pub fn spawn_collector(app: AppHandle, monitor: Arc<NetworkMonitor>) {
    tauri::async_runtime::spawn(async move {
        if let Err(error) = monitor.warmup() {
            tracing::warn!(error = ?error, "network monitor warm-up failed");
        }
        tokio::time::sleep(NETWORK_WARMUP).await;

        let mut ticks = tokio::time::interval(NETWORK_SAMPLE_INTERVAL);
        ticks.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        let mut tick: u64 = 0;

        loop {
            ticks.tick().await;
            match monitor.sample() {
                Ok(snapshot) => {
                    if let Err(error) = app.emit(NETWORK_METRICS_EVENT, &snapshot) {
                        tracing::warn!(error = ?error, "failed to emit network metrics event");
                    } else if tick == 0 {
                        tracing::debug!(
                            interfaces = snapshot.interfaces.len(),
                            primary = ?snapshot.primary_interface,
                            rx_bytes_per_second = snapshot.totals.rx_bytes_per_second,
                            tx_bytes_per_second = snapshot.totals.tx_bytes_per_second,
                            "published first network metrics sample"
                        );
                    }
                }
                Err(error) => {
                    tracing::warn!(error = ?error, "failed to collect network metrics");
                }
            }
            tick = tick.wrapping_add(1);
        }
    });
}

#[cfg(test)]
mod tests {
    use std::thread;
    use std::time::Duration;

    use super::*;
    use crate::models::NetworkInterface;

    fn sample_interface(
        name: &str,
        is_loopback: bool,
        rx_bytes: u64,
        tx_bytes: u64,
        rx_rate: u64,
        tx_rate: u64,
    ) -> NetworkInterface {
        NetworkInterface {
            name: name.into(),
            kind: if is_loopback { "Loopback" } else { "Ethernet" }.into(),
            oper_state: "up".into(),
            is_up: true,
            is_loopback,
            mac_address: None,
            ipv4_addresses: vec![],
            ipv6_addresses: vec![],
            mtu: Some(1500),
            speed_mbps: None,
            rx_bytes,
            tx_bytes,
            rx_packets: 10,
            tx_packets: 20,
            rx_errors: 1,
            tx_errors: 2,
            rx_dropped: 3,
            tx_dropped: 4,
            rx_bytes_per_second: rx_rate,
            tx_bytes_per_second: tx_rate,
        }
    }

    #[test]
    fn history_buffer_caps_length_and_deduplicates_timestamps() {
        let mut buffer = NetworkHistoryBuffer::default();
        for index in 0..(NETWORK_HISTORY_CAPACITY as u64 + 15) {
            buffer.push(
                index,
                ByteRates {
                    rx_bytes_per_second: index,
                    tx_bytes_per_second: index * 2,
                },
            );
        }

        let history = buffer.snapshot();
        assert_eq!(
            history.download_bytes_per_second.len(),
            NETWORK_HISTORY_CAPACITY
        );
        assert_eq!(
            history.upload_bytes_per_second.len(),
            NETWORK_HISTORY_CAPACITY
        );
        assert_eq!(history.download_bytes_per_second[0].timestamp_ms, 15);
        assert_eq!(
            history
                .download_bytes_per_second
                .last()
                .unwrap()
                .timestamp_ms,
            NETWORK_HISTORY_CAPACITY as u64 + 14
        );

        let last = NETWORK_HISTORY_CAPACITY as u64 + 14;
        buffer.push(
            last,
            ByteRates {
                rx_bytes_per_second: 99,
                tx_bytes_per_second: 42,
            },
        );
        let history = buffer.snapshot();
        assert_eq!(
            history.download_bytes_per_second.len(),
            NETWORK_HISTORY_CAPACITY
        );
        assert_eq!(
            history.download_bytes_per_second.last().unwrap().value,
            99.0
        );
        assert_eq!(history.upload_bytes_per_second.last().unwrap().value, 42.0);
    }

    #[test]
    fn totals_exclude_loopback() {
        let interfaces = vec![
            sample_interface("lo", true, 10_000, 20_000, 500, 600),
            sample_interface("wlan0", false, 100, 200, 10, 20),
            sample_interface("eth0", false, 50, 75, 5, 7),
        ];

        let totals = compute_totals(&interfaces);
        assert_eq!(
            totals,
            NetworkTotals {
                rx_bytes: 150,
                tx_bytes: 275,
                rx_packets: 20,
                tx_packets: 40,
                rx_errors: 2,
                tx_errors: 4,
                rx_dropped: 6,
                tx_dropped: 8,
                rx_bytes_per_second: 15,
                tx_bytes_per_second: 27,
            }
        );
    }

    #[test]
    fn monitor_samples_interfaces_and_tracks_history() {
        let monitor = NetworkMonitor::new();
        assert!(monitor.current_snapshot().expect("state").is_none());
        let empty = monitor.history().expect("history");
        assert!(empty.download_bytes_per_second.is_empty());
        assert!(empty.upload_bytes_per_second.is_empty());

        monitor.warmup().expect("warm-up succeeds");
        thread::sleep(Duration::from_millis(60));

        let snapshot = monitor.sample().expect("first sample succeeds");
        assert!(snapshot.timestamp_ms > 0);
        assert!(
            !snapshot.interfaces.is_empty(),
            "expected at least loopback to exist on Linux"
        );
        assert!(snapshot.interfaces.iter().any(|item| item.is_loopback));

        let cached = monitor
            .current_snapshot()
            .expect("reads state")
            .expect("snapshot cached");
        assert_eq!(cached, snapshot);

        let history = monitor.history().expect("reads history");
        assert_eq!(history.download_bytes_per_second.len(), 1);
        assert_eq!(history.upload_bytes_per_second.len(), 1);
        assert_eq!(
            history.download_bytes_per_second[0].timestamp_ms,
            snapshot.timestamp_ms
        );
        assert_eq!(
            history.download_bytes_per_second[0].value,
            snapshot.totals.rx_bytes_per_second as f32
        );

        thread::sleep(Duration::from_millis(5));
        monitor.sample().expect("second sample succeeds");
        let history = monitor.history().expect("reads history");
        assert_eq!(history.download_bytes_per_second.len(), 2);
        assert_eq!(history.upload_bytes_per_second.len(), 2);
    }

    #[test]
    fn sampling_without_a_baseline_reports_zero_rates() {
        let monitor = NetworkMonitor::new();
        let snapshot = monitor.sample().expect("sample succeeds");
        assert!(snapshot
            .interfaces
            .iter()
            .all(|item| item.rx_bytes_per_second == 0 && item.tx_bytes_per_second == 0));
        assert_eq!(snapshot.totals.rx_bytes_per_second, 0);
        assert_eq!(snapshot.totals.tx_bytes_per_second, 0);
    }
}
