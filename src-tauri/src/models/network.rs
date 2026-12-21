use serde::Serialize;

use super::system::HistoryPoint;

/// One network interface with link metadata, addresses, cumulative counters
/// and throughput derived from the previous sample.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkInterface {
    pub name: String,
    /// Human-readable classification: Loopback, Wireless, Ethernet, Virtual or Unknown.
    pub kind: String,
    /// Kernel operational state from `/sys/class/net/<name>/operstate`.
    pub oper_state: String,
    pub is_up: bool,
    pub is_loopback: bool,
    pub mac_address: Option<String>,
    /// IPv4 addresses in CIDR notation (e.g. `192.168.1.10/24`).
    pub ipv4_addresses: Vec<String>,
    /// IPv6 addresses in CIDR notation.
    pub ipv6_addresses: Vec<String>,
    pub mtu: Option<u64>,
    /// Link speed in megabits per second when the driver reports one.
    pub speed_mbps: Option<u64>,
    pub rx_bytes: u64,
    pub tx_bytes: u64,
    pub rx_packets: u64,
    pub tx_packets: u64,
    pub rx_errors: u64,
    pub tx_errors: u64,
    pub rx_dropped: u64,
    pub tx_dropped: u64,
    pub rx_bytes_per_second: u64,
    pub tx_bytes_per_second: u64,
}

/// Aggregate counters across all non-loopback interfaces.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkTotals {
    pub rx_bytes: u64,
    pub tx_bytes: u64,
    pub rx_packets: u64,
    pub tx_packets: u64,
    pub rx_errors: u64,
    pub tx_errors: u64,
    pub rx_dropped: u64,
    pub tx_dropped: u64,
    pub rx_bytes_per_second: u64,
    pub tx_bytes_per_second: u64,
}

/// Point-in-time view of every network interface and aggregate throughput.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkSnapshot {
    pub interfaces: Vec<NetworkInterface>,
    pub totals: NetworkTotals,
    /// Best active non-loopback interface (prefers IPv4, then total traffic).
    pub primary_interface: Option<String>,
    pub timestamp_ms: u64,
}

/// In-memory aggregate traffic history (oldest sample first). Values are bytes per second.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkHistory {
    pub download_bytes_per_second: Vec<HistoryPoint>,
    pub upload_bytes_per_second: Vec<HistoryPoint>,
}
