# SysWatch

**Linux System & Network Observability Suite** — a native Linux desktop application for system
monitoring, network diagnostics, security visibility, and local performance history.

Built with **Tauri 2**, **Rust**, **React**, **TypeScript**, **Tailwind CSS**, and **SQLite**.

> **Status:** M1–M7 feature implementations are present. M8 packaging and release validation are
> still open: bundle targets are configured, but a full bundled build, package installation, and
> GitHub release have not been verified. A license decision is also pending. See
> [`progress.md`](./progress.md) for the latest check result and outstanding work.

See [`SPECIFICATION.md`](./SPECIFICATION.md) for planned and implemented scope and
[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) for current behavior and architecture.

---

## Features implemented

- **System monitoring:** CPU utilization and per-core metrics, memory and swap, mounted filesystems
  with I/O rates, and a sortable/filterable process list.
- **Network monitoring:** interface metadata and addresses, byte/packet/error counters, and live
  upload/download rates with a bounded in-memory history.
- **Network diagnostics:** Ping, DNS, TCP connectivity, HTTP/HTTPS checks, and Tracepath.
- **Connection/security visibility:** socket and listening-port inspection, routing display, and
  read-only nftables status/rules inspection. Some process details or firewall data may be
  unavailable to an unprivileged user. The routing command currently reads `ip route` (IPv4); this
  is not a full network-configuration manager.
- **Hardware sensors:** on-demand Linux `hwmon` temperature inputs, labels, and available high /
  critical thresholds. Fan-speed readings are not currently collected.
- **SQLite analytics:** CPU and memory rows are persisted at the configured system sampler cadence
  after database initialization. Configurable history and alert retention deletes old rows hourly. The
  Alerts page shows downsampled persisted history and threshold-generated CPU/memory alerts;
  acknowledgement is persisted. Repeated alerts at the same active severity are suppressed until
  usage recovers below warning (deduplication resets when the app restarts).
- **Settings:** collection interval (1, 2, 5, or 10 seconds), retention days, CPU/memory thresholds,
  and log level are stored in SQLite and applied to runtime behavior. The interval controls system
  CPU/memory sampling; network sampling remains one second, disk refresh is about every 10 seconds,
  and retention cleanup remains hourly. Log level reloads on the active tracing subscriber.
- **Embedded terminal:** a drawer can run user-submitted shell commands as the current user, with a
  30-second wait timeout and OpenCode process indicator. This is arbitrary local command execution,
  not a restricted/read-only terminal. Neither the timeout nor the Interrupt button terminates the
  child process; Interrupt only stops waiting for the result.
- **Desktop shell:** 20 routes across Overview, System, Network, Diagnostics, Security, Analytics,
  Settings, and About, with accessible navigation and status/error states.

The app does not request root for ordinary monitoring. It does not implement process termination,
firewall/network configuration changes, packet capture, or intrusion detection/prevention.

---

## Prerequisites (Arch Linux)

```bash
sudo pacman -S --needed base-devel curl wget file openssl webkit2gtk-4.1 \
  appmenu-gtk-module libappindicator-gtk3 librsvg xdotool nodejs npm rustup
rustup default stable
```

- Rust MSRV 1.92 is declared in `src-tauri/Cargo.toml`.
- Node.js: 22.12+, 24.x, or 26+ (per `package.json`).
- WebKitGTK 4.1 development libraries are required to build/run the desktop shell.
- A graphical Wayland/X11 session is needed to launch the desktop app. Frontend and Rust tests can
  run headless.
- The app runs as the current user; root is not required for ordinary monitoring.

---

## Development

```bash
npm ci
npm run tauri dev
```

The Tauri CLI is installed as a local development dependency.

### Build and checks

```bash
npm run tauri build -- --no-bundle   # build the application binary without package bundling
npm run build                        # typecheck + production frontend build
npm run typecheck
npm test                             # frontend Vitest tests
npm run test:rust                    # Rust unit tests (Linux)
npm run fmt:rust                     # cargo fmt --check
npm run clippy                       # cargo clippy with warnings denied
npm run check                        # combined local quality gate
```

