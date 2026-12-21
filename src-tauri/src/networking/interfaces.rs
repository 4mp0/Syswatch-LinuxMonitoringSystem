use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use if_addrs::{get_if_addrs, IfAddr};

use crate::errors::{AppError, AppResult};
use crate::models::NetworkInterface;

/// sysfs directory exposing one entry per network interface.
pub const SYS_CLASS_NET_PATH: &str = "/sys/class/net";

/// Link metadata discovered from sysfs, `getifaddrs` and optional driver attributes.
#[derive(Debug, Clone, PartialEq)]
pub struct InterfaceMetadata {
    pub name: String,
    pub kind: String,
    pub oper_state: String,
    pub is_up: bool,
    pub is_loopback: bool,
    pub mac_address: Option<String>,
    pub ipv4_addresses: Vec<String>,
    pub ipv6_addresses: Vec<String>,
    pub mtu: Option<u64>,
    pub speed_mbps: Option<u64>,
}

#[derive(Debug, Default, Clone, PartialEq)]
struct AddressSet {
    ipv4: Vec<String>,
    ipv6: Vec<String>,
}

/// Classifies an interface from its sysfs attributes without spawning external
/// tools. Order matters: loopback and wireless are checked before generic
/// virtual/physical detection.
fn classify_interface(
    name: &str,
    sys_type: &str,
    has_wireless: bool,
    has_device: bool,
    path_is_virtual: bool,
) -> &'static str {
    if name == "lo" || sys_type == "772" {
        "Loopback"
    } else if has_wireless {
        "Wireless"
    } else if path_is_virtual || has_virtual_name_prefix(name) {
        "Virtual"
    } else if has_device {
        "Ethernet"
    } else {
        "Unknown"
    }
}

fn has_virtual_name_prefix(name: &str) -> bool {
    const PREFIXES: &[&str] = &[
        "veth",
        "docker",
        "br-",
        "virbr",
        "podman",
        "cni",
        "flannel",
        "tailscale",
        "wg",
        "tun",
        "tap",
        "bond",
        "team",
    ];
    PREFIXES.iter().any(|prefix| name.starts_with(prefix))
}

