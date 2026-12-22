# Progress

Last updated: 2026-12-22

## Current status

- Milestones 1–7 have feature implementations. M8 release packaging has partial pacman evidence;
  package-target coverage, system-wide installation/uninstallation, license choice, and release
  publication remain open.
- Latest full source check before the Tauri window `minWidth` configuration-only adjustment:
  `npm run check` passed with TypeScript clean, 95 Vitest tests across 12 files, 53 Rust tests,
  Rust fmt clean, and strict Clippy clean.
- Latest frontend build: 2,889 modules transformed. The initial entry is 277.55 kB (86.20 kB gzip);
  charts are deferred to a lazy route chunk of 411.01 kB (115.64 kB gzip). The old initial-bundle
  warning is stale because route-level lazy loading has split the chart/routes from the initial entry.

## Verified release evidence

- Following UX review, the Tauri window `minWidth` was reduced from 960 to 640. Afterwards,
  `npm run tauri build -- --bundles pacman` succeeded and produced
  `SysWatch_0.1.0_x86_64.tar.gz`, 4.23 MiB.
- `makepkg --force --noconfirm` produced `sys-watch-bin-0.1.0-1-x86_64.pkg.tar.zst`: 4.07 MiB
  compressed and 9.24 MiB installed. Package metadata lists homepage
  `https://github.com/4mp0/LinuxMonitoringSystem`, dependencies `webkit2gtk-4.1` and `gtk3`, and
  license `unknown`.
- `desktop-file-validate` passed for the generated desktop entry.
- A staging/launcher smoke test extracted the package under `/tmp`, copied the desktop entry and icons
  into a user-local XDG data directory, and used `gtk-launch SysWatch` to launch the packaged binary
  as the current user. Startup and SQLite initialization in isolated XDG paths were observed; log and data directory modes were `0700`, and DB mode was `0600`.
- The smoke test was staging-only: it did not install or uninstall the package system-wide.
- On Hyprland, two staged package windows were reported at 671x756. The screenshot
  `/tmp/opencode/syswatch-pkg-qa-640/tiled-671.png` shows the icon-collapsed sidebar and Overview cards
  without horizontal clipping at that tested size after the minimum-width change. This does not
  establish layout behavior at every size or display.
- In the staging test, `Ctrl+grave` opened the terminal, Escape closed it, and safe command stdout/
  stderr rendered. Keyboard navigation reached CPU and showed visible title focus; live CPU data
  appeared.

## Unfinished

- [ ] **[high] Decide remaining M8 release gates**
  - Context: pacman build, package creation, and staging/launcher verification are complete, but
    package metadata still reports license `unknown`; no package is installed system-wide and no
    GitHub release exists.
  - Next step: choose a project license, then decide whether to perform a system-wide
    install/uninstall test and publish a release. Keep release claims scoped to whatever is verified.
  - Blocker: license choice and release/publication decision are pending.

- [ ] **[medium] Complete package-target validation**
  - Context: Debian/AppImage/RPM targets have not been built. The environment lacks `dpkg-deb`,
    `patchelf`, and other tools required for some target workflows.
  - Next step: add/verify the required tools and build only targets supported by the environment and
    CI host.
  - Blocker: required target-specific tooling is unavailable; no system-wide install/uninstall test
    has been performed.

- [ ] **[medium] Finish remaining manual QA and responsive hint follow-up**
  - Context: package smoke verified the Overview without horizontal clipping at 671x756 only, plus
    terminal open/close and safe output rendering, CPU navigation/focus, and live CPU data. At 671px,
    the Processes table's horizontal-scroll hint is hidden at `sm` even though the table minimum width
    is 780px. Processes/Storage refresh and terminal timeout behavior remain unverified.
  - Next step: adjust the Processes hint breakpoint/visibility so it remains available when the table
    overflows, then manually verify Processes/Storage refresh and terminal timeout/long-running-command
    behavior. Test additional display sizes before making broader responsive-layout claims.

- [ ] **[medium] Implement and verify end-to-end update checking**
  - Context: the Rust `check_for_updates` service queries
    `https://api.github.com/repos/4mp0/LinuxMonitoringSystem/releases/latest` without authentication.
    Failed/private-API responses report no update. No frontend UI invokes the command.
  - Next step: define release/version policy and private-repository authentication/publication behavior,
    add a frontend invocation and error state, and test success and failure paths.
  - Blocker: no GitHub release or frontend integration exists; update checking does not currently work
    as a complete product feature.

- [ ] **[low] CI and toolchain pinning**
  - Context: local `npm run check` is comprehensive, but no CI workflow/toolchain pin is recorded.
  - Next step: add GitHub Actions for frontend/Rust checks and pin supported Rust/Node versions.
  - Files: `.github/workflows/`, `rust-toolchain.toml`, `.nvmrc`.

## Verified implementation limits

- Process and Storage refresh behavior has not been manually confirmed.
- At the tested 671px width, the Processes table's horizontal-scroll hint is hidden at `sm` while the
  table minimum width is 780px; the Overview clipping result is limited to the tested 671x756 package
  case and is not a general responsive-layout guarantee.
- Terminal timeout and Interrupt behavior remain unverified as manual runtime behavior: the implementation
  stops waiting after 30 seconds and Interrupt stops waiting rather than signaling the child.
- A staging smoke test is not package installation or uninstallation validation.
- A green source check is not evidence that all release targets, manual QA, or update checking passed.

## Completed recently

- M6 analytics stores successful CPU/memory samples, validates settings, downsamples persisted history,
  applies retention, persists threshold transitions, and acknowledges alerts.
- The frontend now lazy-loads route pages and defers chart code to route chunks; the initial frontend
  entry and chart chunk sizes are recorded above.
- UI implementation includes neutral load-error copy, responsive/accessible process states, storage
  empty state, interface wrapping, and accessible persisted-history chart summaries.
- Pacman package verification completed after lowering the Tauri window minimum width to 640; the
  staging/launcher smoke and Overview recapture passed for the 671x756 test case only.
- README and architecture documentation distinguish implementation status, automated verification,
  and release smoke evidence without claiming system installation or release publication.
