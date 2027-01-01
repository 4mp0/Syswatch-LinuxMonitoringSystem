# Progress

Last updated: 2027-01-01

## Current status

- Milestones 1–7 have feature implementations. M8 release packaging has partial pacman evidence;
  package-target coverage, system-wide installation/uninstallation, license choice, and release
  publication remain open.
- Latest source checks after adding RAM Guardian: TypeScript clean, 99 Vitest tests across 12
  files, 74 Rust tests, Rust fmt clean, and strict Clippy clean. The frontend build transformed
  2,891 modules; the initial entry is 278.82 kB (86.55 kB gzip), with charts deferred to a lazy
  route chunk of 411.01 kB (115.65 kB gzip). RAM Guardian automated tests cover settings validation,
  TTS engine detection/argv construction and success/failure invocation with fake binaries,
  culprit classification/sorting/ports, severity/message logic, status updates, and the guarded
  SIGTERM path using a spawned fake `node`.
- Existing pacman package/staging evidence was gathered before RAM Guardian was added and has not
  been re-run on a package containing it.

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
    is 780px. Processes/Storage refresh and terminal timeout behavior remain unverified. The package
    smoke also predates RAM Guardian.
  - Next step: adjust the Processes hint breakpoint/visibility so it remains available when the table
    overflows, then manually verify Processes/Storage refresh and terminal timeout/long-running-command
    behavior. Re-run package/launcher smoke on a build containing RAM Guardian. Test additional
    display sizes before making broader responsive-layout claims.

- [ ] **[medium] Manually verify RAM Guardian live TTS and stop behavior**
  - Context: `espeak-ng` is installed and the app's built-in clear defaults synthesize speech
    successfully in the runtime environment, but warning/critical/cooldown announcements and audio
    clarity have not been audibly verified. Automated tests cover engine detection/command building
    and success/failure invocation with fake executables, UI save/test/confirm flows, culprit
    detection, and guarded SIGTERM against a spawned fake `node`.
  - Next step: exercise warning/critical/cooldown announcements, custom `{text}` commands, and the
    confirmed Stop button against a real dev server/database on the desktop build. Also verify
    recovery resets speech deduplication and check TTS behavior when no engine is present.
  - Blocker: live audible/desktop interaction is still a manual QA gap.

- [ ] **[medium] Manually verify tray interactions**
  - Context: the tray is configured with Show SysWatch / Quit SysWatch and close-to-tray behavior,
    and the app starts with the tray icon built, but clicking the tray menu/window close button was
    not manually exercised.
  - Next step: on a desktop with a system tray host, verify closing the window hides it while
    monitoring continues, Show restores it, left-click restore works where supported, and Quit exits
    the process. Also test the fallback where tray initialization fails.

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
- RAM Guardian real audio output has not been audibly verified; `espeak-ng` invocation succeeds
  in the runtime environment, and automated tests cover command building, guarded SIGTERM, and UI
  flows. Live desktop stop/TTS behavior, tray interactions, and post-feature packaging remain manual
  QA gaps.
- A green source check is not evidence that all release targets, manual QA, or update checking passed.

## Completed recently

- System tray added: closing the main window hides SysWatch so background monitoring and the RAM
  Guardian keep running; tray menu provides Show SysWatch and Quit SysWatch (explicit quit), with
  left-click restore where supported. If tray initialization fails, closing the window exits
  normally.
- RAM Guardian added: opt-in background memory watchdog with persisted settings, live `guardian-status`
  updates and page, culprit detection for dev servers/databases/containers/web servers/AI runtimes
  with ports, opt-in auto-detected/custom TTS warnings with cooldown/recovery dedup and voice test,
  plus a confirmed one-click SIGTERM stop path with PID/name/classification/ownership safeguards.
  Documentation now describes the narrow process-control exception instead of claiming no process
  termination exists.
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
