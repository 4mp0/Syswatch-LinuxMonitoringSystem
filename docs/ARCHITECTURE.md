# SysWatch Architecture

Status: **M1–M7 feature implementations are present. M8 packaging and release validation are partially
complete. The pacman build and staging/launcher smoke, including a visual check at 671x756 after the
window minimum-width adjustment, passed; other release gates remain open.**
The current verification result and open work are tracked in [`../progress.md`](../progress.md).

SysWatch is a Linux desktop modular monolith: one Tauri 2 process hosts a Rust backend and a
React/TypeScript WebView. Rust reads Linux interfaces and provides commands/events through Tauri
IPC. There is no separate backend server or privileged helper. SQLite is local persistence.

---

## 1. Process overview

```text
┌──────────────────────────── SysWatch process ────────────────────────────┐
│ WebView (React + TypeScript)                                              │
│  Overview, System, Network, Diagnostics, Security, Analytics, Settings    │
│  RAM Guardian (background memory watchdog + opt-in TTS warnings)         │
│  Zustand stores / page state ── typed services ── Tauri invoke + events   │
│                                      │                                    │
│ Tauri IPC (commands; system-metrics, network-metrics, guardian-status)    │
│                                      ▼                                    │
│ Rust core (src-tauri/src)                                                 │
│  commands/  monitoring/  networking/  diagnostics/  security/             │
│  guardian/ (memory watchdog, culprit detection, TTS, guarded SIGTERM)     │
│  database/ (SQLx + SQLite)  config/  services/  models/  errors/          │
│  embedded terminal command (explicit user-submitted shell command)        │
│                                      │                                    │
│ Linux: /proc, /sys, getifaddrs, and optional external utilities           │
└──────────────────────────────────────────────────────────────────────────┘
```

All 21 sidebar destinations have implementations in the current frontend. The backend has separate
system and network samplers plus a background RAM Guardian task; diagnostics,
socket/routing/firewall inspection, sensors, guardian settings/stop actions, analytics, settings,
update checking, and terminal execution are invoked on demand or from their associated page. See
[`src/app/navigation.ts`](../src/app/navigation.ts) for route availability.

## 2. Startup and background work

1. `main()` calls `syswatch_lib::run()`. `AppConfig::load()` resolves XDG state/data paths and the
   environment log filter. Logs go to `$XDG_STATE_HOME/syswatch/logs` or
   `~/.local/state/syswatch/logs`; application data goes to `$XDG_DATA_HOME/syswatch` or
   `~/.local/share/syswatch`. Relative XDG paths are ignored; without an absolute `HOME`, the
   system temporary directory is the fallback.
2. Logging initializes a stdout layer and daily rolling file logs (14-file retention; private
   log-directory permissions on Unix). A file-log setup failure is non-fatal.
3. Tauri manages `AppState`, which owns shared system/network monitors, an optional SQLite pool,
   startup metadata, and the logging guard.
4. The setup hook initializes SQLite, loads valid saved analytics settings and valid saved RAM
   Guardian settings before starting the collectors. A SQLite startup failure is logged;
   database-backed commands are unavailable until a pool is installed.
5. The system collector warms up CPU usage, samples CPU/memory at the saved 1/2/5/10 second cadence,
   refreshes disk data about every ten seconds, persists CPU/memory history when the database is
   ready, evaluates CPU/memory thresholds, and emits `system-metrics`. Its lightweight scheduler
   checks for settings changes once per second.
6. The RAM Guardian task ticks every two seconds, reads the monitor's cached memory metrics, and
   refreshes process culprits plus listening ports about every ten seconds (or immediately after a
   settings save/stop request). It evaluates warning/critical severity using its own persisted
   thresholds, speaks transitions/cooldown reminders when TTS is enabled, stores the latest status,
   and emits `guardian-status`.
7. The network collector warms up counters, samples interfaces and traffic every second, retains a
   bounded two-minute in-memory traffic history, and emits `network-metrics`.
8. The setup hook builds the system tray with **Show SysWatch** and **Quit SysWatch** menu items;
   left-clicking the tray icon also restores the main window where supported. When tray creation
   succeeds, closing the main window is intercepted and hides it instead of exiting, so collectors
   and the RAM Guardian keep running. **Quit SysWatch** calls `app.exit(0)` and terminates the app
   and background tasks. If tray creation fails, close events are not intercepted and the window
   exits normally.
9. At app mount the frontend bootstraps app metadata/health and subscribes to both metric feeds.
   The process page requests process data on demand; the backend caches it for two seconds. The RAM
   Guardian page fetches initial status and listens for `guardian-status`.

## 3. Backend modules

