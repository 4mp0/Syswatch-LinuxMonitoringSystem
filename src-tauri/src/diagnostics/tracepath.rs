use crate::models::{TraceHop, TracepathResult};
use std::process::Command;

pub async fn run_tracepath(target: String) -> TracepathResult {
    let target_sanitized = target.trim().to_string();
    if target_sanitized.is_empty() {
        return TracepathResult {
            target,
            success: false,
            hops: vec![],
            error: Some("Target cannot be empty.".to_string()),
        };
    }

    let output_result = tokio::task::spawn_blocking(move || {
        Command::new("tracepath")
            .arg("-n")
            .arg(&target_sanitized)
            .output()
    })
    .await;

    match output_result {
        Ok(Ok(output)) => {
            let stdout = String::from_utf8_lossy(&output.stdout);
            let stderr = String::from_utf8_lossy(&output.stderr);

            let mut hops = Vec::new();
            for line in stdout.lines() {
                let line_trimmed = line.trim();
                if line_trimmed.is_empty()
                    || line_trimmed.starts_with(" 1?:")
                    || line_trimmed.contains("too many hops")
                {
                    continue;
                }
                let parts: Vec<&str> = line_trimmed.split_whitespace().collect();
                if parts.len() >= 2 {
                    let hop_str = parts[0].trim_end_matches(':');
                    if let Ok(hop_number) = hop_str.parse::<u32>() {
                        let ip = parts.get(1).map(|s| s.to_string());
                        let mut rtt_ms = None;
                        for part in &parts {
                            if part.ends_with("ms") {
                                if let Ok(val) = part.trim_end_matches("ms").parse::<f64>() {
                                    rtt_ms = Some(val);
                                    break;
                                }
                            }
                        }
                        hops.push(TraceHop {
                            hop_number,
                            host: ip.clone().unwrap_or_else(|| "unknown".to_string()),
                            ip,
                            rtt_ms,
                        });
                    }
                }
            }

            let success = output.status.success() && !hops.is_empty();
            let error = if !success && !stderr.trim().is_empty() {
                Some(stderr.trim().to_string())
            } else if !success {
                Some(format!(
                    "Tracepath failed or returned no hops for '{}'.",
                    target
                ))
            } else {
                None
            };

            TracepathResult {
                target,
                success,
                hops,
                error,
            }
        }
        Ok(Err(e)) => TracepathResult {
            target,
            success: false,
            hops: vec![],
            error: Some(format!(
                "Failed to execute tracepath command (is tracepath installed?): {}",
                e
            )),
        },
        Err(e) => TracepathResult {
            target,
            success: false,
            hops: vec![],
            error: Some(format!("Tracepath task panicked: {}", e)),
        },
    }
}
