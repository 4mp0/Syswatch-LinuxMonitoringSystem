# Progress

Last updated: 2026-12-21 10:15 (local)

## Current activity (live)

- [x] **Milestone 1 — Desktop Foundation: implemented and verified**
  - Tauri 2 + React 19/TS/Tailwind shell; 20-route sidebar; Overview, About and ComingSoon pages;
    typed IPC (`get_app_info` async, `get_health`); `AppState`; XDG config; tracing logging
    (stdout + daily rolling file, 14-file retention, `0700` log dir); error boundary; icons;
    README, `docs/ARCHITECTURE.md`, `SPECIFICATION.md`.
  - Verified on 2026-12-21:
    - `npm run typecheck` → clean
    - `npm test` → 6 files, 46/46 tests passing
    - `cargo fmt --check` → clean; `cargo clippy --all-targets -- -D warnings` → clean
    - `cargo test` → 17/17 passing
    - `npm run build` → 2253 modules, dist built (253 kB JS / 24.9 kB CSS)
    - `npm run tauri build -- --debug --no-bundle` → binary at `src-tauri/target/debug/syswatch`
    - Real binary smoke test on Hyprland Wayland: window `SysWatch` created (class `syswatch`,
      geometry `671x756`); under the tightened production CSP the frontend invoked
      `get_app_info` (`DEBUG syswatch_lib::commands::app: served app info hostname="zen" ...`
      observed with `RUST_LOG=syswatch_lib=debug`); startup + `served app info` lines written to
      `~/.local/state/syswatch/logs/syswatch.2026-12-21.log`; process stopped cleanly.
  - Six-agent review swarm (reviewer, security, tester, ui-ux, devops, documentation) completed;
    fixes applied: a11y (zinc-400 contrast, skip link, route focus/title, single polite live
    region, reduced motion, sr-only milestone text, `lang`/heading hierarchy), unhealthy status
    styling fix, CSP hardening, single-entry `backgroundColor`, 0700 log dir + retention + clean
    failure test, Debug-escaped log fields, async command, stale-state clearing, structured
    `BackendError` in store, error boundary, unknown-route fallback, about/overview live uptime,
    `formatEpochSeconds` guard, neutral error title, `motion-reduce` on skeletons, live README/
    ARCHITECTURE corrections, `fmt:rust`/`clippy`/`check` scripts + `engines`, expanded tests.

## Unfinished

- [ ] **[medium] Commit Milestone 1 and handle GitHub remote**
  - Context: repo on `main`, `origin` = `https://github.com/4mp0/LinuxMonitoringSystem.git`,
    zero commits. `progress.md` and `.opencode/` should be committed per workflow.
  - Next step: `git add -A && git commit` after user sign-off; push needs credentials/repo on
    GitHub (no `gh` CLI or credentials in this environment).
  - Blocker: GitHub auth unavailable; no push.

- [ ] **[medium] Choose a license (needs user decision)**
  - Context: `SPECIFICATION.md` lists `LICENSE`; none exists yet, and `Cargo.toml`,
    `package.json`, `tauri.conf.json` carry no license/publisher metadata. Blocks AUR/deb
    distribution metadata in M8.
  - Next step: pick MIT or GPL-3.0 (or other), add `LICENSE`, set `license` in Cargo/package and
    `bundle.licenseFile: "../LICENSE"` (+ `publisher`, `homepage`, `copyright`).
  - Approval: required (legal/ownership choice).

- [ ] **[medium] Visual/keyboard QA of the live window**
  - Context: `grim` screenshots hang on this Hyprland session; GUI verification so far is
    indirect (window exists via `hyprctl`, IPC + log evidence). Remaining manual QA from the
    tester checklist: visual review of all 20 routes, keyboard tab/focus order, live uptime tick,
    error state & retry in the real webview, XDG override/fallback runs, file-logging-disabled UI,
    StrictMode `tauri dev` sanity.
  - Next step: run the manual checklist from the QA report on a session where screenshots work
    (e.g. Spectacle/`hyprshot`) or inspect via WebKit inspector.
  - Blocker: screen-capture tooling in this environment.

- [ ] **[low] Release bundling and M8 packaging prep**
  - Context: only `--no-bundle` builds have been run; full `npm run tauri build` untested.
  - Next step: install `patchelf` (`sudo pacman -S patchelf`) + network for AppImage; configure
    `bundle.linux.pacman` (`pkgname`, `maintainer` "Name <email>", `depends`), `deb.section:
    "utils"`, explicit `targets`, license metadata; consider `lto = "thin"` if release link is
    slow on 6.6 GiB RAM; inspect generated `.desktop` for `Categories=System;Monitor;`.
  - Blocker: license decision above; M8 milestone.

- [ ] **[low] CI and toolchain pinning**
  - Context: no `.github/workflows/`; `rust-toolchain.toml`/`.nvmrc` absent (`engines` added to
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
  - Unit tests for `get_app_info` field assembly/uptime error propagation (requires injectable
    readers), `AppConfig::load` env handling, `useNow` cleanup, `StatusPill` styling classes.

- [ ] **[low] Start Milestone 2 — System Monitoring**
  - Context: next milestone after M1 sign-off.
  - Next step: plan CPU, memory, storage and process collectors (`monitoring/` module, scheduler,
    events, System pages, Recharts).
  - Files: `SPECIFICATION.md`, `docs/ARCHITECTURE.md` §8
  - Blocker: none (M1 complete).

## Validation gaps

- [ ] Pixel screenshot / visual inspection of the running window (capture tooling issue).
- [ ] Full bundled release build (`npm run tauri build`) not yet run — AppImage needs `patchelf`
      + network; deb/rpm/pacman untested.
- [ ] Remote push not done (see blocker above).
- [ ] No CI workflow yet; `npm run check` is the local gate.
- [ ] `.github`/license missing; `tauri.conf.json` bundle metadata minimal.

## Completed recently

- Milestone 1 frontend, Rust backend, documentation and icons complete.
- Review-swarm findings triaged and fixes applied; verification re-run green (46 Vitest, 17 Rust,
  typecheck, fmt, clippy, debug build, Wayland smoke test).
- Added `npm run fmt:rust`, `npm run clippy`, `npm run check`; `engines.node` aligned to Vitest.
- README.md and `docs/ARCHITECTURE.md` updated for the implemented behaviour and corrected counts.