| Module | Responsibility |
| --- | --- |
| `commands::app`, `commands::system` | App metadata/health, system snapshots/history, processes, disks, sensors |
| `monitoring::{cpu,memory,disk,processes}` | `sysinfo` collection and system monitor state |
| `monitoring::sensors` | Temperature inputs, labels, and optional high/critical thresholds under `/sys/class/hwmon` |
| `networking::interfaces` | Interface metadata from `/sys/class/net` and addresses from `if_addrs` |
| `networking::traffic` | `/proc/net/dev` counters, rates, and reset/invalid-interval handling |
| `networking::connections` | TCP/UDP sockets and listening-port data via `ss`; process fields are available only when reported/accessible |
| `networking::routing` | Route parsing from `ip route` (IPv4 command only) |
| `diagnostics` | Ping, Hickory DNS, Tokio TCP, Reqwest HTTP, and `tracepath` wrappers |
| `security::firewall` | Read-only `nft list ruleset` status inspection; rules may be inaccessible to an unprivileged user |
| `database::{metrics,alerts,settings}` | SQLite history, alert rows/acknowledgement, and serialized app settings |
| `commands::analytics` | Validates analytics settings and serves persisted history and alerts |
| `guardian::{mod,culprits,tts}` | Background memory watchdog, heuristic culprit classification/port mapping, TTS engine resolution/invocation, and re-verified SIGTERM stop action |
| `commands::guardian` | Guardian status/settings IPC, voice preview, and guarded culprit stop |
| `commands::terminal` | Executes a user-entered command with `sh -c`; detects an OpenCode process via `pgrep` |
| `services::update` | Queries the private GitHub repository's latest-release API without authentication; failures report no update. No frontend caller is currently connected, so this is not end-to-end update-check evidence |
| `config`, `errors`, `models`, `services::state` | Runtime paths, serializable errors/contracts, shared state |

## 4. Sampling and persistence

### Live collectors

- System CPU and memory are sampled at the validated saved interval (1, 2, 5, or 10 seconds).
  CPU frequency and disk snapshots refresh about every ten seconds, independent of that interval;
  disk I/O rates are calculated from cumulative-counter deltas. Process inspection is demand-driven
  with a two-second cache. System CPU/memory in-memory history is bounded to 120 points per series.
- Network interface/counter snapshots and aggregate throughput are sampled every second. Rates use
  `/proc/net/dev` byte-counter deltas; counter decreases and intervals shorter than 50 ms produce
  zero rates. The in-memory upload/download history is also capped at 120 points.
- Sensors are read on request, not by a periodic sampler. The current reader reports temperature
  inputs and available high/critical thresholds. It does not collect fan-speed readings.

### SQLite data

The database is `syswatch.db` under the application data directory. Initialization enables WAL,
creates the data directory with mode `0700` and the database file with mode `0600` on Unix, and
creates these tables:

| Table | Stored fields / purpose |
| --- | --- |
| `metrics_history` | `timestamp_ms` primary key, `cpu_percent`, `memory_percent`; one row per successful one-second sample once SQLite is ready |
| `alerts` | ID, title, severity, message, timestamp, acknowledgement flag |
| `app_settings` | Key/value rows; analytics settings are JSON under `analytics.settings` and RAM Guardian settings under `guardian.settings` |

This is the implemented schema. It does not currently store disk, network, process, or sensor
history, and it differs from the broader proposed schema in [`SPECIFICATION.md`](../SPECIFICATION.md).
Database failures are logged and do not stop the live samplers; the analytics interface can report
history or command errors.

Metric and alert retention is configurable from 1 to 365 days (default seven days). The collector
deletes old metric and alert rows hourly. Historical queries accept a range of 1 hour through 30 days; the Alerts
page requests 24 hours. Results are grouped into time buckets and averaged, with a target maximum
of approximately 600 chart buckets per requested range and a minimum bucket width of one second.

### Threshold alerts and settings

Defaults are CPU warning/critical 80%/95%, memory warning/critical 85%/95%, seven-day retention,
one-second collection interval, and `info` log level. Saved settings are validated in Rust; the
collection interval can be 1, 2, 5, or 10 seconds, and warning thresholds must be lower than
critical thresholds.

The collector currently evaluates only CPU and memory. It records an alert when a metric enters a
warning/critical state or changes severity; repeated samples at the same severity are suppressed
until the metric falls below warning. The severity state is updated only after the alert insert
succeeds, so transient database failures are retried on later samples. Deduplication state resets when
the application restarts. Alerts can be acknowledged and the acknowledgement is persisted. Old alert
rows are deleted hourly using the same configured retention period as metric history.

The saved collection interval controls CPU/memory sampling at 1, 2, 5, or 10 seconds. The
independent network sampler remains at one second, and disk details refresh about every ten seconds
regardless of the system cadence. Metrics and alert retention cleanup runs hourly regardless of the
selected cadence. Saving log level reloads the active tracing filter without restarting the logger.

### RAM Guardian and voice warnings

