# SysWatch Architecture

Status: **Milestone 2 — System Monitoring** (v0.1.0)

SysWatch is a native Linux desktop application built as a **modular monolith**: one Tauri 2
process hosting a Rust core and a React/TypeScript frontend, with clearly separated internal
modules. There is no separate HTTP server, no microservice and no privileged helper in the
foundation build.

---

## 1. Process overview

```text
┌──────────────────────────── SysWatch process ────────────────────────────┐
│                                                                           │
│  WebView (React + TypeScript)                                             │
│    Sidebar / TopBar / Overview / About / ComingSoon / CPU / Memory /      │
│    Storage / Processes                                                    │
│    Zustand stores ── services/backend.ts ── invoke + event listeners      │
│                                   │                                       │
│               Tauri IPC (commands + `system-metrics` event)               │
│                                   │                                       │
│  Rust core (src-tauri/src)        ▼                                       │
│    lib.rs        builder, setup hook, manage(AppState), command registry  │
│    commands/     get_app_info, get_health, get_system_metrics,            │
│                  get_metrics_history, get_processes, refresh_disks        │
│    monitoring/   sysinfo collectors (cpu, memory, disk, processes),      │
│                  Monitor cache, 1 Hz background sampler → event emit     │
│    services/     AppState, tracing logging, Linux system info readers    │
│    config/       AppConfig (XDG paths, log filter)                        │
│    models/       AppInfo, HealthStatus, system metric snapshots           │
│    errors/       AppError (typed, JSON-serialisable)                      │
│                                   │                                       │
│                                   ▼                                       │
│        Linux interfaces: /proc, /sys, /etc/os-release, sysinfo            │
└───────────────────────────────────────────────────────────────────────────┘
```

Future engines (networking, diagnostics, persistence) plug in as new modules behind the same IPC
and state infrastructure; see §8.

---

## 2. Startup sequence

1. `main()` calls `syswatch_lib::run()`.
2. `AppConfig::load()` resolves the log filter and XDG directories:
   - logs → `$XDG_STATE_HOME/syswatch/logs` or `~/.local/state/syswatch/logs`
   - data → `$XDG_DATA_HOME/syswatch` or `~/.local/share/syswatch`
   - relative XDG paths are ignored per the XDG base directory spec; missing `HOME` falls back to
     the system temporary directory.
3. `services::logging::init()` installs a `tracing` subscriber with:
   - `EnvFilter` from `RUST_LOG`, else `SYSWATCH_LOG`, else `info`;
   - a stdout layer (ANSI only when stdout is a terminal);
   - a non-blocking, daily-rotating file layer (`syswatch.YYYY-MM-DD.log`), keeping the newest
     14 files. The log directory is created with mode `0700` on Unix.
   A failure to open the log file is reported on stderr and the app continues with stdout logging.
   `LoggingGuard::file_logging_enabled()` is true only when both the writer was created and the
   subscriber was installed successfully.
4. `AppState::new(config, logging_guard, monitor)` captures `Instant`/Unix start time, keeps the
   logging `WorkerGuard` alive for the lifetime of the process and shares an `Arc<Monitor>`.
5. The Tauri builder registers the managed state, the command handler and a setup hook that
   creates the data directory (non-fatal on failure) and spawns the background metrics collector
   (`monitoring::spawn_collector`). The collector warms up `sysinfo`, waits 300 ms, then samples
   every second and emits the `system-metrics` event.
6. The frontend mounts, calls `bootstrap()` once, which invokes `get_app_info` and `get_health`
   in parallel. Results populate the app store; failures render an error banner with retry.
7. `useSystemFeed()` also runs once at app level: it calls `get_system_metrics` and
   `get_metrics_history`, applies them to the system store, then subscribes to `system-metrics`
   for live 1 Hz updates. The Processes page polls `get_processes` every 2 seconds while mounted.

Tracing events emitted by the backend carry structured fields, e.g.:

```text
INFO syswatch_lib: starting SysWatch backend version="0.1.0" tauri_version="2.13.1" log_dir="/home/…/.local/state/syswatch/logs" data_dir="/home/…/.local/share/syswatch"
```

Free-form strings (hostnames, kernel strings, paths, errors) are logged with Debug formatting
(`?field`) so control characters cannot forge additional log records; `%` is reserved for
numeric, enum and constant values.

