use crate::models::TcpResult;
use std::time::Instant;
use tokio::net::TcpStream;
use tokio::time::{timeout, Duration};

pub async fn run_tcp_test(host: String, port: u16, timeout_secs: u64) -> TcpResult {
    let host_trimmed = host.trim().to_string();
    if host_trimmed.is_empty() || port == 0 {
        return TcpResult {
            host,
            port,
            success: false,
            duration_ms: 0,
            error: Some("Host and port must be specified.".to_string()),
        };
    }

    let addr = format!("{}:{}", host_trimmed, port);
    let timeout_duration = Duration::from_secs(timeout_secs.clamp(1, 10));
    let start = Instant::now();

    let connect_future = TcpStream::connect(&addr);

    match timeout(timeout_duration, connect_future).await {
        Ok(Ok(_stream)) => {
            let duration_ms = start.elapsed().as_millis() as u64;
            TcpResult {
                host,
                port,
                success: true,
                duration_ms,
                error: None,
            }
        }
        Ok(Err(e)) => {
            let duration_ms = start.elapsed().as_millis() as u64;
            TcpResult {
                host,
                port,
                success: false,
                duration_ms,
                error: Some(format!("TCP connection failed: {}", e)),
            }
        }
        Err(_) => {
            let duration_ms = start.elapsed().as_millis() as u64;
            TcpResult {
                host,
                port,
                success: false,
                duration_ms,
                error: Some(format!("TCP connection timed out after {}s.", timeout_secs)),
            }
        }
    }
}
