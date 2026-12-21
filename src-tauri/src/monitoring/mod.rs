pub mod cpu;
pub mod disk;
pub mod memory;
pub mod processes;
pub mod sensors;

pub use sensors::get_hw_sensors;

use std::collections::VecDeque;
use std::sync::{Arc, Mutex, MutexGuard, RwLock, RwLockReadGuard, RwLockWriteGuard};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use sysinfo::{DiskRefreshKind, Disks, ProcessRefreshKind, ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter};

use crate::errors::{AppError, AppResult};
use crate::models::{
    CpuSnapshot, DisksSnapshot, HistoryPoint, MemorySnapshot, MetricsHistory, ProcessesSnapshot,
    SystemMetrics,
};

/// Event emitted on every one-second sample with CPU, memory and disk snapshots.
pub const SYSTEM_METRICS_EVENT: &str = "system-metrics";

/// Sampling cadence for CPU / memory and event publishing.
pub const METRIC_INTERVAL: Duration = Duration::from_secs(1);
/// Disks and CPU frequency are refreshed once every N one-second ticks.
pub const DISK_REFRESH_INTERVAL_TICKS: u64 = 10;
/// Process lists are refreshed at most once per this interval, on demand.
pub const PROCESS_CACHE_TTL: Duration = Duration::from_secs(2);
/// Number of history points kept in memory per series (2 minutes at 1 Hz).
pub const HISTORY_CAPACITY: usize = 120;
/// Time between the first and second CPU refresh needed for a valid reading.
const CPU_WARMUP: Duration = Duration::from_millis(300);

#[derive(Default)]
struct HistoryBuffer {
    cpu_usage: VecDeque<HistoryPoint>,
    memory_used_percent: VecDeque<HistoryPoint>,
}

impl HistoryBuffer {
    fn push(&mut self, cpu: &CpuSnapshot, memory: &MemorySnapshot) {
        push_point(
            &mut self.cpu_usage,
            HistoryPoint {
                timestamp_ms: cpu.timestamp_ms,
                value: cpu.usage_percent,
            },
        );
        push_point(
            &mut self.memory_used_percent,
            HistoryPoint {
                timestamp_ms: memory.timestamp_ms,
                value: memory.used_percent,
            },
        );
    }

