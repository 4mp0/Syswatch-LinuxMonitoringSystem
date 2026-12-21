use crate::models::FirewallStatus;
use std::process::Command;

pub async fn get_firewall_status() -> FirewallStatus {
    let output_result =
        tokio::task::spawn_blocking(|| Command::new("nft").arg("list").arg("ruleset").output())
            .await;

    match output_result {
        Ok(Ok(output)) => {
            let stdout = String::from_utf8_lossy(&output.stdout);
            let stderr = String::from_utf8_lossy(&output.stderr);
            let success = output.status.success();

            let ruleset_summary = if success {
                let lines_count = stdout.lines().count();
                if lines_count > 0 {
                    format!("nftables active ({} ruleset lines)", lines_count)
                } else {
                    "nftables active (empty ruleset)".to_string()
                }
            } else {
                stderr.trim().to_string()
            };

            FirewallStatus {
                active: success,
                backend: "nftables".to_string(),
                ruleset_summary,
                error: if success {
                    None
                } else {
                    Some(stderr.trim().to_string())
                },
            }
        }
        Ok(Err(e)) => FirewallStatus {
            active: false,
            backend: "nftables".to_string(),
            ruleset_summary: "nft binary not found or inaccessible".to_string(),
            error: Some(e.to_string()),
        },
        Err(e) => FirewallStatus {
            active: false,
            backend: "nftables".to_string(),
            ruleset_summary: "Task execution error".to_string(),
            error: Some(e.to_string()),
        },
    }
}
