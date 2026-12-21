use crate::models::SensorInfo;
use std::path::Path;

pub async fn get_hw_sensors() -> Vec<SensorInfo> {
    let mut sensors = Vec::new();
    let hwmon_dir = Path::new("/sys/class/hwmon");

    let entries = match tokio::fs::read_dir(hwmon_dir).await {
        Ok(e) => e,
        Err(_) => return sensors,
    };

    let mut dir_entries = Vec::new();
    let mut read_dir = entries;
    while let Ok(Some(entry)) = read_dir.next_entry().await {
        dir_entries.push(entry.path());
    }

    for path in dir_entries {
        let name_path = path.join("name");
        let chip_name = match tokio::fs::read_to_string(&name_path).await {
            Ok(n) => n.trim().to_string(),
            Err(_) => "hwmon".to_string(),
        };

        let mut read_dir_hwmon = match tokio::fs::read_dir(&path).await {
            Ok(d) => d,
            Err(_) => continue,
        };

        let mut files = Vec::new();
        while let Ok(Some(file_entry)) = read_dir_hwmon.next_entry().await {
            if let Some(file_name) = file_entry.file_name().to_str() {
                if file_name.starts_with("temp") && file_name.ends_with("_input") {
                    files.push(file_name.to_string());
                }
            }
        }

        for temp_file in files {
            let prefix = &temp_file[..temp_file.len() - 6]; // e.g. "temp1"
            let input_path = path.join(&temp_file);
            let label_path = path.join(format!("{}_label", prefix));
            let high_path = path.join(format!("{}_max", prefix));
            let crit_path = path.join(format!("{}_crit", prefix));

            if let Ok(val_str) = tokio::fs::read_to_string(&input_path).await {
                if let Ok(raw_temp) = val_str.trim().parse::<f64>() {
                    let temp_c = if raw_temp > 1000.0 {
                        raw_temp / 1000.0
                    } else {
                        raw_temp
                    };
                    let label = match tokio::fs::read_to_string(&label_path).await {
                        Ok(l) => l.trim().to_string(),
                        Err(_) => format!("{} Sensor", prefix),
                    };

                    let high = tokio::fs::read_to_string(&high_path)
                        .await
                        .ok()
                        .and_then(|s| s.trim().parse::<f64>().ok())
                        .map(|v| if v > 1000.0 { v / 1000.0 } else { v });

                    let crit = tokio::fs::read_to_string(&crit_path)
                        .await
                        .ok()
                        .and_then(|s| s.trim().parse::<f64>().ok())
                        .map(|v| if v > 1000.0 { v / 1000.0 } else { v });

                    sensors.push(SensorInfo {
                        name: chip_name.clone(),
                        label,
                        temperature_celsius: temp_c,
                        high_threshold_celsius: high,
                        critical_threshold_celsius: crit,
                    });
                }
            }
        }
    }

    sensors
}
