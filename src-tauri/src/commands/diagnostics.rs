use crate::diagnostics::{run_dns_lookup, run_http_check, run_ping, run_tcp_test, run_tracepath};
use crate::models::{DnsResult, HttpResult, PingResult, TcpResult, TracepathResult};

#[tauri::command(async)]
pub async fn ping_target(target: String, count: Option<u32>) -> PingResult {
    run_ping(target, count.unwrap_or(4)).await
}

#[tauri::command(async)]
pub async fn dns_lookup(query: String, record_type: Option<String>) -> DnsResult {
    run_dns_lookup(query, record_type.unwrap_or_else(|| "A".to_string())).await
}

#[tauri::command(async)]
pub async fn tcp_test(host: String, port: u16, timeout_secs: Option<u64>) -> TcpResult {
    run_tcp_test(host, port, timeout_secs.unwrap_or(3)).await
}

#[tauri::command(async)]
pub async fn http_check(url: String, timeout_secs: Option<u64>) -> HttpResult {
    run_http_check(url, timeout_secs.unwrap_or(5)).await
}

#[tauri::command(async)]
pub async fn tracepath_target(target: String) -> TracepathResult {
    run_tracepath(target).await
}