---

## 3. Backend module map

| Module | Responsibility | Key items |
| --- | --- | --- |
| `lib.rs` | Composition root: logging, state, builder, command registration | `run()` |
| `commands::app` | IPC entry points | `get_app_info`, `get_health` |
| `commands::system` | Monitoring IPC entry points | `get_system_metrics`, `get_metrics_history`, `get_processes`, `refresh_disks` |
| `monitoring` | Collector orchestration, caches, history, background sampler | `Monitor`, `spawn_collector`, `SYSTEM_METRICS_EVENT` |
| `monitoring::cpu` | CPU snapshot from `sysinfo` | `collect`, `CpuSnapshot` |
| `monitoring::memory` | RAM/swap snapshot, `/proc/meminfo` cache parsing | `collect`, `MemorySnapshot` |
| `monitoring::disk` | Mounted filesystems, capacity, I/O counters and rates | `collect`, `DiskInfo` |
| `monitoring::processes` | Process rows, parentage, state labels | `collect`, `ProcessInfo` |
| `config` | Runtime configuration and XDG path resolution | `AppConfig`, `APP_NAME` |
| `errors` | Typed errors serialised for the frontend | `AppError`, `AppResult<T>` |
| `models` | Contract types shared with TypeScript | `AppInfo`, `HealthStatus`, `SystemMetrics`, `MetricsHistory`, … |
| `services::state` | Managed application state | `AppState` |
| `services::logging` | `tracing` configuration and file guard | `LoggingGuard`, `init()` |
| `services::system_info` | Read-only Linux information readers | `uptime_seconds`, `hostname`, `kernel_version`, `operating_system` |

Design rules applied:

- Commands stay thin; Linux access lives in `services` or `monitoring` and returns typed errors.
- Every reading degrades gracefully: hostname, kernel, OS name, CPU frequency, cached memory,
  physical core count and parent process names fall back safely; uptime is the only value that
  propagates a typed error (it is essential to the Overview card). Mutex/RwLock poisoning maps to
  `monitoring_error`.
- Modules without a concrete implementation are **not** created yet (no empty `networking/`,
  `diagnostics/`, `database/` directories). They are introduced in the milestone that implements
  them.

---

## 4. IPC contract

All commands return camelCase JSON. Errors are structured objects.

### `get_app_info`

```ts
interface AppInfo {
  name: string;                   // "SysWatch"
  version: string;                // crate version
  tauriVersion: string;           // Tauri runtime version
  hostname: string;               // /proc/sys/kernel/hostname, fallback $HOSTNAME, then "unknown"
  osName: string;                 // PRETTY_NAME from /etc/os-release, fallback NAME, then std::env::consts::OS
  kernelVersion: string;          // /proc/sys/kernel/osrelease, fallback "unknown"
  architecture: string;           // std::env::consts::ARCH
  uptimeSeconds: number;          // /proc/uptime at call time
  backendStartedAtUnix: number;   // Unix seconds when the backend started
  logDirectory: string | null;    // active log directory, null when file logging is disabled
}
```

Returns `Result<AppInfo, AppError>`.

### Monitoring commands and event

| Command | Returns | Notes |
| --- | --- | --- |
| `get_system_metrics` | `SystemMetrics \| null` | Latest CPU + memory + disks snapshot; `null` until the first background sample (~300 ms after startup). |
| `get_metrics_history` | `MetricsHistory` | In-memory CPU and memory series, up to 120 one-second samples (oldest first). |
| `get_processes` | `ProcessesSnapshot` | All processes visible to the user; backend caches the list for 2 s. |
| `refresh_disks` | `DisksSnapshot` | Forces a fresh disk list/I/O sample and updates the shared snapshot. |

Event `system-metrics` (payload `SystemMetrics`) is emitted by the background collector every
second; the frontend store appends CPU/memory history points and replaces the live snapshot.

