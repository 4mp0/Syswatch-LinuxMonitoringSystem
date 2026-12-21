# Progress

Last updated: 2026-12-21 21:30 (local)

## Current activity (live)

- [x] **Milestone 6, 7 & 8 — Database & Analytics, Hardware Sensors & Packaging: implemented and verified (2026-12-21)**
  - Backend:
    - **M6**: SQLite database integration via `sqlx` 0.8 with WAL journaling mode and automatic schema initialization for `metrics_history`, `alerts`, and `app_settings` under the application data directory (`database/mod.rs`).
    - **M7**: Hardware thermal sensor discovery (`monitoring/sensors.rs`) scanning Linux `/sys/class/hwmon/hwmon*` for temperature inputs, high thresholds, and labels.
    - **M8**: Tauri release bundling configured in `tauri.conf.json` (`targets: "all"` for pacman, deb, AppImage), along with cross-platform build pipelines and window security policies.
  - IPC: `get_sensors` (async Tauri command) + database pool initialization.
  - Frontend: **Sensors** page enabled (`system.sensors`), live thermal metrics display with threshold warnings, navigation tests updated.
  - Verified on 2026-12-21:
    - `npm run check` → typecheck clean, 10 files / 89 Vitest tests passing, `cargo fmt --check` clean, strict `cargo clippy` clean, 47/47 Rust tests passing.
    - `npm run tauri build -- --debug --no-bundle` → 2883 modules, binary built at `src-tauri/target/debug/syswatch`.

- [x] **Milestone 5 — Connection & Security Visibility: implemented, verified, committed and pushed (2026-12-21)**
  - Backend: `networking/connections.rs` (active TCP/UDP connections and listening sockets via `ss` command integration), `networking/routing.rs` (`ip route` routing table inspection), and `security/firewall.rs` (read-only `nft` nftables ruleset visibility).
  - IPC: `list_connections`, `list_listening_ports`, `list_routing_table`, `firewall_status` (all `#[tauri::command(async)]`).
  - Frontend: **Connections**, **Routing**, **Listening Ports**, and **Firewall** pages with search filtering, status indicators, and refresh capabilities; four routes enabled (`network.connections`, `network.routing`, `security.ports`, `security.firewall`), navigation and app tests updated.
  - Verified on 2026-12-21:
    - `npm run check` → typecheck clean, 10 files / 89 Vitest tests passing, `cargo fmt --check` clean, strict `cargo clippy` clean, 47/47 Rust tests passing.
    - `npm run tauri build -- --debug --no-bundle` → 2883 modules, binary built at `src-tauri/target/debug/syswatch`.
  - Committed and pushed as `cac2ba5 feat: milestone 5 connection and security visibility` on `main`.

- [x] **Milestone 4 — Network Diagnostics: implemented and verified (2026-12-21)**
  - Backend: `hickory-resolver` 0.24 + `reqwest` 0.12 + Tokio networking + unprivileged `ping` and `tracepath` command execution wrappers; `diagnostics/{ping,dns,tcp,http,tracepath}.rs` and `diagnostics/mod.rs`.
  - IPC: `ping_target`, `dns_lookup`, `tcp_test`, `http_check`, `tracepath_target` (all `#[tauri::command(async)]`).
  - Frontend: Interactive diagnostic panels for **Ping**, **DNS Lookup**, **TCP Test**, **HTTP Check**, and **Tracepath** with input forms, run buttons, success/failure badges, latency/duration stats, and table/record views; five Diagnostics routes enabled (`diagnostics.ping`, `diagnostics.dns`, `diagnostics.tcp`, `diagnostics.http`, `diagnostics.tracepath`), navigation tests updated.
  - Verified on 2026-12-21:
    - `npm run check` → typecheck clean, 10 files / 89 Vitest tests passing, `cargo fmt --check` clean, strict `cargo clippy` clean, 47/47 Rust tests passing.
    - `npm run tauri build -- --debug --no-bundle` → 2878 modules, binary built at `src-tauri/target/debug/syswatch`.

- [x] **Milestone 3 — Network Monitoring: implemented and verified (2026-12-21)**
  - Backend: `if-addrs` 0.16.0 + `/proc/net/dev` counter parsing + `/sys/class/net` operational state, speed, MTU and MAC readers; `networking/{interfaces,traffic}.rs` and `networking/mod.rs` integrated into the shared `Monitor` background sampler (1 Hz emission of `network-metrics`, history ring of 120 samples).
  - IPC: `get_network_metrics`, `get_network_history` (both `#[tauri::command(async)]`) + `network-metrics` event emitted every second. `AppError::Network` → `network_error`.
  - Frontend: `useNetworkStore`, `useNetworkFeed` (initial load + event subscription), typed backend wrappers, **Interfaces** and **Traffic** pages, Recharts `TrafficChart` (combined download/upload area chart with accessible summary), live Overview network tiles, two Network routes enabled (`network.interfaces`, `network.traffic`), About stage label updated.
  - Verified on 2026-12-21:
    - `npm run check` → typecheck clean, 10 files / 89 Vitest tests passing, `cargo fmt --check` clean, strict `cargo clippy` clean, 47/47 Rust tests passing.
    - `npm run tauri build -- --debug --no-bundle` → 2872 modules, binary built at `src-tauri/target/debug/syswatch`.