    fn snapshot(&self) -> MetricsHistory {
        MetricsHistory {
            cpu_usage: self.cpu_usage.iter().cloned().collect(),
            memory_used_percent: self.memory_used_percent.iter().cloned().collect(),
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
    while buffer.len() > HISTORY_CAPACITY {
        buffer.pop_front();
    }
}

struct ProcessCache {
    snapshot: ProcessesSnapshot,
    collected_at: Instant,
}

struct MonitorState {
    cpu: Option<CpuSnapshot>,
    memory: Option<MemorySnapshot>,
    disks: Option<DisksSnapshot>,
    disks_refreshed_at: Option<Instant>,
    history: HistoryBuffer,
    processes: Option<ProcessCache>,
}

/// Owns the sysinfo collectors, cached snapshots and in-memory history.
///
/// The background collector calls [`Monitor::sample`] once per second; the
/// process list is refreshed lazily by [`Monitor::processes`] so its cost is
/// only paid while the Processes page is in use.
pub struct Monitor {
    system: Mutex<System>,
    disks: Mutex<Disks>,
    state: RwLock<MonitorState>,
    process_gate: Mutex<()>,
    disk_gate: Mutex<()>,
}

impl Monitor {
    pub fn new() -> Self {
        let mut system = System::new();
        system.refresh_cpu_all();
        system.refresh_memory();
        let disks = Disks::new_with_refreshed_list_specifics(DiskRefreshKind::everything());

        Self {
            system: Mutex::new(system),
            disks: Mutex::new(disks),
            state: RwLock::new(MonitorState {
                cpu: None,
                memory: None,
                disks: None,
                disks_refreshed_at: Some(Instant::now()),
                history: HistoryBuffer::default(),
                processes: None,
            }),
            process_gate: Mutex::new(()),
            disk_gate: Mutex::new(()),
        }
    }

    /// Performs the first CPU and process refresh before the sampling loop starts.
    pub fn warmup(&self) -> AppResult<()> {
        let mut system = lock_mutex(&self.system)?;
        system.refresh_cpu_usage();
        system.refresh_memory();
        system.refresh_processes_specifics(ProcessesToUpdate::All, true, process_refresh_kind());
        Ok(())
    }

    /// Latest combined snapshot, or `None` until the first sample completes.
    pub fn current_metrics(&self) -> AppResult<Option<SystemMetrics>> {
        let state = read_lock(&self.state)?;
        Ok(match (&state.cpu, &state.memory, &state.disks) {
            (Some(cpu), Some(memory), Some(disks)) => Some(SystemMetrics {
                cpu: cpu.clone(),
                memory: memory.clone(),
                disks: disks.clone(),
            }),
            _ => None,
        })
    }

    /// Cloned in-memory history for the CPU and memory charts.
    pub fn history(&self) -> AppResult<MetricsHistory> {
        Ok(read_lock(&self.state)?.history.snapshot())
    }

    /// Forces a refresh of the disk list and I/O counters.
    pub fn refresh_disks(&self) -> AppResult<DisksSnapshot> {
        let _gate = lock_mutex(&self.disk_gate)?;
        let started = Instant::now();
        let elapsed = read_lock(&self.state)?
            .disks_refreshed_at
            .map(|at| started.saturating_duration_since(at));

        let snapshot = {
            let mut disks = lock_mutex(&self.disks)?;
            disks.refresh_specifics(true, DiskRefreshKind::everything());
            disk::collect(&disks, elapsed, current_time_ms())
        };

        let mut state = write_lock(&self.state)?;
        state.disks = Some(snapshot.clone());
        state.disks_refreshed_at = Some(Instant::now());
        Ok(snapshot)
    }

    /// Collects one CPU/memory sample, optionally refreshing disks and frequency,
    /// appends it to history and updates the cached snapshots.
    pub fn sample(&self, refresh_disks: bool, refresh_frequency: bool) -> AppResult<SystemMetrics> {
        if refresh_disks {
            self.refresh_disks()?;
        }

        let now_ms = current_time_ms();
        let (cpu, memory) = {
            let mut system = lock_mutex(&self.system)?;
            system.refresh_cpu_usage();
            system.refresh_memory();
            if refresh_frequency {
                system.refresh_cpu_frequency();
            }
            (
                cpu::collect(&system, now_ms),
                memory::collect(&system, memory::cached_memory_bytes(), now_ms),
            )
        };

        let disks = {
            let mut state = write_lock(&self.state)?;
            state.history.push(&cpu, &memory);
            state.cpu = Some(cpu.clone());
            state.memory = Some(memory.clone());
            state.disks.clone()
        }
        .ok_or_else(|| AppError::Monitoring("disk snapshot unavailable".into()))?;

        Ok(SystemMetrics { cpu, memory, disks })
    }

    /// Returns the process list, refreshing sysinfo at most once per
    /// [`PROCESS_CACHE_TTL`]. Concurrent callers share a single refresh.
    pub fn processes(&self) -> AppResult<ProcessesSnapshot> {
        if let Some(snapshot) = self.cached_processes()? {
            return Ok(snapshot);
        }

        let _gate = lock_mutex(&self.process_gate)?;
        if let Some(snapshot) = self.cached_processes()? {
            return Ok(snapshot);
        }

        let snapshot = {
            let mut system = lock_mutex(&self.system)?;
            system.refresh_processes_specifics(
                ProcessesToUpdate::All,
                true,
                process_refresh_kind(),
            );
            processes::collect(&system)
        };

        let mut state = write_lock(&self.state)?;
        state.processes = Some(ProcessCache {
            snapshot: snapshot.clone(),
            collected_at: Instant::now(),
        });
        Ok(snapshot)
    }

    fn cached_processes(&self) -> AppResult<Option<ProcessesSnapshot>> {
        let state = read_lock(&self.state)?;
        Ok(state
            .processes
            .as_ref()
            .filter(|cache| cache.collected_at.elapsed() < PROCESS_CACHE_TTL)
            .map(|cache| cache.snapshot.clone()))
    }
}

impl Default for Monitor {
    fn default() -> Self {
        Self::new()
    }
}

fn process_refresh_kind() -> ProcessRefreshKind {
    ProcessRefreshKind::nothing()
        .with_cpu()
        .with_memory()
        .without_tasks()
}

fn lock_mutex<T>(mutex: &Mutex<T>) -> AppResult<MutexGuard<'_, T>> {
    mutex
        .lock()
        .map_err(|_| AppError::Monitoring("monitor lock poisoned".into()))
}

fn read_lock<T>(lock: &RwLock<T>) -> AppResult<RwLockReadGuard<'_, T>> {
    lock.read()
        .map_err(|_| AppError::Monitoring("monitor lock poisoned".into()))
}

fn write_lock<T>(lock: &RwLock<T>) -> AppResult<RwLockWriteGuard<'_, T>> {
    lock.write()
        .map_err(|_| AppError::Monitoring("monitor lock poisoned".into()))
}

pub(crate) fn current_time_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0)
}