```ts
interface CpuSnapshot {
  model: string; vendor: string | null;
  logicalCores: number; physicalCores: number | null; frequencyMhz: number | null;
  usagePercent: number; perCorePercent: number[];
  loadAverage: { one: number; five: number; fifteen: number };
  timestampMs: number;
}
interface MemorySnapshot {
  totalBytes: number; usedBytes: number; availableBytes: number; freeBytes: number;
  cachedBytes: number | null; usedPercent: number;
  swapTotalBytes: number; swapUsedBytes: number; swapFreeBytes: number; swapUsedPercent: number;
  timestampMs: number;
}
interface DiskInfo {
  name: string; mountPoint: string; fileSystem: string; kind: string;
  totalBytes: number; usedBytes: number; availableBytes: number; usagePercent: number;
  isRemovable: boolean; isReadOnly: boolean;
  readBytesPerSecond: number; writeBytesPerSecond: number;
  totalReadBytes: number; totalWrittenBytes: number;
}
interface ProcessInfo {
  pid: number; name: string; cpuUsagePercent: number;
  memoryBytes: number; memoryPercent: number; virtualMemoryBytes: number;
  status: string; parentPid: number | null; parentName: string | null; runTimeSeconds: number;
}
interface SystemMetrics { cpu: CpuSnapshot; memory: MemorySnapshot; disks: DisksSnapshot; }
interface HistoryPoint { timestampMs: number; value: number; }
interface MetricsHistory { cpuUsage: HistoryPoint[]; memoryUsedPercent: HistoryPoint[]; }
```

All sizes are bytes. `cpuUsagePercent` per process is single-core usage (can exceed 100% for
multi-threaded processes, matching `top`). Disk read/write rates are derived from cumulative
counter deltas over the disk-refresh interval.

### `get_health`

```ts
interface HealthStatus {
  status: "ok" | "degraded" | "unhealthy"; // currently always "ok"
  backendUptimeSeconds: number;
}
```

### Error shape

```json
{ "code": "system_info_error", "message": "failed to read system information: cannot read /proc/uptime: …" }
```

The frontend normalises any thrown value into a `BackendError` (`src/services/errors.ts`); the
Rust side serialises `AppError` manually with a stable `code()`.

---

## 5. Backend state

```rust
pub struct AppState {
    started_at: Instant,                     // monotonic backend start
    started_at_unix: u64,                    // wall-clock start for the About page
    log_directory: Option<PathBuf>,          // Some(..) when file logging is active
    monitor: Arc<Monitor>,                   // shared live snapshots + caches
    _logging_guard: Mutex<Option<LoggingGuard>>, // owns the non-blocking writer
}
```

`AppConfig` is consumed at startup; persisted runtime settings (including the log directory shown
to the frontend) arrive with the Milestone 6 settings store.

`AppState` is `Send + Sync` (the non-`Sync` worker guard is wrapped in a `Mutex`) and is injected
into commands via `tauri::State<'_, AppState>`.

`Monitor` owns:

- `Mutex<System>` (sysinfo) and `RwLock<InnerState>` holding the latest `SystemMetrics`, a
  deduplicated 120-sample CPU/memory history ring, the cached process snapshot (`2 s` TTL) and
  the previous disk I/O counters/timestamp used for rate calculation.
- CPU warm-up (`new_all` + two refreshes 300 ms apart) so the first published sample is meaningful.
- Sampling cadence: CPU/memory every tick (1 s), disks every 10th tick, disk I/O refreshed during
  those disk ticks; process lists are collected lazily only when `get_processes` is called and the
  cache is older than 2 s.
- All lock acquisitions map poisoning to `AppError::Monitoring`; no `unwrap()` on runtime paths.

Later milestones will add the database pool and the settings store to this struct or sibling
state types.

---

## 6. Frontend architecture

```text
src/
├── app/
│   ├── navigation.ts     # RouteId union, NAVIGATION tree, lookup index, milestone metadata
│   └── styles.css        # Tailwind v4 entry + dark base theme
├── components/common/    # Logo, Sidebar, TopBar, StatusPill, Card, PageGuard, PageSkeleton, ErrorBanner, ErrorBoundary
├── components/system/    # UsageBar, MetricTile, HistoryChart (Recharts), SystemMetricsGuard
├── hooks/                # useNow, useSystemFeed (event subscription), useProcessesPolling
├── pages/                # OverviewPage, AboutPage, ComingSoonPage
├── pages/system/         # CpuPage, MemoryPage, StoragePage, ProcessesPage
├── services/
│   ├── backend.ts        # typed invoke wrappers for all six commands
│   └── errors.ts         # BackendError + normalisation (no Tauri import → unit-testable)
├── stores/
│   ├── useAppStore.ts    # Zustand: route, bootstrap status, BackendError, AppInfo, HealthStatus
│   └── useSystemStore.ts # Zustand: live metrics, bounded history, feed status, process polling, disk refresh
├── types/
│   ├── app.ts            # shared TS types mirroring Rust app models
│   └── system.ts         # CPU, memory, disk, process, history and event payload types
├── utils/
│   ├── format.ts         # uptime and timestamp formatting
│   ├── health.ts         # shared health level labels
│   └── system.ts         # byte/rate/percent formatting, process filter/sort, disk aggregation, tone helpers
```

