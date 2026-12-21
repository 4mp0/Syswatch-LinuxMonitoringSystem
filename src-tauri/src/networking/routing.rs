use crate::models::RouteInfo;
use std::process::Command;

pub async fn get_routing_table() -> Vec<RouteInfo> {
    let output_result =
        tokio::task::spawn_blocking(|| Command::new("ip").arg("route").output()).await;

    let mut routes = Vec::new();

    if let Ok(Ok(output)) = output_result {
        let stdout = String::from_utf8_lossy(&output.stdout);
        for line in stdout.lines() {
            let parts: Vec<&str> = line.split_whitespace().collect();
            if parts.is_empty() {
                continue;
            }

            let mut destination = parts[0].to_string();
            if destination == "default" {
                destination = "0.0.0.0/0".to_string();
            }

            let mut gateway = "—".to_string();
            let mut iface = "—".to_string();
            let mut metric = 0;
            let flags = "UP".to_string();

            let mut i = 1;
            while i < parts.len() {
                if parts[i] == "via" && i + 1 < parts.len() {
                    gateway = parts[i + 1].to_string();
                    i += 2;
                } else if parts[i] == "dev" && i + 1 < parts.len() {
                    iface = parts[i + 1].to_string();
                    i += 2;
                } else if parts[i] == "metric" && i + 1 < parts.len() {
                    metric = parts[i + 1].parse::<i32>().unwrap_or(0);
                    i += 2;
                } else {
                    i += 1;
                }
            }

            routes.push(RouteInfo {
                destination,
                gateway,
                netmask: "—".to_string(),
                flags,
                metric,
                iface,
            });
        }
    }

    routes
}
