# SysWatch Architecture

Status: **Milestone 1 — Desktop Foundation** (v0.1.0)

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
│    Sidebar / TopBar / Overview / About / ComingSoon                       │
│    Zustand store ── services/backend.ts ── @tauri-apps/api invoke         │
│                                   │                                       │
│                          Tauri IPC (commands only)                        │
│                                   │                                       │
│  Rust core (src-tauri/src)        ▼                                       │
│    lib.rs        builder, setup hook, manage(AppState), command registry  │
│    commands/     get_app_info, get_health                                 │
│    services/     AppState, tracing logging, Linux system info readers    │
│    config/       AppConfig (XDG paths, log filter)                        │
│    models/       AppInfo, HealthStatus, HealthLevel                       │
│    errors/       AppError (typed, JSON-serialisable)                      │
│                                   │                                       │
│                                   ▼                                       │
│              Linux interfaces: /proc, /etc/os-release                     │
└───────────────────────────────────────────────────────────────────────────┘
```

Future engines (system monitoring, networking, diagnostics, persistence) plug in as new modules
behind the same IPC and state infrastructure; see §8.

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
4. `AppState::new(config, logging_guard)` captures `Instant`/Unix start time and keeps the logging
   `WorkerGuard` alive for the lifetime of the process.
5. The Tauri builder registers the managed state, the command handler and a setup hook that
   creates the data directory (non-fatal on failure).
6. The frontend mounts, calls `bootstrap()` once, which invokes `get_app_info` and `get_health`
   in parallel. Results populate the Zustand store; failures render an error banner with retry.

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
| `config` | Runtime configuration and XDG path resolution | `AppConfig`, `APP_NAME` |
| `errors` | Typed errors serialised for the frontend | `AppError`, `AppResult<T>` |
| `models` | Contract types shared with TypeScript | `AppInfo`, `HealthStatus`, `HealthLevel` |
| `services::state` | Managed application state | `AppState` |
| `services::logging` | `tracing` configuration and file guard | `LoggingGuard`, `init()` |
| `services::system_info` | Read-only Linux information readers | `uptime_seconds`, `hostname`, `kernel_version`, `operating_system` |

Design rules applied:

- Commands stay thin; Linux access lives in `services` and returns typed errors.
- Every reading degrades gracefully: hostname, kernel and OS name fall back to safe defaults;
  uptime is the only value that propagates a typed error (it is essential to the Overview card).
- Modules without a concrete implementation are **not** created yet (no empty `monitoring/`,
  `networking/`, `diagnostics/`, `database/` directories). They are introduced in the milestone
  that implements them.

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
    _logging_guard: Mutex<Option<LoggingGuard>>, // owns the non-blocking writer
}
```

`AppConfig` is consumed at startup; persisted runtime settings (including the log directory shown
to the frontend) arrive with the Milestone 6 settings store.

`AppState` is `Send + Sync` (the non-`Sync` worker guard is wrapped in a `Mutex`) and is injected
into commands via `tauri::State<'_, AppState>`. Later milestones will add metric caches, the
database pool and the scheduler handle to this struct or to sibling state types.

---

## 6. Frontend architecture

```text
src/
├── app/
│   ├── navigation.ts     # RouteId union, NAVIGATION tree, lookup index, milestone metadata
│   └── styles.css        # Tailwind v4 entry + dark base theme
├── components/common/    # Logo, Sidebar, TopBar, StatusPill, Card, PageGuard, PageSkeleton, ErrorBanner, ErrorBoundary
├── hooks/useNow.ts       # 1 Hz ticker used for live uptime display
├── pages/                # OverviewPage, AboutPage, ComingSoonPage
├── services/
│   ├── backend.ts        # typed invoke wrappers
│   └── errors.ts         # BackendError + normalisation (no Tauri import → unit-testable)
├── stores/useAppStore.ts # Zustand store: route, bootstrap status, BackendError, AppInfo, HealthStatus
├── types/app.ts          # shared TS types mirroring Rust models
├── utils/
│   ├── format.ts         # uptime and timestamp formatting
│   └── health.ts         # shared health level labels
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
  locally from `fetchedAt`. The dashboard metric slots for unimplemented collectors explicitly
  render `—` with a milestone badge and the text “not yet collected”.
- Unimplemented routes render `ComingSoonPage`, which names the milestone that will deliver them;
  unknown routes show a “Page not found” fallback with a link back to Overview.

### Navigation model

`src/app/navigation.ts` is the single definition of the sidebar, route ids and milestone metadata.
Adding a page in a future milestone means flipping `available` to `true` and adding a case in
`RouteView` (`src/App.tsx`). Planned routes:

| Section | Routes | Milestone |
| --- | --- | --- |
| Overview | `overview` | M1 (available) |
| System | `system.cpu`, `system.memory`, `system.storage`, `system.processes` | M2 |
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

- **Unprivileged by default.** The app never requests root. Only world-readable `/proc` and
  `/etc/os-release` files are read in M1.
- **Minimal capabilities.** `src-tauri/capabilities/default.json` grants only `core:default` to
  the `main` window. No shell, filesystem, HTTP or plugin permissions exist.
- **Command allowlist.** Only `get_app_info` and `get_health` are registered in
  `tauri::generate_handler!`. Future commands taking user input (hostnames, ports, paths) will
  validate input in Rust before use, and external utilities will be executed via an explicit
  allowlist with `std::process::Command`, never through a shell.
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
- **Commands off the main thread.** `get_app_info` is declared `#[tauri::command(async)]` because
  it performs file I/O.
