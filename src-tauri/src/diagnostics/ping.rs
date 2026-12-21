use crate::models::PingResult;
use std::process::Command;
use std::time::Instant;

pub async fn run_ping(target: String, count: u32) -> PingResult {
    let target_sanitized = target.trim().to_string();
    if target_sanitized.is_empty() {
        return PingResult {
            target,
            success: false,
            count,
            transmitted: 0,
            received: 0,
            packet_loss_percent: 100.0,
            min_rtt_ms: None,
            max_rtt_ms: None,
            avg_rtt_ms: None,
            rtts_ms: vec![],
            error: Some("Target cannot be empty.".to_string()),
        };
    }

    let count_clamped = count.clamp(1, 10);
    let start = Instant::now();

    let output_result = tokio::task::spawn_blocking(move || {
        Command::new("ping")
            .arg("-c")
            .arg(count_clamped.to_string())
            .arg("-W")
            .arg("3")
            .arg(&target_sanitized)
            .output()
    })
    .await;

    let _duration = start.elapsed();

    match output_result {
        Ok(Ok(output)) => {
            let stdout = String::from_utf8_lossy(&output.stdout);
            let stderr = String::from_utf8_lossy(&output.stderr);

            let transmitted = count_clamped;
            let mut received = 0;
            let mut packet_loss = 100.0;
            let mut rtts = Vec::new();

            for line in stdout.lines() {
                if line.contains("packet loss") {
                    if let Some(loss_idx) = line.find('%') {
                        let substr = &line[..loss_idx];
                        if let Some(space_idx) = substr.rfind(' ') {
                            if let Ok(loss) = substr[space_idx + 1..].trim().parse::<f64>() {
                                packet_loss = loss;
                            }
                        }
                    }
                }
                if line.contains("rtt min/avg/max") || line.contains("round-trip min/avg/max") {
                    // summary line parsed below if needed
                }
                if let Some(time_idx) = line.find("time=") {
                    let rest = &line[time_idx + 5..];
                    if let Some(space_idx) = rest.find(' ') {
                        if let Ok(rtt) = rest[..space_idx].trim().parse::<f64>() {
                            rtts.push(rtt);
                            received += 1;
                        }
                    }
                }
            }

            // If stdout didn't give packet counts directly, compute from rtts
            if received == 0 && !rtts.is_empty() {
                received = rtts.len() as u32;
            }
            if received > 0 && packet_loss == 100.0 && transmitted > 0 {
                packet_loss = ((transmitted - received) as f64 / transmitted as f64) * 100.0;
            }

            let min_rtt = rtts
                .iter()
                .cloned()
                .min_by(|a, b| a.partial_cmp(b).unwrap());
            let max_rtt = rtts
                .iter()
                .cloned()
                .max_by(|a, b| a.partial_cmp(b).unwrap());
            let avg_rtt = if !rtts.is_empty() {
                Some(rtts.iter().sum::<f64>() / rtts.len() as f64)
            } else {
                None
            };

            let success = output.status.success() && received > 0;
            let error = if !success && !stderr.trim().is_empty() {
                Some(stderr.trim().to_string())
            } else if !success {
                Some(format!("Ping failed for target '{}'.", target))
            } else {
                None
            };

            PingResult {
                target,
                success,
                count: count_clamped,
                transmitted,
                received,
                packet_loss_percent: packet_loss,
                min_rtt_ms: min_rtt,
                max_rtt_ms: max_rtt,
                avg_rtt_ms: avg_rtt,
                rtts_ms: rtts,
                error,
            }
        }
        Ok(Err(e)) => PingResult {
            target,
            success: false,
            count: count_clamped,
            transmitted: count_clamped,
            received: 0,
            packet_loss_percent: 100.0,
            min_rtt_ms: None,
            max_rtt_ms: None,
            avg_rtt_ms: None,
            rtts_ms: vec![],
            error: Some(format!("Failed to execute ping command: {}", e)),
        },
        Err(e) => PingResult {
            target,
            success: false,
            count: count_clamped,
            transmitted: count_clamped,
            received: 0,
            packet_loss_percent: 100.0,
            min_rtt_ms: None,
            max_rtt_ms: None,
            avg_rtt_ms: None,
            rtts_ms: vec![],
            error: Some(format!("Ping task panicked: {}", e)),
        },
    }
}
