use crate::models::{ConnectionInfo, ListeningPortInfo};
use std::process::Command;

pub async fn get_connections() -> Vec<ConnectionInfo> {
    // Try running `ss -tuna -H` or parsing /proc/net/tcp
    let output_result =
        tokio::task::spawn_blocking(|| Command::new("ss").arg("-tuna").arg("-H").output()).await;

    let mut connections = Vec::new();

    if let Ok(Ok(output)) = output_result {
        let stdout = String::from_utf8_lossy(&output.stdout);
        for line in stdout.lines() {
            let parts: Vec<&str> = line.split_whitespace().collect();
            if parts.len() >= 5 {
                let proto = parts[0].to_uppercase();
                let state = parts[1].to_string();
                let local = parts[3];
                let remote = parts[4];

                let (local_addr, local_port) = split_addr_port(local);
                let (remote_addr, remote_port) = split_addr_port(remote);

                connections.push(ConnectionInfo {
                    protocol: proto,
                    local_address: local_addr,
                    local_port,
                    remote_address: remote_addr,
                    remote_port,
                    state,
                    pid: None,
                    process_name: None,
                });
            }
        }
    }

    connections
}

pub async fn get_listening_ports() -> Vec<ListeningPortInfo> {
    let output_result =
        tokio::task::spawn_blocking(|| Command::new("ss").arg("-tulpn").arg("-H").output()).await;

    let mut ports = Vec::new();

    if let Ok(Ok(output)) = output_result {
        let stdout = String::from_utf8_lossy(&output.stdout);
        for line in stdout.lines() {
            let parts: Vec<&str> = line.split_whitespace().collect();
            if parts.len() >= 5 {
                let proto = parts[0].to_uppercase();
                let local = parts[4];
                let (addr, port) = split_addr_port(local);

                // extract process info if present (e.g. users:(("syswatch",pid=1234,fd=3)))
                let mut pid = None;
                let mut process_name = None;
                for part in &parts {
                    if part.contains("users:(") {
                        if let Some(start) = part.find("((\"") {
                            let rest = &part[start + 3..];
                            if let Some(end) = rest.find('"') {
                                process_name = Some(rest[..end].to_string());
                            }
                        }
                        if let Some(p_idx) = part.find("pid=") {
                            let rest = &part[p_idx + 4..];
                            let p_str: String =
                                rest.chars().take_while(|c| c.is_ascii_digit()).collect();
                            if let Ok(p) = p_str.parse::<u32>() {
                                pid = Some(p);
                            }
                        }
                    }
                }

                ports.push(ListeningPortInfo {
                    protocol: proto,
                    address: addr,
                    port,
                    pid,
                    process_name,
                });
            }
        }
    }

    ports
}

fn split_addr_port(s: &str) -> (String, u16) {
    if let Some(idx) = s.rfind(':') {
        let addr = s[..idx].trim_matches('[').trim_matches(']').to_string();
        let port_str = &s[idx + 1..];
        let port = port_str.parse::<u16>().unwrap_or(0);
        (addr, port)
    } else {
        (s.to_string(), 0)
    }
}
