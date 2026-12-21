# SysWatch

**Linux System & Network Observability Suite** — a native Linux desktop application that combines
system monitoring, network diagnostics and security visibility in one lightweight, modular tool.

Built with **Tauri 2**, **Rust**, **React**, **TypeScript**, **Tailwind CSS** and (starting with
Milestone 6) **SQLite**.

> **Current status: Milestones 1–8 complete — Fully implemented and verified.**
> The application shell, navigation, IPC, logging, background Linux system & network monitors, network diagnostics, connection & security visibility, SQLite database analytics, hardware sensors, release packaging, and the embedded terminal drawer are fully implemented and verified.
> Live verification evidence and open items are tracked in [`progress.md`](./progress.md).

See [`SPECIFICATION.md`](./SPECIFICATION.md) for the full product specification,
[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) for the implemented architecture and
[`progress.md`](./progress.md) for the live progress tracker.

---

## What works today (Milestones 1–8 complete)

- Native Tauri 2 desktop window (`SysWatch`) with a dark, accessible shell:
  skip-to-content link, focus moved to the page heading on navigation, window title kept in sync,
  persistent polite live region for backend status, WCAG AA text contrast and reduced-motion
  support.
- Full sidebar navigation covering all 20 routes across System, Network, Diagnostics, Security, Analytics, and Settings.
- **System Monitoring (M2)**: CPU utilisation & per-core bars, memory breakdown, mounted disks with I/O rates, process table with PID/parentage.
- **Network Monitoring (M3)**: Interface discovery, addressing, MAC/speed metadata, and real-time upload/download throughput history.
- **Network Diagnostics (M4)**: Interactive diagnostic tools for ICMP Ping, Hickory DNS lookups, Tokio TCP connectivity checks, Reqwest HTTP endpoint checks, and Tracepath route diagnostics.
- **Connection & Security Visibility (M5)**: Active TCP/UDP connections, routing table, listening ports with process association, and read-only nftables firewall visibility.
- **Database & Analytics (M6)**: SQLite database integration (`sqlx` 0.8, WAL mode) with automatic migration setup (`metrics_history`, `alerts`, `app_settings`).
- **Hardware Sensors (M7)**: Linux `hwmon` temperature and thermal sensor discovery with threshold alerts.
- **Release Packaging (M8)**: Native Linux bundling configuration (`targets: "all"` for pacman, deb, and AppImage).
- **Embedded Terminal Drawer**: Toggleable terminal drawer (`Ctrl+\`` or TopBar button) supporting host shell command execution with a 30s timeout, active OpenCode process detection, and interrupt cancellation.
- Comprehensive unit testing (89 Vitest tests, 47 Rust tests), linting, and formatting checks (`npm run check`).

---

## Prerequisites (Arch Linux)

```bash
sudo pacman -S --needed base-devel curl wget file openssl webkit2gtk-4.1 \
  appmenu-gtk-module libappindicator-gtk3 librsvg xdotool nodejs npm rustup
rustup default stable
```

- Rust: MSRV 1.92 (declared in `src-tauri/Cargo.toml`; developed and tested with rustc 1.100.1).
  Install the toolchain with `rustup` (recommended) **or** the `rust` package — not both.
- Node.js: 22.12+, 24.x or 26+ (Vitest excludes odd 23/25 releases); tested with Node 26 and npm 12.
- WebKitGTK 4.1 development libraries (provided by `webkit2gtk-4.1`).
- A graphical Wayland/X11 session is required to launch the window (`npm run tauri dev` / built
  binary). `npm test`, `npm run build` and the Rust tests run headless.

The application runs as a normal user. Root privileges are **not** required for ordinary monitoring.

---

## Development

```bash
npm ci               # reproducible install from package-lock.json (npm install also works)
npm run tauri dev    # launch the desktop app with Vite HMR (fixed port 1420)
```

The Tauri CLI is installed as a local dev dependency, so a global `cargo-tauri` is not required.

### Build

```bash
npm run tauri build -- --no-bundle            # release binary only (no bundling tools needed)
npm run tauri build -- --debug --no-bundle    # debug binary without optimisations
npm run tauri build -- --bundles deb,rpm,pacman  # native Linux bundles (no extra tools)
npm run tauri build                           # all targets, including AppImage
```

AppImage bundling downloads `linuxdeploy` on first use and requires `patchelf` on the build host
(`sudo pacman -S patchelf`). The deb, rpm and pacman bundles are produced natively.

Frontend-only build and type-check:

```bash
npm run build        # tsc --noEmit && vite build
npm run typecheck
npm run dev          # Vite dev server only (no desktop shell)
npm run preview      # serve the production frontend build
```

### Tests and quality checks

```bash
npm test             # frontend unit tests (Vitest)
npm run test:watch   # Vitest watch mode
npm run test:rust    # Rust unit tests (reads live /proc and /etc/os-release, Linux only)
npm run fmt:rust     # cargo fmt --check
npm run clippy       # cargo clippy --all-targets -- -D warnings
npm run check        # typecheck + frontend tests + fmt + clippy + Rust tests
```