fn read_trimmed(path: &Path) -> Option<String> {
    fs::read_to_string(path)
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

fn parse_flags_up(flags: Option<&str>) -> bool {
    let Some(raw) = flags else {
        return false;
    };
    let trimmed = raw.trim();
    let hex = trimmed
        .strip_prefix("0x")
        .or_else(|| trimmed.strip_prefix("0X"))
        .unwrap_or(trimmed);
    u64::from_str_radix(hex, 16)
        .map(|value| value & 0x1 != 0)
        .unwrap_or(false)
}

fn parse_mac_address(raw: Option<String>, is_loopback: bool) -> Option<String> {
    if is_loopback {
        return None;
    }
    let mac = raw?;
    let trimmed = mac.trim();
    if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("00:00:00:00:00:00") {
        None
    } else {
        Some(trimmed.to_ascii_lowercase())
    }
}

fn parse_speed_mbps(raw: Option<&str>) -> Option<u64> {
    let value = raw?.trim().parse::<i64>().ok()?;
    // Drivers report -1/EINVAL when speed is unknown (e.g. Wi-Fi or link down).
    (value > 0).then_some(value as u64)
}

fn read_metadata(
    name: &str,
    path: &Path,
    addresses: Option<&AddressSet>,
) -> Option<InterfaceMetadata> {
    if !path.is_dir() {
        return None;
    }

    let sys_type = read_trimmed(&path.join("type")).unwrap_or_default();
    let oper_state = read_trimmed(&path.join("operstate"))
        .unwrap_or_else(|| "unknown".to_string())
        .to_ascii_lowercase();
    let is_loopback = name == "lo" || sys_type == "772";
    let flags_up = parse_flags_up(read_trimmed(&path.join("flags")).as_deref());
    // `operstate` is "unknown" for loopback and some virtual links even when
    // IFF_UP is set; treat those as up when the flags say so.
    let is_up = oper_state == "up" || (oper_state == "unknown" && flags_up);

    let canonical = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let path_is_virtual = canonical
        .components()
        .any(|component| component.as_os_str() == "virtual");
    let has_wireless = path.join("wireless").exists() || path.join("phy80211").exists();
    let has_device = path.join("device").exists();

    let kind = classify_interface(name, &sys_type, has_wireless, has_device, path_is_virtual);

    let speed_raw = read_trimmed(&path.join("speed"));
    let mtu = read_trimmed(&path.join("mtu")).and_then(|value| value.parse::<u64>().ok());
    let mac_address = parse_mac_address(read_trimmed(&path.join("address")), is_loopback);

    Some(InterfaceMetadata {
        name: name.to_string(),
        kind: kind.to_string(),
        oper_state,
        is_up,
        is_loopback,
        mac_address,
        ipv4_addresses: addresses.map(|set| set.ipv4.clone()).unwrap_or_default(),
        ipv6_addresses: addresses.map(|set| set.ipv6.clone()).unwrap_or_default(),
        mtu,
        speed_mbps: parse_speed_mbps(speed_raw.as_deref()),
    })
}

/// Collects IPv4/IPv6 addresses from the OS interface list, keyed by name.
fn collect_addresses() -> HashMap<String, AddressSet> {
    let mut addresses: HashMap<String, AddressSet> = HashMap::new();
    match get_if_addrs() {
        Ok(interfaces) => {
            for interface in interfaces {
                let entry = addresses.entry(interface.name).or_default();
                match interface.addr {
                    IfAddr::V4(addr) => {
                        entry.ipv4.push(format!("{}/{}", addr.ip, addr.prefixlen));
                    }
                    IfAddr::V6(addr) => {
                        entry.ipv6.push(format!("{}/{}", addr.ip, addr.prefixlen));
                    }
                }
            }
        }
        Err(error) => {
            tracing::warn!(error = ?error, "failed to enumerate interface addresses");
        }
    }

    for set in addresses.values_mut() {
        set.ipv4.sort();
        set.ipv4.dedup();
        set.ipv6.sort();
        set.ipv6.dedup();
    }
    addresses
}

/// Discovers every interface in `/sys/class/net` and attaches its addresses.
pub fn discover_metadata() -> AppResult<Vec<InterfaceMetadata>> {
    let addresses = collect_addresses();
    discover_metadata_in(Path::new(SYS_CLASS_NET_PATH), &addresses)
}

fn discover_metadata_in(
    root: &Path,
    addresses: &HashMap<String, AddressSet>,
) -> AppResult<Vec<InterfaceMetadata>> {
    let entries = fs::read_dir(root).map_err(|error| {
        AppError::Network(format!(
            "failed to read network interfaces from {}: {error}",
            root.display()
        ))
    })?;

    let mut interfaces = Vec::new();
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.is_empty() {
            continue;
        }
        let path: PathBuf = entry.path();
        if let Some(metadata) = read_metadata(&name, &path, addresses.get(&name)) {
            interfaces.push(metadata);
        }
    }

    // Active non-loopback interfaces first, then down interfaces, then loopback.
    interfaces.sort_by(|a, b| {
        a.is_loopback
            .cmp(&b.is_loopback)
            .then_with(|| b.is_up.cmp(&a.is_up))
            .then_with(|| a.name.cmp(&b.name))
    });
    Ok(interfaces)
}

/// Chooses the most relevant active non-loopback interface: prefers one with
/// an IPv4 address, then the highest cumulative traffic, then name.
pub fn select_primary_interface(interfaces: &[NetworkInterface]) -> Option<String> {
    interfaces
        .iter()
        .filter(|interface| !interface.is_loopback && interface.is_up)
        .min_by(|a, b| {
            let a_has_no_ipv4 = a.ipv4_addresses.is_empty();
            let b_has_no_ipv4 = b.ipv4_addresses.is_empty();
            a_has_no_ipv4
                .cmp(&b_has_no_ipv4)
                .then_with(|| {
                    b.rx_bytes
                        .saturating_add(b.tx_bytes)
                        .cmp(&a.rx_bytes.saturating_add(a.tx_bytes))
                })
                .then_with(|| a.name.cmp(&b.name))
        })
        .map(|interface| interface.name.clone())
}