### State flow

- `useAppStore` is the single source of truth for navigation (`route`) and backend data. The
  store keeps the structured `BackendError` (stable `code` + `message`) and clears previously
  fetched `appInfo`/`health`/`fetchedAt` when a later bootstrap fails.
- `App` triggers `bootstrap()` in an effect; the store guards against duplicate in-flight calls
  (React StrictMode double-invokes effects in development).
- `PageGuard` encapsulates loading / ready / error handling for data-driven pages.
- `App` also keeps `document.title` in sync with the route and moves focus to the `#page-title`
  heading on navigation; a persistent visually hidden `role="status"` region announces backend
  connectivity changes. `StatusPill` is visual only (it does not own a live region).
- `ErrorBoundary` wraps the routed page so a render failure shows a fallback panel while the shell
  (sidebar, top bar) keeps working.
- `Overview` and `About` render only real data from `AppInfo`/`HealthStatus`; both tick uptime
  locally from `fetchedAt`. Overview shows live CPU, memory and storage tiles from
  `useSystemStore`; dashboard slots for unimplemented collectors (temperature, network, alerts)
  still render `—` with a milestone badge and the text “not yet collected”.
- `useSystemFeed()` runs once in `App`: it loads the initial snapshot + history, then listens to
  the `system-metrics` event and appends points to the store (same-timestamp replacement, trim to
  120). Feed failures show a retryable error banner on the monitoring pages and Overview.
- `useSystemStore` holds `metrics`, `history`, `feedStatus`, structured errors, the process
  snapshot (`loadProcesses` guards against overlapping requests) and `refreshDiskSnapshot`
  (updates `metrics.disks` in place when metrics already exist).
- The four System pages are implemented: CPU (model, cores, frequency, load averages, per-core
  bars, 0–100% area chart), Memory (RAM tile row, breakdown, swap, area chart), Storage
  (aggregate tiles, per-filesystem cards with flags and I/O rates, manual refresh), Processes
  (filter by name/PID/parent, sortable columns with `aria-sort`, runtime, 2 s polling paused while
  the document is hidden). `HistoryChart` exposes an `sr-only` textual summary and `role="img"`
  label. Recharts is used only for the history charts.
- Unimplemented routes render `ComingSoonPage`, which names the milestone that will deliver them;
  unknown routes show a “Page not found” fallback with a link back to Overview.

### Navigation model

`src/app/navigation.ts` is the single definition of the sidebar, route ids and milestone metadata.
Adding a page in a future milestone means flipping `available` to `true` and adding a case in
`RouteView` (`src/App.tsx`). Planned routes:

| Section | Routes | Milestone |
| --- | --- | --- |
| Overview | `overview` | M1 (available) |
| System | `system.cpu`, `system.memory`, `system.storage`, `system.processes` | M2 (available) |
| System | `system.sensors` | M7 |
| Network | `network.interfaces`, `network.traffic` | M3 |
| Network | `network.connections`, `network.routing` | M5 |
| Diagnostics | `diagnostics.ping`, `.dns`, `.tcp`, `.http`, `.tracepath` | M4 |
| Security | `security.ports`, `security.firewall` | M5 |
| Analytics | `analytics.alerts` | M6 |
| App | `settings` | M6 |
| App | `about` | M1 (available) |

---

## 7. Security model

- **Unprivileged by default.** The app never requests root. Only world-readable `/proc`, `/sys`
  and `/etc/os-release` data (via direct reads or `sysinfo`) is read; monitoring is read-only and
  process termination is not implemented.
