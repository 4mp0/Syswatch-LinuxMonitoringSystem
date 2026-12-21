use crate::models::{ConnectionInfo, FirewallStatus, ListeningPortInfo, RouteInfo};
use crate::networking::{get_connections, get_listening_ports, get_routing_table};
use crate::security::get_firewall_status as fetch_firewall_status;

#[tauri::command(async)]
pub async fn list_connections() -> Vec<ConnectionInfo> {
    get_connections().await
}

#[tauri::command(async)]
pub async fn list_listening_ports() -> Vec<ListeningPortInfo> {
    get_listening_ports().await
}

#[tauri::command(async)]
pub async fn list_routing_table() -> Vec<RouteInfo> {
    get_routing_table().await
}

#[tauri::command(async)]
pub async fn firewall_status() -> FirewallStatus {
    fetch_firewall_status().await
}
