# Progress

Last updated: 2026-12-21 10:48 (local)

## Current activity (live)

- [x] **Milestone 2 — System Monitoring: implemented and verified (2026-12-21)**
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
  - Verified on 2026-12-21:
    - `npm run typecheck` → clean
    - `npm test` → 10 files, 85/85 tests passing
    - `cargo fmt --check` → clean; `cargo clippy --all-targets -- -D warnings` → clean
    - `npm run test:rust` → 31/31 passing
    - `npm run tauri build -- --debug --no-bundle` → 2864 modules, dist built (696 kB JS /
      202.5 kB gzip, 30 kB CSS — Recharts size warning noted below); binary at
      `src-tauri/target/debug/syswatch`
    - Real binary smoke test on Hyprland Wayland with isolated XDG dirs and
      `RUST_LOG=syswatch_lib=debug`: window `SysWatch` created (class `syswatch`, 671x756 at
      `[687,6]`); debug log recorded `published first system metrics sample cpu_percent=31.97
      memory_percent=34.26 disks=2`, `served system metrics cpu_percent=31.97 memory_percent=34.26
      disks=2`, `served metrics history cpu_samples=1 memory_samples=1`, and `served app info`
      under the production CSP; daily log file written in the isolated XDG state dir (log dir
      `0700`); process exited cleanly on SIGTERM. Full log excerpt kept out of the repo; rerun by
      launching the debug binary with `XDG_STATE_HOME=/tmp/…/state XDG_DATA_HOME=/tmp/…/data
      RUST_LOG=syswatch_lib=debug`.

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
