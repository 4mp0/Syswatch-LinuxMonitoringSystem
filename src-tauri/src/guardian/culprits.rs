use std::collections::HashMap;

use crate::models::{GuardianCulprit, ListeningPortInfo, ProcessInfo};

/// Maximum number of background server culprits included in a status snapshot.
pub const MAX_CULPRITS: usize = 12;

/// Identity details for the running SysWatch process, used to avoid flagging or
/// signaling the application itself or its parent shell/dev runner.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SelfIdentity {
    pub pid: u32,
    pub parent_pid: Option<u32>,
    pub uid: Option<u32>,
}

impl SelfIdentity {
    pub fn current() -> Self {
        Self {
            pid: std::process::id(),
            parent_pid: current_parent_pid(),
            uid: current_uid(),
        }
    }
}

/// Classifies a process name as a background server/database/runtime.
///
/// Returns a short category label suitable for UI and speech messages.
pub fn classify_server(name: &str) -> Option<&'static str> {
    let normalized = name.trim().to_ascii_lowercase();
    if normalized.is_empty() {
        return None;
    }

    if matches!(
        normalized.as_str(),
        "postgres"
            | "postgresql"
            | "mysqld"
            | "mariadbd"
            | "redis-server"
            | "redis"
            | "mongod"
            | "memcached"
            | "clickhouse"
            | "influxd"
            | "etcd"
            | "cockroach"
    ) {
        return Some("database");
    }

    if matches!(
        normalized.as_str(),
        "dockerd" | "containerd" | "podman" | "vboxheadless"
    ) || normalized.starts_with("qemu-system")
    {
        return Some("container");
    }

    if matches!(
        normalized.as_str(),
        "ollama"
            | "llama-server"
            | "llama-cli"
            | "vllm"
            | "lmstudio"
            | "text-generation"
            | "text-generation-launcher"
    ) {
        return Some("ai");
    }

    if matches!(
        normalized.as_str(),
        "nginx" | "apache2" | "httpd" | "caddy" | "traefik" | "haproxy" | "lighttpd"
    ) {
        return Some("web-server");
    }

    const DEV_EXACT: &[&str] = &[
        "node",
        "nodejs",
        "bun",
        "deno",
        "npm",
        "pnpm",
        "yarn",
        "ruby",
        "php",
        "php-fpm",
        "java",
        "dotnet",
        "cargo",
        "go",
        "next-server",
        "vite",
        "webpack",
        "esbuild",
        "turbo",
        "nodemon",
        "tsx",
        "ts-node",
        "jupyter",
        "streamlit",
        "flask",
        "gunicorn",
        "uvicorn",
        "fastapi",
        "rails",
        "puma",
        "unicorn",
        "phoenix",
        "beam.smp",
        "erl",
        "mix",
    ];
    if DEV_EXACT.contains(&normalized.as_str()) {
        return Some("dev-server");
    }
    for prefix in ["python", "ruby", "php", "uvicorn", "gunicorn"] {
        if normalized.starts_with(prefix) {
            return Some("dev-server");
        }
    }

    None
}

/// Detects background servers/databases and their memory use using live
/// process identity and ownership information.
pub fn detect_culprits(
    processes: &[ProcessInfo],
    listening_ports: &[ListeningPortInfo],
) -> Vec<GuardianCulprit> {
    let identity = SelfIdentity::current();
    detect_culprits_for(processes, listening_ports, identity, process_uid)
}

/// Pure culprit detection core with injectable identity/ownership for tests.
pub fn detect_culprits_for(
    processes: &[ProcessInfo],
    listening_ports: &[ListeningPortInfo],
    identity: SelfIdentity,
    uid_of: impl Fn(u32) -> Option<u32>,
) -> Vec<GuardianCulprit> {
    let mut ports_by_pid: HashMap<u32, Vec<u16>> = HashMap::new();
    for entry in listening_ports {
        if let Some(pid) = entry.pid {
            if entry.port == 0 {
                continue;
            }
            let ports = ports_by_pid.entry(pid).or_default();
            if !ports.contains(&entry.port) {
                ports.push(entry.port);
            }
        }
    }
    for ports in ports_by_pid.values_mut() {
        ports.sort_unstable();
    }

    let mut culprits: Vec<GuardianCulprit> = processes
        .iter()
        .filter_map(|process| {
            if process.pid <= 1 || process.pid == identity.pid {
                return None;
            }
            let category = classify_server(&process.name)?;
            let ports = ports_by_pid.get(&process.pid).cloned().unwrap_or_default();
            let protected = Some(process.pid) == identity.parent_pid;
            let owned = identity.uid.is_some() && uid_of(process.pid) == identity.uid;
            Some(GuardianCulprit {
                pid: process.pid,
                name: process.name.clone(),
                memory_bytes: process.memory_bytes,
                memory_percent: process.memory_percent,
                category: category.to_string(),
                ports,
                can_stop: owned && !protected,
            })
        })
        .collect();

    culprits.sort_by(|a, b| {
        b.memory_bytes
            .cmp(&a.memory_bytes)
            .then_with(|| a.pid.cmp(&b.pid))
    });
    culprits.truncate(MAX_CULPRITS);
    culprits
}

