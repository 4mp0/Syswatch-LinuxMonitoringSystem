# Progress

Last updated: 2026-12-22

## Current status

- Milestones 1–7 have code implementations; M6 analytics now applies persisted settings at runtime. System sampling supports 1/2/5/10-second intervals, disk refresh remains about 10 seconds, network remains one second, retention remains hourly, and saved log level reloads the active tracing filter.
- Requested UI polish is implemented across shared error feedback, responsive navigation/terminal affordances, process filtering, storage empty state, interface wrapping, and the persisted-history chart. Automated coverage is green; live visual/keyboard QA remains open.
- Latest verification: `npm run check` passed with TypeScript clean, 93 Vitest tests across 11 files, Rust fmt clean, strict Clippy clean, and 53 Rust tests passing. `npm run tauri build -- --debug --no-bundle` succeeded (2,888 modules; production bundle warning at 780.71 kB minified JS).
- Real Wayland smoke check: SysWatch window opened; SQLite collected real CPU/memory rows and database permissions were `0600`. A saved 5-second sampler interval produced exactly 5,000 ms between persisted samples; saved `debug` log level made debug records visible without restart.

## Unfinished

- [ ] **[medium] Validate release packaging / installer metadata (Milestone 8)**
  - Context: `tauri.conf.json` configures Linux bundling targets, but only the debug `--no-bundle` Tauri build has been verified. A backend GitHub latest-release query exists, but no release artifact, install/search integration, or user-facing update-check flow has been verified.
  - Next step: resolve the license decision, verify package metadata and required host tools (including `patchelf` for AppImage), then build and inspect intended Linux artifacts and the desktop entry.
  - Blocker: user must choose a project license before legal/publisher metadata is finalized.

- [ ] **[medium] Manual visual and keyboard QA**
  - Context: Automated checks and Wayland window/database smoke pass, but screenshots and scripted key input are unreliable. Real WebView navigation, focus order, small-window behavior, and live Processes/Storage refresh need manual confirmation.
  - Next step: test on a session with working capture/input tooling.
  - Blocker: current screenshot/input tooling limitations.

- [ ] **[low] Reduce initial JavaScript bundle size**
  - Context: production build warns that the main JS bundle is 780.71 kB minified; Recharts is included in the initial bundle.
  - Next step: evaluate route-level lazy loading and confirm the initial bundle and tests improve.
  - Files: `src/App.tsx`, chart pages/components.

- [ ] **[low] CI and toolchain pinning**
  - Context: local `npm run check` is comprehensive, but no CI workflow/toolchain pin is recorded.
  - Next step: add GitHub Actions for frontend/Rust checks and pin supported Rust/Node versions.
  - Files: `.github/workflows/`, `rust-toolchain.toml`, `.nvmrc`.

## Completed recently

- M6 analytics stores successful live CPU/memory samples, validates settings, downsamples persisted history, applies metric and alert retention, persists CPU/memory threshold transitions, and stores alert acknowledgement. Database initialization happens before collectors start.
- Settings now change system sampler cadence and the active tracing filter; separate network and time-based disk/retention cadences are preserved.
- UI specialist review findings were implemented, including neutral load-error copy, responsive/accessible process table states, accurate storage empty state, wrapping interface names, UsageBar accessibility tests, and accessible persisted-history chart summaries.
- README, `docs/ARCHITECTURE.md`, and `SPECIFICATION.md` now describe current features/limitations and keep full M8 packaging validation open.
- Full source check, Tauri debug no-bundle build, and real Wayland/SQLite interval-and-logging smoke check passed.
