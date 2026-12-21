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

            let trimmed_err = stderr.trim();
            let is_permission_error = trimmed_err.contains("Operation not permitted")
                || trimmed_err.contains("must be root")
                || trimmed_err.contains("Permission denied");

            let ruleset_summary = if success {
                let lines_count = stdout.lines().count();
                if lines_count > 0 {
                    format!("nftables active ({} ruleset lines)", lines_count)
                } else {
                    "nftables active (empty ruleset)".to_string()
                }
            } else if is_permission_error {
                "Requires root privileges (nftables ruleset inspection is restricted)".to_string()
            } else {
                trimmed_err.to_string()
            };

            FirewallStatus {
                active: success,
                backend: "nftables".to_string(),
                ruleset_summary,
                error: if success || is_permission_error {
                    None
                } else {
                    Some(trimmed_err.to_string())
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
