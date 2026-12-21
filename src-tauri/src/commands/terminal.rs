use std::process::Command;
use tokio::time::{timeout, Duration};

#[tauri::command(async)]
pub async fn execute_terminal_command(command: String) -> Result<String, String> {
    let cmd_trimmed = command.trim().to_string();
    if cmd_trimmed.is_empty() {
        return Ok(String::new());
    }

    // Enforce a 30-second timeout to prevent hanging commands
    let execution_future = tokio::task::spawn_blocking(move || {
        Command::new("sh").arg("-c").arg(&cmd_trimmed).output()
    });

    match timeout(Duration::from_secs(30), execution_future).await {
        Ok(Ok(Ok(output))) => {
            let stdout = String::from_utf8_lossy(&output.stdout);
            let stderr = String::from_utf8_lossy(&output.stderr);
            let combined = format!("{}{}", stdout, stderr);
            if combined.trim().is_empty() && output.status.success() {
                Ok("Command executed successfully (no output).".to_string())
            } else {
                Ok(combined)
            }
        }
        Ok(Ok(Err(e))) => Err(format!("Failed to execute command: {}", e)),
        Ok(Err(e)) => Err(format!("Terminal task panicked: {}", e)),
        Err(_) => Err("Command timed out after 30 seconds.".to_string()),
    }
}

#[tauri::command(async)]
pub async fn is_opencode_running() -> bool {
    let output_result = tokio::task::spawn_blocking(move || {
        Command::new("pgrep").arg("-x").arg("opencode").output()
    })
    .await;

    match output_result {
        Ok(Ok(output)) => output.status.success(),
        _ => {
            // Fallback: check ps aux or pgrep -f
            let fallback = tokio::task::spawn_blocking(move || {
                Command::new("pgrep").arg("-f").arg("opencode").output()
            });
            match fallback.await {
                Ok(Ok(out)) => out.status.success(),
                _ => false,
            }
        }
    }
}