- **Secrets** are never stored or sent to the frontend.

---

## 8. Planned modules and integration points

| Milestone | New backend modules | New frontend pieces | Persistence |
| --- | --- | --- | --- |
| M2 | `monitoring/{cpu,memory,processes,disk}.rs`, `events` dispatcher, scheduler | System pages, Recharts history, dashboard metric cards | none yet |
| M3 | `networking/{interfaces,traffic}.rs` (rtnetlink, `/proc/net/dev`) | Network pages | none yet |
| M4 | `diagnostics/{ping,dns,tcp,http,traceroute}.rs` (Hickory DNS, Tokio, reqwest, tracepath) | Diagnostic panels with validation & cancellation | none yet |
| M5 | `networking/{connections,routing,network_state}.rs`, `security` (ss fallback, netlink sock_diag, nftables, NetworkManager D-Bus — read-only) | Connections, Routing, Listening Ports, Firewall pages | none yet |
| M6 | `database` (SQLx + migrations), `alerts`, `config` persistence | History charts, Alerts, Settings | SQLite in `data_dir` |
| M7 | `monitoring/sensors.rs` (hwmon, optional lm-sensors), performance tuning | Sensors page, temperature card | — |
| M8 | packaging config, docs | — | — |

Architectural notes for later milestones:

- Background collectors will run on Tokio tasks, publish through a bounded channel to an event
  dispatcher, and update in-memory snapshots; the frontend will subscribe to Tauri events rather
  than poll aggressively.
- Historical writers batch writes and respect configurable intervals/retention (never
  high-frequency process snapshots by default).
- SQLite access will be async (SQLx) and errors will degrade to “history unavailable” without
  crashing the app.
- `Recharts`, `reqwest`, `rtnetlink`, `hickory-resolver` and SQLx are intentionally not declared
  as **direct** dependencies until the modules that use them are implemented (some, like `reqwest`,
  already appear in `Cargo.lock` as transitive dependencies of Tauri).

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

---

## 10. Testing strategy (current)

- **Rust unit tests** (`cargo test`, 17 tests): XDG path resolution, `/proc/uptime` parsing,
  os-release parsing, live Linux reader smoke test, log-file layer output, private `0700` log
  directory creation, clean failure when the log directory cannot be created, error
  serialisation, camelCase serialisation, state metadata.
- **Frontend Vitest** (`npm test`, 6 files / 46 tests): uptime and timestamp formatting, health
  labels, navigation model integrity (20 routes, spec-matching sidebar order, unique sections),
  error normalisation, the IPC wrapper (command names, payloads, error wrapping), Zustand
  bootstrap success/error/stale-data-clearing/retry/in-flight behaviour, and DOM-rendered shell
  tests (jsdom + React `act`) covering first-paint loading, the Overview and About pages, sidebar
  navigation, every unavailable route’s milestone placeholder, degraded/unhealthy health, the
  error/retry flows, window title/focus updates and `logDirectory: null`.
- **Manual/integration** (M1): debug binary built with `npm run tauri build -- --debug
  --no-bundle` and launched on a live Hyprland Wayland session — window opened as `SysWatch`,
  the frontend invoked `get_app_info` under the production CSP (verified in the debug log), and
  the daily log file was written under `~/.local/state/syswatch/logs`. A pixel screenshot could
  not be captured (`grim` hangs on this Hyprland session), so visual QA is tracked as a manual
  follow-up in `progress.md`. Bundled release builds remain part of Milestone 8.