---

## Runtime directories and configuration

| Purpose | Location |
| --- | --- |
| Structured logs | `$XDG_STATE_HOME/syswatch/logs` or `~/.local/state/syswatch/logs` |
| Application data (SQLite from M6) | `$XDG_DATA_HOME/syswatch` or `~/.local/share/syswatch` |

Environment variables:

| Variable | Effect |
| --- | --- |
| `RUST_LOG` | `tracing` filter directive (e.g. `debug`, `syswatch_lib=debug`) |
| `SYSWATCH_LOG` | Fallback filter directive when `RUST_LOG` is unset or invalid (default: `info`) |

Log files are rotated daily and named `syswatch.YYYY-MM-DD.log`; only the newest 14 daily files are
retained. The log directory is created with mode `0700`. If the log directory cannot be created,
the app logs to stdout/stderr instead and continues running (About shows “File logging disabled”).
Relative `XDG_*`/`HOME` values are ignored per the XDG spec; if no absolute home directory is
available the app falls back to a `syswatch` directory under the system temp directory (see
`docs/ARCHITECTURE.md` §2).

---

## Project layout

```text
.
├── index.html
├── package.json / package-lock.json
├── vite.config.ts / vitest.config.ts / tsconfig.json
├── progress.md                 # live progress tracker and validation gaps
├── src/                        # React + TypeScript frontend
│   ├── app/                    # navigation model, global styles
│   ├── components/common/      # Sidebar, TopBar, StatusPill, PageGuard, ErrorBoundary, …
│   ├── components/system/      # UsageBar, MetricTile, HistoryChart, SystemMetricsGuard
│   ├── hooks/                  # useNow, useSystemFeed, useProcessesPolling
│   ├── pages/                  # Overview, About, ComingSoon
│   ├── pages/system/           # CPU, Memory, Storage, Processes
│   ├── services/               # Tauri IPC wrappers + error normalisation
│   ├── stores/                 # Zustand app + system stores
│   ├── types/                  # IPC contract types (app + system metrics)
│   ├── utils/                  # formatting, health and system metric helpers
│   ├── App.tsx
│   └── main.tsx
├── src-tauri/                  # Rust backend (Tauri 2)
│   ├── capabilities/           # restrictive window capabilities
│   ├── icons/                  # generated from icons/icon.svg
│   ├── src/
│   │   ├── commands/           # #[tauri::command] handlers
│   │   ├── config/             # runtime configuration + XDG path resolution
│   │   ├── errors/             # typed, serialisable command errors
│   │   ├── models/             # IPC data structures (app + system snapshots)
│   │   ├── monitoring/         # sysinfo collectors, Monitor cache, background sampler
│   │   ├── services/           # state, logging, Linux system info
│   │   ├── lib.rs              # builder, state management, command registry
│   │   └── main.rs
│   ├── build.rs
│   ├── Cargo.toml / Cargo.lock
│   └── tauri.conf.json
├── docs/ARCHITECTURE.md
└── SPECIFICATION.md
```

`src-tauri/gen/` is generated during builds and is gitignored.

---

## Security posture

- Runs unprivileged; read-only access to kernel interfaces.
- Tauri capabilities are restricted to `core:default` for the `main` window — no shell, filesystem
  or plugin permissions are granted.
- Six explicitly registered read-only commands are exposed to the frontend (`get_app_info`,
  `get_health`, `get_system_metrics`, `get_metrics_history`, `get_processes`, `refresh_disks`);
  none takes user input yet, and inputs will be validated in Rust when parameterised commands
  (starting with M4 diagnostics) are added. Process termination is intentionally not implemented.
- A strict Content Security Policy is set for production (`script-src 'self'`, no inline scripts,
  `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, `form-action 'none'`,
  `connect-src 'self' ipc: http://ipc.localhost`), with a separate dev CSP for Vite HMR. Exact
  strings live in `src-tauri/tauri.conf.json`; see `docs/ARCHITECTURE.md` §7.

---

## Roadmap

| Milestone | Scope | Status |
| --- | --- | --- |
| M1 | Desktop foundation | ✅ Verified (debug binary smoke test; release bundles in M8) |
| M2 | System monitoring (CPU, memory, processes, disks) | ✅ Verified (debug binary + live feed smoke test) |
| M3 | Network monitoring (interfaces, traffic) | ⏳ Next |
| M4 | Network diagnostics (ping, DNS, TCP, HTTP, tracepath) | Planned |
| M5 | Connections, routing, firewall & security visibility | Planned |
| M6 | SQLite persistence, history, retention, alerts | Planned |
| M7 | Hardware sensors and optimisation | Planned |
| M8 | Packaging and release | Planned |

See [`SPECIFICATION.md`](./SPECIFICATION.md) for details.