/// Sends SIGTERM to a recognized background server/database process owned by
/// the current user after re-verifying its identity and name.
pub async fn terminate_culprit(pid: u32, expected_name: &str) -> Result<(), String> {
    let expected_name = expected_name.trim();
    if expected_name.is_empty() {
        return Err("expected process name is required".into());
    }
    if pid <= 1 {
        return Err("refusing to stop a system process".into());
    }
    let identity = SelfIdentity::current();
    if pid == identity.pid {
        return Err("refusing to stop SysWatch itself".into());
    }
    if Some(pid) == identity.parent_pid {
        return Err("refusing to stop the parent process of SysWatch".into());
    }

    let comm = process_comm(pid).ok_or_else(|| format!("process {pid} is no longer running"))?;
    if comm != expected_name {
        return Err(format!(
            "process {pid} is now '{comm}', not '{expected_name}'; refusing to stop"
        ));
    }
    if classify_server(&comm).is_none() {
        return Err(format!(
            "refusing to stop '{comm}': not a recognized background server or database process"
        ));
    }

    let target_uid =
        process_uid(pid).ok_or_else(|| format!("cannot verify the owner of process {pid}"))?;
    let current = identity
        .uid
        .ok_or_else(|| "cannot determine the current user id".to_string())?;
    if target_uid != current {
        return Err(format!(
            "refusing to stop process {pid}: it is not owned by the current user"
        ));
    }

    let signal_pid = i32::try_from(pid)
        .map_err(|_| format!("process id {pid} is outside the supported range"))?;
    // SAFETY: `kill(2)` has no memory-safety preconditions. The target pid has
    // been validated, re-identified and ownership-checked immediately above.
    let result = unsafe { libc::kill(signal_pid, libc::SIGTERM) };
    if result == 0 {
        Ok(())
    } else {
        Err(format!(
            "failed to send SIGTERM to process {pid}: {}",
            std::io::Error::last_os_error()
        ))
    }
}

