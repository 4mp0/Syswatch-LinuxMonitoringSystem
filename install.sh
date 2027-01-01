#!/usr/bin/env bash
# SysWatch installer for Linux.
#
# Installs system prerequisites with the detected package manager, builds the
# release application, and installs the binary, icons, and desktop entry.
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

PREFIX="${PREFIX:-/usr/local}"
SKIP_DEPS=0
DEPS_ONLY=0
NO_INSTALL=0

log() {
  printf '\033[1;32m==>\033[0m %s\n' "$*"
}

warn() {
  printf '\033[1;33mwarning:\033[0m %s\n' "$*" >&2
}

die() {
  printf '\033[1;31merror:\033[0m %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Usage: ./install.sh [options]

Installs the system prerequisites SysWatch needs, builds the release app, and
installs it with a desktop entry and icons.

Options:
  --skip-deps    Do not install system packages.
  --deps-only    Install system prerequisites and exit.
  --no-install   Build only; do not install the binary or desktop files.
  --prefix DIR   Installation prefix (default: /usr/local).
  -h, --help     Show this help.

Prerequisites include:
  - Build tools, pkg-config, OpenSSL headers, curl/wget/file/git
  - WebKitGTK 4.1 and GTK 3 development/runtime libraries
  - AppIndicator/AppMenu/librsvg/xdotool for the desktop shell and tray
  - Node.js 22.12+/24.x/26+ with npm
  - rustup with the stable Rust toolchain (MSRV 1.92)
  - espeak-ng for RAM Guardian voice warnings
  - iproute2, iputils, nftables, and procps-ng for diagnostics/security pages

Supported package managers: pacman (Arch/CachyOS), apt-get (Debian/Ubuntu),
and dnf (Fedora).
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-deps) SKIP_DEPS=1 ;;
    --deps-only) DEPS_ONLY=1 ;;
    --no-install) NO_INSTALL=1 ;;
    --prefix)
      [[ $# -ge 2 ]] || die "--prefix requires a directory"
      PREFIX="$2"
      shift
      ;;
    --prefix=*)
      PREFIX="${1#*=}"
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "unknown option: $1 (use --help)"
      ;;
  esac
  shift
done

if [[ -z "$PREFIX" ]]; then
  die "--prefix must not be empty"
fi

if [[ $EUID -eq 0 ]]; then
  die "run ./install.sh as a regular user; it calls sudo only for system changes"
fi

run_as_root() {
  command -v sudo >/dev/null 2>&1 || die "sudo is required for system changes"
  sudo "$@"
}

detect_package_manager() {
  if command -v pacman >/dev/null 2>&1; then
    PKG_MANAGER="pacman"
  elif command -v apt-get >/dev/null 2>&1; then
    PKG_MANAGER="apt-get"
  elif command -v dnf >/dev/null 2>&1; then
    PKG_MANAGER="dnf"
  else
    die "unsupported system: install prerequisites manually (see README.md) or use pacman/apt-get/dnf"
  fi
}

install_prereqs() {
  detect_package_manager
  log "Installing system prerequisites with $PKG_MANAGER (sudo may prompt)..."

  case "$PKG_MANAGER" in
    pacman)
      run_as_root pacman -S --needed --noconfirm \
        base-devel curl wget file openssl ca-certificates git pkgconf \
        webkit2gtk-4.1 appmenu-gtk-module libayatana-appindicator librsvg xdotool \
        nodejs npm rustup espeak-ng \
        iproute2 iputils nftables procps-ng
      ;;
    apt-get)
      run_as_root env DEBIAN_FRONTEND=noninteractive apt-get update
      run_as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        build-essential curl wget file libssl-dev ca-certificates git pkg-config \
        libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev \
        librsvg2-dev libxdo-dev \
        nodejs npm espeak-ng \
        iproute2 iputils-ping nftables procps
      ;;
    dnf)
      run_as_root dnf install -y \
        gcc gcc-c++ make curl wget file openssl-devel ca-certificates git pkgconf-pkg-config \
        webkit2gtk4.1-devel gtk3-devel libappindicator-gtk3-devel \
        librsvg2-devel libxdo-devel \
        nodejs npm espeak-ng \
        iproute iputils nftables procps-ng
      ;;
  esac
}

rust_toolchain_ready() {
  command -v cargo >/dev/null 2>&1 &&
    command -v rustc >/dev/null 2>&1 &&
    cargo --version >/dev/null 2>&1 &&
    rustc --version >/dev/null 2>&1
}