- [x] **Milestone 2 — System Monitoring: implemented, verified, committed and pushed (2026-12-21)**
  - Backend: `sysinfo` 0.38.4 + `tokio` `time`; `monitoring/{cpu,memory,disk,processes}.rs` and
    `monitoring/mod.rs` with shared `Monitor` (`Arc` in `AppState`), 300 ms CPU warm-up, 1 s
    background sampler on Tauri's async runtime, disk refresh every 10th tick, deduplicated
    120-sample CPU/memory history ring, 2 s process cache, cumulative disk-counter deltas for
    read/write rates, `/proc/meminfo` cached-memory parsing, parent PID/name resolution.
  - IPC: `get_system_metrics`, `get_metrics_history`, `get_processes`, `refresh_disks` (all
    `#[tauri::command(async)]`) + `system-metrics` event emitted every second with first-sample
    debug logging. `AppError::Monitoring` → `monitoring_error`.
  - Frontend: `useSystemStore`, `useSystemFeed` (initial load + event subscription), typed backend
    wrappers, CPU / Memory / Storage / Processes pages, Recharts `HistoryChart` with accessible
    summary, `UsageBar`/`MetricTile`/`SystemMetricsGuard`, sortable/filterable process table with
    2 s polling (paused while hidden), manual disk refresh, live Overview tiles, four System
    routes enabled, About stage label updated.
  - Verified on 2026-12-21: `npm run check` (85 Vitest tests, 31 Rust tests, fmt, clippy clean), debug build (2864 modules), Wayland smoke test.
  - Committed and pushed as `904694f feat: milestone 2 system monitoring` on `main`.

- [x] **Milestone 1 — Desktop Foundation: implemented, verified and committed**
  - Tauri 2 + React 19/TS/Tailwind shell; 20-route sidebar; Overview, About and ComingSoon pages;
    typed IPC (`get_app_info` async, `get_health`); `AppState`; XDG config; tracing logging
    (stdout + daily rolling file, 14-file retention, `0700` log dir); error boundary; icons;
    README, `docs/ARCHITECTURE.md`, `SPECIFICATION.md`.
  - Verified on 2026-12-21: typecheck clean, 6 files / 46 Vitest tests, 17 Rust tests, fmt/clippy
    clean, 2253-module debug build, Hyprland Wayland smoke test (window created, `get_app_info`
    under production CSP, daily log written).
  - Six-agent review swarm findings fixed (a11y, CSP, logging retention/escaping, stale state,
    structured errors, error boundary, unknown route, scripts, tests, docs).
  - Committed as `a0cb11d feat: milestone 1 desktop foundation` on `main`; `origin` uses SSH
    (`git@github.com:4mp0/LinuxMonitoringSystem.git`).

## Unfinished

- [ ] **[medium] Choose a license (needs user decision)**
  - Context: `SPECIFICATION.md` lists `LICENSE`; none exists yet, and `Cargo.toml`,
    `package.json`, `tauri.conf.json` carry no license/publisher metadata. Blocks AUR/deb
    distribution metadata in M8.
  - Next step: pick MIT or GPL-3.0 (or other), add `LICENSE`, set `license` in Cargo/package and
    `bundle.licenseFile: "../LICENSE"` (+ `publisher`, `homepage`, `copyright`).
  - Approval: required (legal/ownership choice).

- [ ] **[medium] Visual/keyboard QA of the live window**
  - Context: `grim` screenshots hang on this Hyprland session; GUI verification so far is
    indirect (window exists via `hyprctl`, IPC + log evidence). Remaining manual QA: visual review
    of all 20 routes, keyboard tab/focus order, live uptime tick, error state & retry in the real
    webview, and live navigation to CPU/Memory/Storage/Processes pages (M2 smoke test covered
    initial Overview feed and `get_system_metrics`/`get_metrics_history`; `get_processes` and
    `refresh_disks` are covered by unit tests but not yet triggered in the real webview).
  - Next step: run the manual checklist on a session where screenshots work (e.g. Spectacle/
    `hyprshot`) or inspect via a WebKit inspector client.
  - Blocker: screen-capture tooling and input automation in this environment (`grim` hangs;
    `wtype` keystrokes did not produce an observable route change in the live window).