RAM Guardian settings are separate from analytics settings and are validated in Rust: `enabled`
(default true), `ttsEnabled` (default false), `warningPercent` (default 85, 1–99),
`criticalPercent` (default 95, 1–100), `cooldownSecs` (default 300, 10–86400 whole seconds), and
`voiceCommand` (empty for auto-detection, at most 200 characters with no NUL/newlines). Warning must
be lower than critical. The guardian evaluates cached memory metrics every two seconds; it does not
write duplicate persisted alerts.

TTS resolves a custom command first, or scans `PATH` for `spd-say`, `espeak-ng`, `espeak`, then
`festival`. Auto-detected `espeak-ng`/`espeak` use clear built-in defaults (`-v en-us -s 140 -p 42
-P 45 -g 4 -a 160`: slower rate, lower pitch, word gaps, boosted amplitude). Custom commands are
tokenized into argv without a shell; a `{text}` placeholder is replaced with the warning text,
otherwise the text is appended as the final argument. Spoken warnings fire on entering
warning/critical or when severity changes, then repeat no more frequent than the cooldown while
elevated; recovery or disabling TTS resets the dedup state. Speech failures are stored in
`lastError` without stopping the collectors. A 45-second speech timeout kills a hung engine.

Culprits are classified heuristically from process names (sysinfo exposes names rather than command
lines) into dev-server, database, container, AI-runtime, and web-server categories, sorted by memory
use, limited to 12 entries in status, and annotated with listening ports from `ss` plus whether the
process is user-owned and stoppable. The stop command re-reads `/proc/<pid>/comm` and
`/proc/<pid>/status`: it refuses PID ≤ 1, SysWatch's PID, its parent PID, non-recognized names, name
mismatches, and other users' processes, then sends `SIGTERM` with `libc::kill`. It never performs
automatic termination.

## 5. IPC surface

Commands are registered in `src-tauri/src/lib.rs`; frontend wrappers live in
[`src/services/backend.ts`](../src/services/backend.ts). The current command groups are:

- App/system: `get_app_info`, `get_health`, `get_system_metrics`, `get_metrics_history`,
  `get_processes`, `refresh_disks`, `get_sensors`.
- Network: `get_network_metrics`, `get_network_history`.
- Diagnostics: `ping_target`, `dns_lookup`, `tcp_test`, `http_check`, `tracepath_target`.
- Connection/security: `list_connections`, `list_listening_ports`, `list_routing_table`,
  `firewall_status`.
- Analytics/settings: `get_alerts`, `get_analytics_history`, `acknowledge_alert_command`,
  `get_analytics_settings`, `save_analytics_settings`.
- RAM Guardian: `get_guardian_status`, `get_guardian_settings`, `save_guardian_settings`,
  `preview_guardian_voice`, `stop_guardian_culprit`.
- Other: `execute_terminal_command`, `is_opencode_running`, `check_for_updates`.

The `system-metrics` event publishes at the selected system cadence; `network-metrics` remains at
one second; `guardian-status` publishes after each guardian evaluation (about every two seconds)
and whenever settings/stop actions trigger a refresh. The separate analytics history API returns
persisted CPU/memory data in grouped buckets; it is not the same as the 120-point in-memory live
chart history.

## 6. Frontend structure and state flow

- `src/app/navigation.ts` is the route/sidebar definition (21 available routes). Route pages are lazy-loaded with `React.lazy`/`Suspense`; charts are therefore deferred to route chunks rather than part of the initial entry.
- `src/pages/system/` contains CPU, Memory, Storage, Processes, Sensors, and RAM Guardian pages.
- `src/pages/network/` contains Interfaces, Traffic, Connections, and Routing pages.
- `src/pages/diagnostics/` contains Ping, DNS, TCP, HTTP, and Tracepath pages.
- `src/pages/security/` contains Listening Ports and Firewall; `src/pages/analytics/` contains
  Alerts and persisted history; `SettingsPage.tsx` provides stored analytics preferences plus the
  separate RAM Guardian/TTS settings form.
- `src/hooks/` and `src/stores/` manage the live feeds (including `useGuardianStatus` and the
  `guardian-status` listener) and app/system/network state; typed IPC wrappers and error
  normalization live in `src/services/`.
- `HistoryChart` presents the short in-memory CPU/memory series; `AnalyticsHistoryChart` presents
  the downsampled persisted history. Both include textual summaries for assistive technology.
- The embedded terminal is a drawer toggled from the TopBar. It submits a command, displays captured
  output, and polls whether an `opencode` process exists while open.

## 7. Security and operational boundaries

- The app does not request root for ordinary monitoring. `/proc`, `/sys`, interface addresses, and
  system commands are read/queried as the current user. Some socket process details or nftables
  rules may be unavailable without suitable permissions; the UI cannot elevate privileges.
