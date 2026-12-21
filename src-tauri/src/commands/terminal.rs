use std::process::Command;

#[tauri::command(async)]
pub async fn execute_terminal_command(command: String) -> Result<String, String> {
    let cmd_trimmed = command.trim().to_string();
    if cmd_trimmed.is_empty() {
        return Ok(String::new());
    }

    let output_result = tokio::task::spawn_blocking(move || {
        Command::new("sh").arg("-c").arg(&cmd_trimmed).output()
    })
    .await;

    match output_result {
        Ok(Ok(output)) => {
            let stdout = String::from_utf8_lossy(&output.stdout);
            let stderr = String::from_utf8_lossy(&output.stderr);
            let combined = format!("{}{}", stdout, stderr);
            if combined.trim().is_empty() && output.status.success() {
                Ok("Command executed successfully (no output).".to_string())
            } else {
                Ok(combined)
            }
        }
        Ok(Err(e)) => Err(format!("Failed to execute command: {}", e)),
        Err(e) => Err(format!("Terminal task panicked: {}", e)),
    }
}

#[tauri::command(async)]
pub async fn is_opencode_running() -> bool {
    let output_result = tokio::task::spawn_blocking(move || {
        Command::new("pgrep").arg("-f").arg("opencode").output()
    })
    .await;

    match output_result {
        Ok(Ok(output)) => output.status.success(),
        _ => false,
    }
}