ensure_rust() {
  export PATH="$HOME/.cargo/bin:$PATH"

  if ! rust_toolchain_ready; then
    if command -v rustup >/dev/null 2>&1; then
      log "Installing the stable Rust toolchain with rustup..."
      rustup default stable
    else
      log "Installing rustup and the stable Rust toolchain..."
      curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \
        | sh -s -- -y --profile minimal --default-toolchain stable
    fi
  fi

  export PATH="$HOME/.cargo/bin:$PATH"
  if ! command -v cargo >/dev/null 2>&1 && command -v rustup >/dev/null 2>&1; then
    local cargo_bin
    cargo_bin="$(rustup which cargo 2>/dev/null || true)"
    if [[ -n "$cargo_bin" ]]; then
      export PATH="$(dirname "$cargo_bin"):$PATH"
    fi
  fi

  rust_toolchain_ready || die "Rust toolchain is unavailable after setup"
  log "Using $(rustc --version)"
}

ensure_node() {
  command -v node >/dev/null 2>&1 || die "Node.js is missing; install Node.js 22.12+, 24.x, or 26+"
  command -v npm >/dev/null 2>&1 || die "npm is missing; install npm"
  if ! node -e 'const [major, minor] = process.versions.node.split(".").map(Number); const ok = (major === 22 && minor >= 12) || major === 24 || major >= 26; process.exit(ok ? 0 : 1);'; then
    die "Node.js $(node --version) is unsupported; install Node.js 22.12+, 24.x, or 26+"
  fi
  log "Using Node.js $(node --version) and npm $(npm --version)"
}

install_file() {
  local mode="$1"
  local src="$2"
  local dest="$3"
  local dest_dir
  dest_dir="$(dirname "$dest")"

  if [[ "$dest" == "$HOME"/* ]] || { [[ -d "$dest_dir" ]] && [[ -w "$dest_dir" ]]; }; then
    install -Dm"$mode" "$src" "$dest"
  else
    run_as_root install -Dm"$mode" "$src" "$dest"
  fi
}

install_app() {
  local binary="$ROOT_DIR/src-tauri/target/release/syswatch"
  [[ -x "$binary" ]] || die "release binary not found at $binary"

  local bindir="$PREFIX/bin"
  local sharedir="$PREFIX/share"
  local icondir="$sharedir/icons/hicolor"

  log "Installing SysWatch into $PREFIX (sudo may prompt)..."
  install_file 755 "$binary" "$bindir/syswatch"
  install_file 644 "$ROOT_DIR/src-tauri/icons/32x32.png" "$icondir/32x32/apps/syswatch.png"
  install_file 644 "$ROOT_DIR/src-tauri/icons/128x128.png" "$icondir/128x128/apps/syswatch.png"
  install_file 644 "$ROOT_DIR/src-tauri/icons/128x128@2x.png" "$icondir/256x256/apps/syswatch.png"
  install_file 644 "$ROOT_DIR/src-tauri/icons/icon.png" "$icondir/512x512/apps/syswatch.png"

  local desktop_file
  desktop_file="$(mktemp)"
  cat > "$desktop_file" <<EOF
[Desktop Entry]
Type=Application
Name=SysWatch
Comment=Linux system and network observability suite
Exec=$bindir/syswatch
TryExec=$bindir/syswatch
Icon=syswatch
Terminal=false
Categories=System;Monitor;
Keywords=system;monitor;network;performance;
StartupWMClass=syswatch
EOF
  install_file 644 "$desktop_file" "$sharedir/applications/syswatch.desktop"
  rm -f "$desktop_file"

  if command -v update-desktop-database >/dev/null 2>&1; then
    if [[ "$sharedir" == "$HOME"/* ]] || [[ -w "$sharedir/applications" ]]; then
      update-desktop-database "$sharedir/applications" >/dev/null 2>&1 || true
    else
      run_as_root update-desktop-database "$sharedir/applications" >/dev/null 2>&1 || true
    fi
  fi
  if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    if [[ "$sharedir" == "$HOME"/* ]] || [[ -w "$icondir" ]]; then
      gtk-update-icon-cache -q -t "$icondir" >/dev/null 2>&1 || true
    else
      run_as_root gtk-update-icon-cache -q -t "$icondir" >/dev/null 2>&1 || true
    fi
  fi

  log "Installed. Launch SysWatch from your app launcher or run: $bindir/syswatch"
}

if [[ $SKIP_DEPS -eq 0 ]]; then
  install_prereqs
else
  log "Skipping system prerequisite installation (--skip-deps)."
fi

if [[ $DEPS_ONLY -eq 1 ]]; then
  log "System prerequisites installed."
  exit 0
fi

ensure_rust
ensure_node

if ! command -v espeak-ng >/dev/null 2>&1; then
  warn "espeak-ng was not found; RAM Guardian voice warnings will need a TTS engine or custom voice command."
fi

log "Installing frontend dependencies..."
npm ci --no-audit --no-fund

log "Building SysWatch (release)..."
npm run tauri build -- --no-bundle

if [[ $NO_INSTALL -eq 1 ]]; then
  log "Build complete; skipping installation (--no-install)."
  exit 0
fi

install_app
