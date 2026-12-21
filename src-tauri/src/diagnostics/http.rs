use crate::models::HttpResult;
use reqwest::Client;
use std::time::{Duration, Instant};

pub async fn run_http_check(url: String, timeout_secs: u64) -> HttpResult {
    let url_trimmed = url.trim().to_string();
    if url_trimmed.is_empty() {
        return HttpResult {
            url,
            success: false,
            status_code: None,
            status_text: None,
            duration_ms: 0,
            error: Some("URL cannot be empty.".to_string()),
        };
    }

    let parsed_url = if !url_trimmed.starts_with("http://") && !url_trimmed.starts_with("https://")
    {
        format!("https://{}", url_trimmed)
    } else {
        url_trimmed
    };

    let client = match Client::builder()
        .timeout(Duration::from_secs(timeout_secs.clamp(1, 15)))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            return HttpResult {
                url,
                success: false,
                status_code: None,
                status_text: None,
                duration_ms: 0,
                error: Some(format!("Failed to build HTTP client: {}", e)),
            }
        }
    };

    let start = Instant::now();
    match client.get(&parsed_url).send().await {
        Ok(response) => {
            let duration_ms = start.elapsed().as_millis() as u64;
            let status = response.status();
            let status_code = status.as_u16();
            let status_text = status.canonical_reason().unwrap_or("Unknown").to_string();
            let success = status.is_success() || status.is_redirection() || status.as_u16() < 500;

            HttpResult {
                url,
                success,
                status_code: Some(status_code),
                status_text: Some(status_text),
                duration_ms,
                error: if success {
                    None
                } else {
                    Some(format!("HTTP status code {}", status_code))
                },
            }
        }
        Err(e) => {
            let duration_ms = start.elapsed().as_millis() as u64;
            HttpResult {
                url,
                success: false,
                status_code: None,
                status_text: None,
                duration_ms,
                error: Some(format!("HTTP request failed: {}", e)),
            }
        }
    }
}