- The default Tauri capability grants `core:default`; no shell/filesystem/plugin capability is
  granted. This does **not** make the terminal drawer a restricted shell: its custom Rust IPC
  command passes the user's submitted string to `sh -c` as the application user's account. Users
  should treat it as arbitrary local command execution and only submit commands they trust.
- Terminal execution waits with a 30-second async timeout. Neither that timeout nor the drawer's
  Interrupt action sends a signal to terminate the operating-system child process: the UI interrupt
  stops waiting for and displaying the result, while the blocking child may continue until it exits.
- Diagnostics and system commands use explicit Rust command implementations; user-provided
  diagnostic targets still cause outbound network activity. Firewall inspection is read-only and
  no firewall/network configuration changes are implemented.
- RAM Guardian is the narrow user-initiated process-control exception. It never auto-kills.
  Speech commands run directly without a shell; the stop action only sends SIGTERM after verifying
  PID protections, current `/proc/<pid>/comm` name, recognized server/database classification, and
  matching current-user ownership. No packet capture, intrusion detection/prevention, automatic
  firewall modification, or NetworkManager D-Bus configuration support is implemented.
- Production CSP is defined in `src-tauri/tauri.conf.json`; there is a separate development CSP
  for the local Vite server.

## 8. Packaging and release state

`tauri.conf.json` enables bundling for `targets: "all"`, sets a Utility category and descriptions,
and configures the window minimum width to 640 (reduced from 960 following UX review). After that
configuration change, `npm run tauri build -- --bundles pacman` succeeded and produced
`SysWatch_0.1.0_x86_64.tar.gz` (4.23 MiB). `makepkg --force --noconfirm` produced the same
`sys-watch-bin-0.1.0-1-x86_64.pkg.tar.zst` (4.07 MiB compressed / 9.24 MiB installed), with homepage
`https://github.com/4mp0/LinuxMonitoringSystem`, dependencies `webkit2gtk-4.1` and `gtk3`, and license
`unknown`; `desktop-file-validate` passed. No license has been chosen.

The package was extracted under `/tmp` staging and its desktop entry/icons were copied into a user-local
XDG data directory. `gtk-launch SysWatch` launched the packaged binary as the current user. Startup and
isolated XDG SQLite initialization were observed, with log and data directory modes `0700` and DB mode
`0600`.
This was not a system-wide installation or uninstallation test.

On Hyprland, two staged package windows were reported at 671x756. The screenshot
`/tmp/opencode/syswatch-pkg-qa-640/tiled-671.png` shows the icon-collapsed sidebar and
Overview cards fitting without horizontal clipping after the 640 minimum-width change. This confirms
only the tested 671x756 package case, not all display sizes. Previously passed smoke checks included
CPU keyboard navigation with visible title focus and terminal Ctrl+grave/Escape plus safe
stdout/stderr rendering. The Processes table has a UX follow-up: at 671px its horizontal-scroll hint
is hidden at `sm`, while the table minimum width is 780px. Manual Processes/Storage refresh and
terminal timeout behavior remain unverified.

Debian/AppImage/RPM targets have not been built; `dpkg-deb`, `patchelf`, and other target-specific
tools are unavailable in the current environment. No package is installed system-wide, and no GitHub
release exists. These facts are release-validation evidence, not a claim that M8 is complete.

## 9. Verification

Run `npm run check` for typecheck, frontend tests, Rust formatting, Clippy, and Rust tests. The
latest source checks after adding RAM Guardian are green: 99 Vitest tests across 12 files, 74 Rust
tests, typecheck clean, Rust fmt clean, and strict Clippy clean. The latest frontend build
transformed 2,891 modules; the initial entry is 278.82 kB (86.55 kB gzip), and charts are deferred
to a 411.01 kB / 115.65 kB gzip lazy route chunk. Existing package/staging evidence predates RAM
Guardian and has not been re-run on a package containing it.

A pacman staging/launcher smoke test was also performed after changing the window minimum width to
640 (before RAM Guardian was added). At 671x756 on Hyprland, it verified startup, XDG SQLite initialization and file modes, `Ctrl+grave`
terminal opening, Escape closing, safe stdout/stderr rendering, keyboard navigation to CPU with visible
title focus, and live CPU data. Two staged package windows were reported at 671x756; the recaptured
screenshot shows no horizontal clipping on Overview in this specific package/display case. It does not
establish behavior at every size. No system-wide install/uninstall or release publication was verified.
Processes/Storage refresh and terminal timeout behavior remain manual QA gaps. The Processes
horizontal-scroll hint is also hidden at `sm` for a 780px-minimum-width table at the tested width.

Implementation verification must be distinguished from packaging and release validation. The latest
check and package smoke evidence are recorded in [`progress.md`](../progress.md); they do not establish
that all targets build, all manual QA passes, or that a GitHub release/update flow works.
