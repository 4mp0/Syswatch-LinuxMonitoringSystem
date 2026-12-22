# SysWatch

**Linux System & Network Observability Suite** — a native Linux desktop application for system
monitoring, network diagnostics, security visibility, and local performance history.

Built with **Tauri 2**, **Rust**, **React**, **TypeScript**, **Tailwind CSS**, and **SQLite**.

> **Status:** M1–M7 feature implementations are present. M8 packaging/release validation is partially
> complete: a Tauri build with the `pacman` bundle target, package creation, and staging/launcher
> smoke test have succeeded. The Overview layout was visually rechecked after the window minimum
> width was lowered to 640, specifically at 671x756; this does not establish layout behavior at every
> size or display. System-wide installation, other Linux package targets, and a GitHub release remain
> unverified, and no license has been chosen. See [`progress.md`](./progress.md) for verified QA facts
> and outstanding work.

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
package targets). The latest full automated check, run before the configuration-only Tauri window
`minWidth` adjustment, is green: 95 Vitest tests across 12 files, 53 Rust tests, TypeScript clean,
Rust fmt clean, and strict Clippy clean. The latest frontend build transformed
2,889 modules. Its initial entry is 277.55 kB (86.20 kB gzip); charts are deferred in a lazy route
chunk of 411.01 kB (115.64 kB gzip), rather than included in the initial route bundle.

After lowering the Tauri window `minWidth` from 960 to 640 following UX review,
`npm run tauri build -- --bundles pacman` succeeded and produced
`SysWatch_0.1.0_x86_64.tar.gz` (4.23 MiB). `makepkg --force --noconfirm` produced the same
`sys-watch-bin-0.1.0-1-x86_64.pkg.tar.zst` (4.07 MiB compressed, 9.24 MiB installed), with homepage
`https://github.com/4mp0/LinuxMonitoringSystem`, runtime dependencies `webkit2gtk-4.1` and `gtk3`,
and license `unknown`. `desktop-file-validate` passed.

For staging/launcher QA, the package was extracted under `/tmp`, and its desktop entry/icons were staged
in a user-local XDG data directory. `gtk-launch SysWatch` launched the packaged binary as the current
user. On Hyprland, two staged package windows were reported at 671x756. The screenshot at
`/tmp/opencode/syswatch-pkg-qa-640/tiled-671.png` shows the collapsed-icon sidebar and Overview cards
fitting without horizontal clipping at that tested size, after the 640 minimum-width change. This is a
result for the tested 671x756 package case only, not a claim about all display sizes. The staging run
initialized SQLite in isolated XDG paths with log and data directory modes `0700` and database mode
`0600`; it also passed the previously tested CPU keyboard navigation/title focus and terminal
Ctrl+grave/Escape/stdout+stderr smoke. This was not a system-wide installation or uninstallation test.

Debian/AppImage/RPM builds have not been completed, and `dpkg-deb`, `patchelf`, and some other target-specific tools are unavailable in the environment. No license has been chosen, no package is installed system-wide, and no GitHub release exists.

---

## Runtime data and configuration

| Purpose | Location |
| --- | --- |
| Log files | `$XDG_STATE_HOME/syswatch/logs` or `~/.local/state/syswatch/logs` |
| SQLite database (`syswatch.db`) | `$XDG_DATA_HOME/syswatch` or `~/.local/share/syswatch` |

Relative `XDG_*` and `HOME` values are ignored when resolving paths; if no absolute home directory
is available, the app falls back to a `syswatch` directory under the system temporary directory.
Log files rotate daily and retain up to 14 files. The SQLite database uses WAL mode; on Unix, the
log and data directories are created with mode `0700` and the database file with mode `0600`.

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
| M8 | Packaging and release | **Partially validated:** pacman package build and staging/launcher smoke evidence exist, including a visual check at 671x756; other targets, installation/uninstallation, license choice, and release publication remain open |

These are implementation-status statements, not claims that all release or manual QA gates passed.
In the pacman staging/launcher smoke, the app ran on Hyprland at 671x756; two staged package windows
were reported at that size. The screenshot shows the icon-collapsed sidebar and Overview cards without
horizontal clipping for this tested case after lowering Tauri `minWidth` to 640. Startup and SQLite
initialization in isolated XDG paths were observed (directory mode `0700`, database mode `0600`).
Terminal Ctrl+grave/Escape and safe stdout/stderr, CPU keyboard navigation/title focus, and live CPU
data were also verified. Manual Processes/Storage refresh and terminal timeout behavior remain
unverified. At 671px, the Processes table's horizontal-scroll hint is hidden at `sm` even though the
table has a 780px minimum width; see [`progress.md`](./progress.md) for this UX follow-up.

Update detection is implementation-only: the Rust service queries the private GitHub repository's
latest-release API unauthenticated and reports no update on failure, but no frontend UI currently
invokes it. This is not evidence that update checking works end-to-end.

Current command results and concrete follow-ups are maintained in [`progress.md`](./progress.md).