#[cfg(test)]
mod tests {
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::*;

    fn temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!(
            "syswatch-net-iface-{label}-{}-{nanos}",
            std::process::id()
        ));
        fs::create_dir_all(&dir).expect("create temp dir");
        dir
    }

    fn write_file(path: &Path, contents: &str) {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).expect("create parent");
        }
        fs::write(path, contents).expect("write fixture");
    }

    #[test]
    fn classifies_interface_kinds_in_priority_order() {
        assert_eq!(
            classify_interface("lo", "772", false, false, true),
            "Loopback"
        );
        assert_eq!(
            classify_interface("wlan0", "1", true, true, false),
            "Wireless"
        );
        assert_eq!(
            classify_interface("veth1234", "1", false, false, false),
            "Virtual"
        );
        assert_eq!(
            classify_interface("enp3s0f0", "1", false, true, false),
            "Ethernet"
        );
        assert_eq!(
            classify_interface("mystery0", "1", false, false, false),
            "Unknown"
        );
        // A physical ethernet device inside a virtual path still resolves to virtual.
        assert_eq!(
            classify_interface("eth0", "1", false, true, true),
            "Virtual"
        );
    }

    #[test]
    fn parses_mac_flags_and_speed_gracefully() {
        assert_eq!(
            parse_mac_address(Some("48:5F:99:47:22:67\n".into()), false),
            Some("48:5f:99:47:22:67".into())
        );
        assert_eq!(
            parse_mac_address(Some("00:00:00:00:00:00".into()), false),
            None
        );
        assert_eq!(
            parse_mac_address(Some("aa:bb:cc:dd:ee:ff".into()), true),
            None
        );
        assert_eq!(parse_mac_address(None, false), None);

        assert!(parse_flags_up(Some("0x1003")));
        assert!(parse_flags_up(Some("0x9")));
        assert!(!parse_flags_up(Some("0x1002")));
        assert!(!parse_flags_up(Some("not-hex")));
        assert!(!parse_flags_up(None));

        assert_eq!(parse_speed_mbps(Some("1000")), Some(1000));
        assert_eq!(parse_speed_mbps(Some("-1")), None);
        assert_eq!(parse_speed_mbps(Some("0")), None);
        assert_eq!(parse_speed_mbps(None), None);
    }

    #[test]
    fn discovers_sysfs_interfaces_with_metadata_and_ordering() {
        let root = temp_dir("sysfs");

        let wlan = root.join("wlan0");
        write_file(&wlan.join("type"), "1\n");
        write_file(&wlan.join("operstate"), "up\n");
        write_file(&wlan.join("flags"), "0x1003\n");
        write_file(&wlan.join("address"), "48:5F:99:47:22:67\n");
        write_file(&wlan.join("mtu"), "1500\n");
        write_file(&wlan.join("speed"), "-1\n");
        fs::create_dir_all(wlan.join("phy80211")).expect("create phy80211");
        fs::create_dir_all(wlan.join("device")).expect("create device");

        let eth = root.join("enp3s0f0");
        write_file(&eth.join("type"), "1\n");
        write_file(&eth.join("operstate"), "down\n");
        write_file(&eth.join("flags"), "0x1003\n");
        write_file(&eth.join("address"), "e8:6a:64:54:0e:4d\n");
        write_file(&eth.join("mtu"), "1500\n");
        write_file(&eth.join("speed"), "1000\n");
        fs::create_dir_all(eth.join("device")).expect("create device");

        let lo = root.join("lo");
        write_file(&lo.join("type"), "772\n");
        write_file(&lo.join("operstate"), "unknown\n");
        write_file(&lo.join("flags"), "0x9\n");
        write_file(&lo.join("address"), "00:00:00:00:00:00\n");
        write_file(&lo.join("mtu"), "65536\n");

        let mut addresses = HashMap::new();
        addresses.insert(
            "wlan0".to_string(),
            AddressSet {
                ipv4: vec!["192.168.1.42/24".into()],
                ipv6: vec!["fe80::1/64".into()],
            },
        );
        addresses.insert(
            "lo".to_string(),
            AddressSet {
                ipv4: vec!["127.0.0.1/8".into()],
                ipv6: vec!["::1/128".into()],
            },
        );

        let interfaces = discover_metadata_in(&root, &addresses).expect("discovers interfaces");
        let names: Vec<&str> = interfaces.iter().map(|item| item.name.as_str()).collect();
        assert_eq!(names, vec!["wlan0", "enp3s0f0", "lo"]);

        let wlan0 = &interfaces[0];
        assert_eq!(wlan0.kind, "Wireless");
        assert_eq!(wlan0.oper_state, "up");
        assert!(wlan0.is_up);
        assert!(!wlan0.is_loopback);
        assert_eq!(wlan0.mac_address.as_deref(), Some("48:5f:99:47:22:67"));
        assert_eq!(wlan0.ipv4_addresses, vec!["192.168.1.42/24"]);
        assert_eq!(wlan0.ipv6_addresses, vec!["fe80::1/64"]);
        assert_eq!(wlan0.mtu, Some(1500));
        assert_eq!(wlan0.speed_mbps, None);

        let enp = &interfaces[1];
        assert_eq!(enp.kind, "Ethernet");
        assert!(!enp.is_up);
        assert_eq!(enp.speed_mbps, Some(1000));
        assert!(enp.ipv4_addresses.is_empty());

        let loopback = &interfaces[2];
        assert_eq!(loopback.kind, "Loopback");
        assert!(
            loopback.is_up,
            "loopback is up via IFF_UP even with unknown operstate"
        );
        assert!(loopback.is_loopback);
        assert_eq!(loopback.mac_address, None);
        assert_eq!(loopback.mtu, Some(65536));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn reports_an_error_when_sysfs_cannot_be_read() {
        let missing = std::env::temp_dir().join(format!(
            "syswatch-net-missing-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|duration| duration.as_nanos())
                .unwrap_or(0)
        ));
        let error = discover_metadata_in(&missing, &HashMap::new()).expect_err("must fail");
        assert!(matches!(error, AppError::Network(_)));
    }

    fn interface(
        name: &str,
        is_loopback: bool,
        is_up: bool,
        ipv4: &[&str],
        rx_bytes: u64,
        tx_bytes: u64,
    ) -> NetworkInterface {
        NetworkInterface {
            name: name.into(),
            kind: if is_loopback { "Loopback" } else { "Ethernet" }.into(),
            oper_state: if is_up { "up" } else { "down" }.into(),
            is_up,
            is_loopback,
            mac_address: None,
            ipv4_addresses: ipv4.iter().map(|value| (*value).to_string()).collect(),
            ipv6_addresses: vec![],
            mtu: Some(1500),
            speed_mbps: None,
            rx_bytes,
            tx_bytes,
            rx_packets: 0,
            tx_packets: 0,
            rx_errors: 0,
            tx_errors: 0,
            rx_dropped: 0,
            tx_dropped: 0,
            rx_bytes_per_second: 0,
            tx_bytes_per_second: 0,
        }
    }

    #[test]
    fn selects_primary_interface_preferring_up_ipv4_then_traffic() {
        let interfaces = vec![
            interface("lo", true, true, &["127.0.0.1/8"], 1_000_000, 1_000_000),
            interface("eth0", false, true, &[], 900, 900),
            interface("eth1", false, true, &["10.0.0.5/24"], 100, 100),
            interface("wlan0", false, true, &["192.168.1.42/24"], 500, 500),
            interface("eth2", false, false, &["10.1.0.5/24"], 99_999, 99_999),
        ];
        assert_eq!(
            select_primary_interface(&interfaces).as_deref(),
            Some("wlan0")
        );

        // Ties resolve alphabetically; interfaces without IPv4 are only a fallback.
        let without_ipv4 = vec![
            interface("eth0", false, true, &[], 0, 0),
            interface("eth1", false, true, &[], 0, 0),
        ];
        assert_eq!(
            select_primary_interface(&without_ipv4).as_deref(),
            Some("eth0")
        );

        let only_loopback_and_down = vec![
            interface("lo", true, true, &["127.0.0.1/8"], 100, 100),
            interface("eth0", false, false, &[], 100, 100),
        ];
        assert_eq!(select_primary_interface(&only_loopback_and_down), None);
    }
}