`src-tauri/tauri.conf.json` configures Tauri bundling with `targets: "all"` (including Linux
package targets). That configuration must not be read as a verified release: a full bundled build,
its generated artifacts, installation, and release publication remain unvalidated. See
[`progress.md`](./progress.md) before relying on packaging status.

---

## Runtime data and configuration

| Purpose | Location |
| --- | --- |
| Log files | `$XDG_STATE_HOME/syswatch/logs` or `~/.local/state/syswatch/logs` |
| SQLite database (`syswatch.db`) | `$XDG_DATA_HOME/syswatch` or `~/.local/share/syswatch` |

Relative `XDG_*` and `HOME` values are ignored when resolving paths; if no absolute home directory
is available, the app falls back to a `syswatch` directory under the system temporary directory.
Log files rotate daily and retain up to 14 files. The SQLite database uses WAL mode; on Unix, the
data directory is created with mode `0700` and the database file with mode `0600`.

| Variable | Effect |
| --- | --- |
| `RUST_LOG` | Tracing filter directive, e.g. `debug` or `syswatch_lib=debug` |
| `SYSWATCH_LOG` | Startup fallback filter when `RUST_LOG` is unset/invalid; defaults to `info` |

The Settings page applies its saved log-level preference to the active tracing filter; `RUST_LOG`
and `SYSWATCH_LOG` still control the initial logger until a saved preference is loaded or changed.

---

## Project layout

```text
.
├── src/                         # React/TypeScript frontend
│   ├── app/                     # Navigation model and global styles
│   ├── components/              # Common UI, charts, terminal drawer
│   ├── hooks/                   # System/network feeds and process polling
│   ├── pages/                   # System, network, diagnostics, security, analytics, settings
│   ├── services/                # Typed Tauri IPC wrappers and error normalization
│   ├── stores/                  # Zustand app/system/network stores
│   └── types/                   # Frontend IPC contract types
├── src-tauri/                   # Tauri 2 Rust backend
│   ├── capabilities/            # Tauri window capability
│   ├── src/
│   │   ├── commands/            # IPC handlers
│   │   ├── config/              # XDG paths and runtime configuration
│   │   ├── database/            # SQLite metrics, alerts, and settings
│   │   ├── diagnostics/         # Ping, DNS, TCP, HTTP, Tracepath
│   │   ├── monitoring/          # CPU, memory, disk, process, sensor collection
│   │   ├── networking/          # Interfaces, traffic, connections, routes
│   │   ├── security/            # Firewall visibility
│   │   ├── services/            # App state, logging, system info, update check
│   │   └── lib.rs               # Tauri composition root and command registry
│   └── tauri.conf.json          # App, CSP, and bundle target configuration
├── docs/ARCHITECTURE.md
├── SPECIFICATION.md
└── progress.md                  # Current validation and open-work tracker
```

---

## Security note: embedded terminal

The default Tauri capability does not grant the WebView a shell or filesystem plugin permission.
However, the app also exposes a custom Rust command that passes terminal input to `sh -c` under the
current user's account. Treat that drawer as an explicit arbitrary command-execution feature; do not
submit untrusted commands. Neither the 30-second wait timeout nor the drawer's Interrupt action
kills a running child process; Interrupt only stops waiting for the result. The terminal is separate
from the read-only monitoring features.

---

## Current milestone status

| Milestone | Scope | Status |
| --- | --- | --- |
| M1 | Desktop foundation | Feature implementation present |
| M2 | System monitoring | Feature implementation present |
| M3 | Network monitoring | Feature implementation present |
| M4 | Network diagnostics | Feature implementation present |
| M5 | Connection and security visibility | Feature implementation present; NetworkManager D-Bus integration is not implemented |
| M6 | SQLite persistence and analytics | Feature implementation present; collection interval and log level are applied at runtime |
| M7 | Hardware sensors | Temperature discovery implemented; fan-speed collection is not implemented |
| M8 | Packaging and release | **Open:** targets configured; full bundle, installation, and release validation not completed |

These are implementation-status statements, not claims that all release or manual QA gates passed.
Current command results and concrete follow-ups are maintained in [`progress.md`](./progress.md).