- **Minimal capabilities.** `src-tauri/capabilities/default.json` grants only `core:default` to
  the `main` window. No shell, filesystem, HTTP or plugin permissions exist.
- **Command allowlist.** Six commands are registered in `tauri::generate_handler!`:
  `get_app_info`, `get_health`, `get_system_metrics`, `get_metrics_history`, `get_processes`,
  `refresh_disks`. None accepts user input yet. Future commands taking user input (hostnames,
  ports, paths) will validate input in Rust before use, and external utilities will be executed
  via an explicit allowlist with `std::process::Command`, never through a shell.
- **CSP.** Production CSP: `default-src 'self'; script-src 'self'; style-src 'self'
  'unsafe-inline'; img-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost;
  object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`.
  Development uses `devCsp` with explicit script/style directives and `ws://localhost:1420` /
  `ws://localhost:1421` for HMR. `style-src 'unsafe-inline'` is kept for the current foundation;
  no inline `style` attributes are used by the components yet.
- **Logging hygiene.** The log directory is created `0700`, log files carry only host metadata
  (no secrets), daily files are capped at 14, and free-form strings are logged with Debug
  escaping. When neither XDG nor an absolute `HOME` is available the config falls back to the
  shared system temp directory — a known low-risk edge case to revisit before M8 packaging.
- **Commands off the main thread.** All six commands are declared `#[tauri::command(async)]`;
  `get_app_info` performs file I/O and the monitoring commands take shared locks and may run a
  `sysinfo` refresh (e.g. first `get_processes` call or `refresh_disks`).
- **Secrets** are never stored or sent to the frontend.

---

## 8. Planned modules and integration points

| Milestone | New backend modules | New frontend pieces | Persistence |
| --- | --- | --- | --- |
| M2 ✅ | `monitoring/{cpu,memory,processes,disk}.rs` + `monitoring/mod.rs` (Monitor cache, 1 Hz sampler, Tauri event emit) | CPU, Memory, Storage, Processes pages; Recharts history; live Overview tiles | in-memory only (120-sample ring, 2 s process cache) |
| M3 | `networking/{interfaces,traffic}.rs` (rtnetlink, `/proc/net/dev`) | Network pages | none yet |
| M4 | `diagnostics/{ping,dns,tcp,http,traceroute}.rs` (Hickory DNS, Tokio, reqwest, tracepath) | Diagnostic panels with validation & cancellation | none yet |
| M5 | `networking/{connections,routing,network_state}.rs`, `security` (ss fallback, netlink sock_diag, nftables, NetworkManager D-Bus — read-only) | Connections, Routing, Listening Ports, Firewall pages | none yet |
| M6 | `database` (SQLx + migrations), `alerts`, `config` persistence | History charts, Alerts, Settings | SQLite in `data_dir` |
| M7 | `monitoring/sensors.rs` (hwmon, optional lm-sensors), performance tuning | Sensors page, temperature card | — |
| M8 | packaging config, docs | — | — |

Scheduling implemented in M2:

- One Tokio task on Tauri's async runtime samples every second (missed ticks skipped, not
  replayed in bursts), refreshes disks every 10th tick, and emits the `system-metrics` Tauri
  event; the frontend subscribes once at app level. Process inspection is pull-based with a 2 s
  backend cache and 2 s frontend polling only while the Processes page is mounted.
- The process CPU/memory/details refresh uses `sysinfo`'s process refresh kind with CPU, memory
  and no task lists; parent PID/name are resolved from the same process map after collection.

Architectural notes for later milestones:

- Historical writers batch writes and respect configurable intervals/retention (never
  high-frequency process snapshots by default).
- SQLite access will be async (SQLx) and errors will degrade to “history unavailable” without
  crashing the app.
- `Recharts` and `tokio` (`time` feature) became direct dependencies in M2. `reqwest`,
  `rtnetlink`, `hickory-resolver` and SQLx remain undeclared as **direct** dependencies until the
  modules that use them are implemented (some, like `reqwest`, already appear in `Cargo.lock` as
  transitive dependencies of Tauri).

---

## 9. Architectural decisions (M1)

