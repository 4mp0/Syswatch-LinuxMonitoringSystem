use std::fs;
use std::io::IsTerminal;

use crate::errors::{AppError, AppResult};

const PROC_UPTIME: &str = "/proc/uptime";
const PROC_OSRELEASE: &str = "/proc/sys/kernel/osrelease";
const PROC_HOSTNAME: &str = "/proc/sys/kernel/hostname";
const ETC_OS_RELEASE: &str = "/etc/os-release";

/// Reads the system uptime in whole seconds from `/proc/uptime`.
pub fn uptime_seconds() -> AppResult<u64> {
    let raw = fs::read_to_string(PROC_UPTIME)
        .map_err(|err| AppError::SystemInfo(format!("cannot read {PROC_UPTIME}: {err}")))?;

    parse_uptime_seconds(&raw)
        .ok_or_else(|| AppError::SystemInfo(format!("cannot parse {PROC_UPTIME}")))
}

/// Kernel release string, for example `6.18.0-arch`.
pub fn kernel_version() -> String {
    read_trimmed(PROC_OSRELEASE).unwrap_or_else(|| "unknown".to_string())
}

/// Hostname from the kernel; falls back to `$HOSTNAME`.
pub fn hostname() -> String {
    read_trimmed(PROC_HOSTNAME)
        .or_else(|| {
            std::env::var("HOSTNAME")
                .ok()
                .filter(|value| !value.trim().is_empty())
        })
        .unwrap_or_else(|| "unknown".to_string())
}

/// Human-readable distribution name from `/etc/os-release`, falling back to
/// the compile-time OS identifier.
pub fn operating_system() -> String {
    fs::read_to_string(ETC_OS_RELEASE)
        .ok()
        .and_then(|contents| parse_os_pretty_name(&contents))
        .unwrap_or_else(|| std::env::consts::OS.to_string())
}

fn read_trimmed(path: &str) -> Option<String> {
    fs::read_to_string(path)
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

/// Parses the first field of `/proc/uptime` (`<seconds>.<centiseconds>`) into whole seconds.
pub fn parse_uptime_seconds(raw: &str) -> Option<u64> {
    let first = raw.split_whitespace().next()?;
    let seconds: f64 = first.parse().ok()?;
    if !seconds.is_finite() || seconds < 0.0 {
        return None;
    }
    Some(seconds.floor() as u64)
}

/// Extracts `PRETTY_NAME` (or `NAME`) from os-release formatted text.
pub fn parse_os_pretty_name(raw: &str) -> Option<String> {
    let mut fallback_name: Option<String> = None;

    for line in raw.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        let value = unquote(value.trim());
        if value.is_empty() {
            continue;
        }
        match key.trim() {
            "PRETTY_NAME" => return Some(value),
            "NAME" => fallback_name = Some(value),
            _ => {}
        }
    }

    fallback_name
}

fn unquote(value: &str) -> String {
    let bytes = value.as_bytes();
    if bytes.len() >= 2 {
        let first = bytes[0];
        let last = bytes[bytes.len() - 1];
        if (first == b'"' && last == b'"') || (first == b'\'' && last == b'\'') {
            return value[1..value.len() - 1].to_string();
        }
    }
    value.to_string()
}

/// ANSI colour is only useful when stdout is attached to a terminal.
pub(crate) fn stdout_is_terminal() -> bool {
    std::io::stdout().is_terminal()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_proc_uptime() {
        assert_eq!(parse_uptime_seconds("12345.67 23456.78\n"), Some(12345));
        assert_eq!(parse_uptime_seconds("0.50 0.25"), Some(0));
    }

    #[test]
    fn rejects_invalid_uptime() {
        assert_eq!(parse_uptime_seconds(""), None);
        assert_eq!(parse_uptime_seconds("abc 1.0"), None);
        assert_eq!(parse_uptime_seconds("-1.0 2.0"), None);
        assert_eq!(parse_uptime_seconds("NaN 1.0"), None);
        assert_eq!(parse_uptime_seconds("inf 1.0"), None);
    }

    #[test]
    fn parses_quoted_pretty_name() {
        let raw = "NAME=\"Arch Linux\"\nPRETTY_NAME=\"Arch Linux\"\nID=arch\n";
        assert_eq!(parse_os_pretty_name(raw), Some("Arch Linux".into()));
    }

    #[test]
    fn falls_back_to_name_when_pretty_name_missing() {
        assert_eq!(
            parse_os_pretty_name("NAME=Fedora\nID=fedora\n"),
            Some("Fedora".into())
        );
    }

    #[test]
    fn ignores_comments_and_malformed_lines() {
        let raw = "# comment\nnot a pair\n\nPRETTY_NAME='Debian GNU/Linux'\n";
        assert_eq!(parse_os_pretty_name(raw), Some("Debian GNU/Linux".into()));
    }

    #[test]
    fn returns_none_when_no_name_is_present() {
        assert_eq!(parse_os_pretty_name("ID=arch\nVERSION_ID=1\n"), None);
    }

    /// Exercises the live Linux sources so regressions in the /proc and
    /// /etc/os-release handling surface immediately.
    #[test]
    fn reads_live_linux_system_information() {
        assert!(uptime_seconds().expect("uptime is readable") > 0);
        assert!(!kernel_version().is_empty());
        assert!(!hostname().is_empty());
        assert!(!operating_system().is_empty());
    }
}