pub fn process_comm(pid: u32) -> Option<String> {
    std::fs::read_to_string(format!("/proc/{pid}/comm"))
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

pub fn current_uid() -> Option<u32> {
    parse_status_uid(&std::fs::read_to_string("/proc/self/status").ok()?)
}

pub fn process_uid(pid: u32) -> Option<u32> {
    parse_status_uid(&std::fs::read_to_string(format!("/proc/{pid}/status")).ok()?)
}

fn current_parent_pid() -> Option<u32> {
    parse_parent_pid_from_stat(&std::fs::read_to_string("/proc/self/stat").ok()?)
}

pub fn parse_status_uid(contents: &str) -> Option<u32> {
    contents.lines().find_map(|line| {
        let rest = line.trim().strip_prefix("Uid:")?;
        rest.split_whitespace().next()?.parse::<u32>().ok()
    })
}

pub fn parse_parent_pid_from_stat(contents: &str) -> Option<u32> {
    let close = contents.rfind(')')?;
    let mut fields = contents[close + 1..].split_whitespace();
    let _state = fields.next()?;
    fields.next()?.parse::<u32>().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn process(pid: u32, name: &str, memory_bytes: u64) -> ProcessInfo {
        ProcessInfo {
            pid,
            name: name.into(),
            cpu_usage_percent: 1.0,
            memory_bytes,
            memory_percent: (memory_bytes as f32) / 100.0,
            virtual_memory_bytes: memory_bytes * 2,
            status: "Sleeping".into(),
            parent_pid: Some(1),
            parent_name: Some("systemd".into()),
            run_time_seconds: 30,
        }
    }

    fn listening_port(port: u16, pid: u32) -> ListeningPortInfo {
        ListeningPortInfo {
            protocol: "TCP".into(),
            address: "127.0.0.1".into(),
            port,
            pid: Some(pid),
            process_name: Some("node".into()),
        }
    }

    #[test]
    fn classifies_common_dev_servers_and_databases() {
        assert_eq!(classify_server("node"), Some("dev-server"));
        assert_eq!(classify_server("python3.12"), Some("dev-server"));
        assert_eq!(classify_server("next-server"), Some("dev-server"));
        assert_eq!(classify_server("postgres"), Some("database"));
        assert_eq!(classify_server("redis-server"), Some("database"));
        assert_eq!(classify_server("dockerd"), Some("container"));
        assert_eq!(classify_server("ollama"), Some("ai"));
        assert_eq!(classify_server("nginx"), Some("web-server"));
        assert_eq!(classify_server("firefox"), None);
        assert_eq!(classify_server("syswatch"), None);
        assert_eq!(classify_server("  "), None);
    }

    #[test]
    fn detects_sorted_user_owned_culprits_with_ports_and_protections() {
        let identity = SelfIdentity {
            pid: 100,
            parent_pid: Some(150),
            uid: Some(1000),
        };
        let processes = vec![
            process(100, "node", 900),
            process(150, "node", 800),
            process(200, "node", 4_000),
            process(201, "postgres", 2_000),
            process(202, "firefox", 9_000),
            process(203, "node", 1_000),
            process(1, "node", 10_000),
            process(204, "python3.12", 500),
        ];
        let ports = vec![
            listening_port(3000, 200),
            listening_port(3001, 200),
            listening_port(3000, 200),
            listening_port(5432, 201),
            listening_port(8000, 203),
        ];

        let culprits = detect_culprits_for(&processes, &ports, identity, |pid| match pid {
            200 | 201 | 203 | 204 => Some(1000),
            150 => Some(1000),
            _ => Some(0),
        });

        assert_eq!(culprits.len(), 5);
        assert_eq!(culprits[0].pid, 200);
        assert_eq!(culprits[0].ports, vec![3000, 3001]);
        assert!(culprits[0].can_stop);
        assert_eq!(culprits[1].pid, 201);
        assert_eq!(culprits[1].category, "database");
        assert_eq!(culprits[1].ports, vec![5432]);
        assert!(culprits[1].can_stop);
        assert_eq!(culprits[2].pid, 203);
        assert!(culprits[2].can_stop);
        assert_eq!(culprits[3].pid, 150);
        assert!(!culprits[3].can_stop, "parent process is protected");
        assert_eq!(culprits[4].pid, 204);
        assert!(culprits[4].can_stop);
        assert!(culprits.iter().all(|culprit| culprit.pid != 100));
        assert!(culprits.iter().all(|culprit| culprit.pid != 202));
        assert!(culprits.iter().all(|culprit| culprit.pid != 1));
    }

    #[test]
    fn parses_proc_status_uid_and_stat_parent_pid() {
        let status = "Name:\tpostgres\nState:\tS (sleeping)\nUid:\t1000\t1000\t1000\t1000\n";
        assert_eq!(parse_status_uid(status), Some(1000));
        assert_eq!(parse_status_uid("Name:\tnone\n"), None);

        assert_eq!(
            parse_parent_pid_from_stat("1234 (my (weird) proc) S 5678 1234 1234 0 -1"),
            Some(5678)
        );
        assert_eq!(parse_parent_pid_from_stat("malformed"), None);
    }

    #[test]
    fn refuses_obviously_unsafe_stop_targets() {
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .expect("runtime");
        runtime.block_on(async {
            assert!(terminate_culprit(1, "systemd").await.is_err());
            assert!(terminate_culprit(std::process::id(), "syswatch")
                .await
                .is_err());
            assert!(terminate_culprit(999_999, "node").await.is_err());
        });
    }

    #[cfg(unix)]
    #[test]
    fn stops_user_owned_recognized_process_only_after_name_matches() {
        use std::os::unix::fs::symlink;
        use std::time::{SystemTime, UNIX_EPOCH};

        let sleep = ["/bin/sleep", "/usr/bin/sleep"]
            .into_iter()
            .find(|candidate| std::path::Path::new(candidate).is_file())
            .expect("sleep binary is available");
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_nanos())
            .unwrap_or(0);
        let directory = std::env::temp_dir().join(format!(
            "syswatch-culprit-test-{}-{unique}",
            std::process::id()
        ));
        std::fs::create_dir_all(&directory).expect("creates temp dir");
        let fake_node = directory.join("node");
        symlink(sleep, &fake_node).expect("creates node symlink");

        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .expect("runtime");
        runtime.block_on(async {
            let mut child = std::process::Command::new(&fake_node)
                .arg("30")
                .spawn()
                .expect("starts fake node process");
            let pid = child.id();
            for _ in 0..100 {
                if process_comm(pid).as_deref() == Some("node") {
                    break;
                }
                std::thread::sleep(std::time::Duration::from_millis(5));
            }
            assert_eq!(process_comm(pid).as_deref(), Some("node"));

            assert!(
                terminate_culprit(pid, "postgres").await.is_err(),
                "mismatched expected name must be refused"
            );
            assert!(child.try_wait().expect("checks child").is_none());

            terminate_culprit(pid, "node")
                .await
                .expect("SIGTERM is sent to the verified process");
            let status = child.wait().expect("reaps child");
            assert!(!status.success(), "process was terminated by SIGTERM");
        });

        let _ = std::fs::remove_dir_all(directory);
    }
}
