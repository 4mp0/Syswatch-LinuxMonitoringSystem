use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
}

pub async fn check_github_update() -> Result<UpdateInfo, String> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let url = "https://api.github.com/repos/4mp0/LinuxMonitoringSystem/releases/latest";

    let client = reqwest::Client::builder()
        .user_agent(format!("SysWatch/{}", current_version))
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .map_err(|e| e.to_string())?;

    #[derive(Deserialize)]
    struct GithubRelease {
        tag_name: String,
        html_url: String,
    }

    let response = client.get(url).send().await;
    match response {
        Ok(res) if res.status().is_success() => {
            if let Ok(release) = res.json::<GithubRelease>().await {
                let latest_version = release.tag_name.trim_start_matches('v').to_string();
                let update_available = latest_version != current_version;
                Ok(UpdateInfo {
                    current_version,
                    latest_version,
                    update_available,
                    release_url: release.html_url,
                })
            } else {
                Ok(UpdateInfo {
                    current_version: current_version.clone(),
                    latest_version: current_version,
                    update_available: false,
                    release_url: "https://github.com/4mp0/LinuxMonitoringSystem/releases"
                        .to_string(),
                })
            }
        }
        _ => Ok(UpdateInfo {
            current_version: current_version.clone(),
            latest_version: current_version,
            update_available: false,
            release_url: "https://github.com/4mp0/LinuxMonitoringSystem/releases".to_string(),
        }),
    }
}