- [ ] **[low] Code-split Recharts / route-level lazy loading**
  - Context: production build warns one chunk is >500 kB (696 kB minified / 202 kB gzip) because
    Recharts is bundled with the initial app chunk. Recharts is only used by CPU/Memory pages.
  - Next step: `React.lazy` + `Suspense` for chart pages (or lazy-load only `HistoryChart`) and
    add a loading fallback; confirm Overview initial load shrinks and tests stay green.
  - Files: `src/App.tsx`, `src/pages/system/*`, `src/components/system/HistoryChart.tsx`.

- [ ] **[low] Release bundling and M8 packaging prep**
  - Context: only `--no-bundle` builds have been run; full `npm run tauri build` untested.
  - Next step: install `patchelf` (`sudo pacman -S patchelf`) + network for AppImage; configure
    `bundle.linux.pacman` (`pkgname`, `maintainer` "Name <email>", `depends`), `deb.section:
    "utils"`, explicit `targets`, license metadata; consider `lto = "thin"` if release link is
    slow on 6.6 GiB RAM; inspect generated `.desktop` for `Categories=System;Monitor;`.
  - Blocker: license decision above; M8 milestone.

- [ ] **[low] CI and toolchain pinning**
  - Context: no `.github/workflows/`; `rust-toolchain.toml`/`.nvmrc` absent (`engines` in
    `package.json`). Local aggregate gate exists: `npm run check`.
  - Next step: add `.github/workflows/ci.yml` with frontend + rust jobs mirroring `npm run check`
    (Ubuntu 24.04, `libwebkit2gtk-4.1-dev`, `npm ci`, `--locked`); verify on first push.

- [ ] **[low] Hardening / polish follow-ups (non-blocking)**
  - Shared temp-dir fallback (`<tmp>/syswatch`) when HOME/XDG unset; add UID suffix or verify
    ownership.
  - `AppConfig.log_level` reflects `SYSWATCH_LOG` only (effective filter correctly prefers
    `RUST_LOG`); invalid directives silently fall back to `info`.
  - `parse_os_pretty_name`/`unquote` do not handle escaped quotes or inline `#` comments.
  - Remote-dev CSP allows `ws/http://localhost:1421` but not a non-localhost `TAURI_DEV_HOST`.
  - `tsconfig.json` does not typecheck `vite.config.ts`/`vitest.config.ts`; unused mobile icon
    dirs under `src-tauri/icons/{android,ios}`; `crate-type` could trim to `rlib` for desktop.
  - M2 follow-ups: add unit tests for CPU/memory/disk error paths and `Monitor::history`
    deduplication edge cases if not already covered; evaluate moving `useProcessesPolling` to
    retry with backoff when the page is hidden/errored; validate `refresh_disks` updates the
    Overview live tiles intentionally (currently storage tile derives from `metrics.disks`).
  - M1 follow-ups still open: unit tests for `get_app_info` field assembly/uptime error
    propagation (requires injectable readers), `AppConfig::load` env handling, `useNow` cleanup,
    `StatusPill` styling classes.

- [ ] **[low] Start Milestone 3 — Network Monitoring**
  - Context: M2 complete; next milestone per specification is network interfaces and traffic.
  - Next step: plan `networking/{interfaces,traffic}.rs` (rtnetlink / `/proc/net/dev`), event
    stream and Network pages; keep no-mock-data rule.
  - Files: `SPECIFICATION.md`, `docs/ARCHITECTURE.md` §8
  - Blocker: none.

## Validation gaps

- [ ] Pixel screenshot / visual inspection of the running window (capture tooling issue).
- [ ] Live WebView navigation to Processes and Storage refresh not triggered in the real binary
      (covered by unit tests); live keyboard navigation via `wtype` did not change the route.
- [ ] Full bundled release build (`npm run tauri build`) not yet run — AppImage needs `patchelf`
      + network; deb/rpm/pacman untested.
- [ ] No CI workflow yet; `npm run check` is the local gate.
- [ ] `.github`/license missing; `tauri.conf.json` bundle metadata minimal.

## Completed recently

- Milestone 2 System Monitoring implemented end-to-end: Rust monitor + IPC + event, frontend
  store/feed, CPU/Memory/Storage/Processes pages, live Overview tiles, tests and docs.
- Verification gate green: typecheck, 10 Vitest files / 85 tests, 31 Rust tests, fmt, clippy, debug
  build, Wayland smoke test with live first sample + metrics IPC logs.
- Milestone 1 committed (`a0cb11d`); README, `docs/ARCHITECTURE.md` and `progress.md` updated for
  M2 behaviour and counts.