/// Spawns the background metrics collector on Tauri's async runtime.
///
/// The task lives for the whole application lifetime; Tauri aborts it on exit.
pub fn spawn_collector(app: AppHandle, monitor: Arc<Monitor>) {
    tauri::async_runtime::spawn(async move {
        if let Err(error) = monitor.warmup() {
            tracing::warn!(error = ?error, "system monitor warm-up failed");
        }
        tokio::time::sleep(CPU_WARMUP).await;

        let mut ticks = tokio::time::interval(METRIC_INTERVAL);
        ticks.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        let mut tick: u64 = 0;

        loop {
            ticks.tick().await;
            let refresh_disks = tick.is_multiple_of(DISK_REFRESH_INTERVAL_TICKS);

            match monitor.sample(refresh_disks, refresh_disks) {
                Ok(metrics) => {
                    if let Err(error) = app.emit(SYSTEM_METRICS_EVENT, &metrics) {
                        tracing::warn!(error = ?error, "failed to emit system metrics event");
                    } else if tick == 0 {
                        tracing::debug!(
                            cpu_percent = ?metrics.cpu.usage_percent,
                            memory_percent = ?metrics.memory.used_percent,
                            disks = metrics.disks.disks.len(),
                            "published first system metrics sample"
                        );
                    }
                }
                Err(error) => {
                    tracing::warn!(error = ?error, "failed to collect system metrics");
                }
            }

            tick = tick.wrapping_add(1);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::LoadAverage;

    fn sample_cpu(timestamp_ms: u64, usage: f32) -> CpuSnapshot {
        CpuSnapshot {
            model: "Test CPU".into(),
            vendor: None,
            logical_cores: 1,
            physical_cores: Some(1),
            frequency_mhz: None,
            usage_percent: usage,
            per_core_percent: vec![usage],
            load_average: LoadAverage {
                one: 0.0,
                five: 0.0,
                fifteen: 0.0,
            },
            timestamp_ms,
        }
    }

    fn sample_memory(timestamp_ms: u64, used_percent: f32) -> MemorySnapshot {
        MemorySnapshot {
            total_bytes: 100,
            used_bytes: 50,
            available_bytes: 50,
            free_bytes: 25,
            cached_bytes: None,
            used_percent,
            swap_total_bytes: 0,
            swap_used_bytes: 0,
            swap_free_bytes: 0,
            swap_used_percent: 0.0,
            timestamp_ms,
        }
    }

    #[test]
    fn history_buffer_caps_length_and_deduplicates_timestamps() {
        let mut buffer = HistoryBuffer::default();
        for index in 0..(HISTORY_CAPACITY as u64 + 15) {
            buffer.push(&sample_cpu(index, index as f32), &sample_memory(index, 0.0));
        }

        let snapshot = buffer.snapshot();
        assert_eq!(snapshot.cpu_usage.len(), HISTORY_CAPACITY);
        assert_eq!(snapshot.cpu_usage[0].timestamp_ms, 15);
        assert_eq!(
            snapshot.cpu_usage.last().unwrap().timestamp_ms,
            (HISTORY_CAPACITY as u64 + 14)
        );

        buffer.push(
            &sample_cpu(HISTORY_CAPACITY as u64 + 14, 99.0),
            &sample_memory(1, 1.0),
        );
        let snapshot = buffer.snapshot();
        assert_eq!(snapshot.cpu_usage.len(), HISTORY_CAPACITY);
        assert_eq!(snapshot.cpu_usage.last().unwrap().value, 99.0);
    }

    #[test]
    fn monitor_samples_metrics_history_and_processes() {
        let monitor = Monitor::new();
        assert!(monitor.current_metrics().expect("reads state").is_none());

        monitor.warmup().expect("warm-up succeeds");
        std::thread::sleep(CPU_WARMUP);

        let metrics = monitor.sample(true, true).expect("first sample succeeds");
        assert!(metrics.cpu.logical_cores > 0);
        assert!(metrics.memory.total_bytes > 0);
        assert!((0.0..=100.0).contains(&metrics.cpu.usage_percent));
        assert_eq!(
            metrics.disks.disks.len(),
            monitor.disks.lock().unwrap().list().len()
        );

        let current = monitor
            .current_metrics()
            .expect("reads state")
            .expect("metrics cached");
        assert_eq!(current.cpu.timestamp_ms, metrics.cpu.timestamp_ms);

        let history = monitor.history().expect("reads history");
        assert_eq!(history.cpu_usage.len(), 1);
        assert_eq!(history.memory_used_percent.len(), 1);
        assert_eq!(history.cpu_usage[0].value, metrics.cpu.usage_percent);

        let first = monitor.processes().expect("process snapshot");
        let second = monitor.processes().expect("cached process snapshot");
        assert!(first.total_count > 0);
        assert_eq!(
            first.timestamp_ms, second.timestamp_ms,
            "second call uses the cache"
        );

        let disks = monitor.refresh_disks().expect("refreshes disks");
        assert_eq!(disks.disks.len(), metrics.disks.disks.len());
    }
}