| Decision | Rationale |
| --- | --- |
| Tauri CLI as an npm dev dependency | No global `cargo-tauri` installation required; version range aligned with the frontend toolchain and locked by `package-lock.json`. |
| Zustand for app/UI state | Small, unopinionated store; no provider boilerplate; easily testable with Vitest. |
| Client-side route switch instead of a router library | Navigation is a fixed sidebar; a typed `RouteId` union plus a switch avoids an extra dependency and keeps IPC state simple. |
| `tracing` + rolling file logs | Structured fields, low overhead, visible both in terminal and from a GUI-launched app. |
| Errors serialised as `{ code, message }` | Stable machine-readable codes for the UI, readable messages for users. |
| `ComingSoonPage` for future routes | The navigation is complete per spec, while unfinished modules stay honest about their status. |
| No metrics in M1 | Spec rule: no mock data as a substitute for real system metrics; collectors arrive in M2+. |

### M2 decisions

| Decision | Rationale |
| --- | --- |
| Shared `Arc<Monitor>` in `AppState` instead of a separate managed state type | Keeps one state handle for commands and the collector task; `Monitor` owns its internal locks and caches. |
| 1 Hz background sampler emitting `system-metrics` | Matches the specification’s CPU/memory interval, avoids frontend polling for live data, and keeps the command path cheap. |
| Disks refreshed every 10th tick; process list pull-based with 2 s TTL | Matches suggested cadences (disk 10 s, processes 2 s) and keeps idle CPU/I/O low; disk I/O counters also refresh only on disk ticks. |
| Disk I/O rates computed from per-refresh counter deltas | `sysinfo` exposes cumulative read/written bytes; rates need a time delta and previous snapshot stored in `Monitor`. |
| `.with_cpu().with_memory().without_tasks()` process refresh | Avoids enumerating threads and unused process fields; CPU and memory are the only per-process metrics required by the UI. |
| In-memory ring of 120 samples | Bounded memory use; frontend draws a 2-minute history and preloads existing samples on reconnect/reload without needing SQLite (M6). |
| `HistoryChart` wraps Recharts with a text summary | Keeps accessible fallback text for screen readers even though SVG charts are inherently visual. |
| Per-core CPU read uses `sysinfo` `cpus()`; cached memory parsed from `/proc/meminfo` | `sysinfo` covers most fields; parsing `Cached` directly fills the “where available” cache metric on Linux. |

---

## 10. Testing strategy (current)

- **Rust unit tests** (`cargo test`, 31 tests): XDG path resolution, `/proc/uptime` parsing,
  os-release parsing, live Linux reader smoke test, log-file layer output, private `0700` log
  directory creation, clean failure when the log directory cannot be created, error
  serialisation (including `monitoring_error`), camelCase serialisation, state metadata, and
  monitoring tests: CPU/memory/disk/process collection sanity, `/proc/meminfo` cache parsing,
  percentage zero-total handling, disk rate conversion, process state labels and parent metadata,
  history ring capacity/deduplication, and `Monitor` sampling + process cache behaviour on live
  Linux interfaces.
- **Frontend Vitest** (`npm test`, 10 files / 85 tests): uptime and timestamp formatting, health
  labels, system formatting (bytes, rates, percent, frequency, tones, process filter/sort ties,
  disk aggregation), navigation model integrity (20 routes, spec-matching sidebar order, unique
  sections), error normalisation, the IPC wrapper (all six command names, payloads, error
  wrapping), Zustand bootstrap and system-store behaviour (history trim/dedupe, feed lifecycle,
  process polling guards, disk refresh), chart summaries, DOM-rendered shell + monitoring pages
  (jsdom + React `act`) covering live Overview updates/events, CPU/Memory/Storage/Processes
  rendering, sorting/filtering, manual refresh, polling, loading/error/retry flows, degraded/
  unhealthy health, window title/focus, and every unavailable route’s milestone placeholder.
- **Manual/integration** (M1–M2): debug binary built with `npm run tauri build -- --debug
  --no-bundle` and launched on a live Hyprland Wayland session — window opens as `SysWatch` and
  the frontend invokes `get_app_info` under the production CSP. M2 smoke test verifies real
  monitoring IPC and the first emitted sample in the debug log (see `progress.md` for the
  captured evidence and timestamp). A pixel screenshot could not be captured (`grim` hangs on
  this Hyprland session), so visual QA is tracked as a manual follow-up in `progress.md`.
  Bundled release builds remain part of Milestone 8.
