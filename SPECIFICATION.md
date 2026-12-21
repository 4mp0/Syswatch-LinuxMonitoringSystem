# SysWatch — Linux System & Network Observability Suite

- **Project Type:** Native Linux Desktop Application
- **Target Platform:** Arch Linux (initial target), with extensibility to other Linux distributions
- **Architecture:** Modular Monolith
- **Backend:** Rust
- **Desktop Framework:** Tauri 2
- **Frontend:** React + TypeScript
- **Database:** SQLite
- **Project Status:** Architecture and Development Specification
- **Version:** 0.1.0

---

## 1. Project Overview

### 1.1 Description

SysWatch is a native Linux desktop application designed to provide comprehensive system monitoring, network diagnostics, performance analytics, and security visibility.

Unlike conventional system monitors that primarily display CPU and memory utilization, SysWatch aims to combine system observability and network diagnostic capabilities into a unified desktop application.

The application should be lightweight, modular, extensible, and capable of operating continuously without introducing significant system overhead.

### 1.2 Primary Objectives

1. Monitor Linux system resource utilization.
2. Inspect running processes and their resource consumption.
3. Monitor network interfaces and traffic.
4. Perform network connectivity diagnostics.
5. Inspect active connections and listening ports.
6. Monitor hardware sensors and temperatures where supported.
7. Store historical performance metrics.
8. Provide configurable alerts and health indicators.
9. Provide network configuration and firewall visibility.
10. Maintain a clean, modern native desktop experience.

### 1.3 Design Principles

- Performance efficiency.
- Modular architecture.
- Separation of concerns.
- Minimal resource consumption.
- Secure operating-system integration.
- Read-only monitoring by default.
- Extensible monitoring modules.
- Reliable error handling.
- Cross-distribution compatibility where practical.

---

## 2. Technology Stack

### 2.1 Frontend

| Technology | Responsibility |
| --- | --- |
| React | Component-based interface |
| TypeScript | Static type safety |
| Tailwind CSS | Styling |
| Recharts | Performance visualization |
| Zustand | Frontend state management |
| Lucide | Icons |
| Tauri API | Communication with Rust backend |

### 2.2 Backend

| Technology | Responsibility |
| --- | --- |
| Rust | Core application implementation |
| Tauri 2 | Desktop application framework |
| Tokio | Asynchronous runtime |
| Axum | Not required initially; no separate HTTP server |
| Serde | Serialization and deserialization |
| sysinfo | System information collection |
| SQLx | SQL database access |
| rtnetlink | Linux network interface and route inspection |
| Hickory DNS | DNS resolution |
| tracing | Structured application logging |
| anyhow | Application-level error handling |
| thiserror | Typed error definitions |

### 2.3 Database

SQLite

Use SQLite for local persistent storage.

Reasons:

- No separate database server.
- Simple deployment.
- Low infrastructure overhead.
- SQL-based historical analytics.
- Suitable for a single-machine application.

Use SQLx with migrations.

### 2.4 Linux Integrations

| Interface / Utility | Purpose |
| --- | --- |
| `/proc` | Process and kernel statistics |
| `/sys` | Hardware and interface information |
| `/sys/class/net` | Network interface information |
| `/sys/class/hwmon` | Hardware sensor information |
| iproute2 | Network routes and interface inspection |
| ss | Socket and connection inspection |
| dig | Optional DNS diagnostic integration |
| ping | Connectivity testing |
| tracepath | Network path diagnostics |
| NetworkManager D-Bus | Network configuration visibility |
| nftables | Firewall visibility |

Prefer native Rust libraries and Linux APIs where practical. External utilities should be optional integrations with proper executable detection and error handling.

---

## 3. System Architecture

### 3.1 Architectural Pattern

Use a modular monolith.

Do not introduce microservices or a separate backend server during initial development.

The application should run as one desktop application with independently organized internal modules.

### 3.2 High-Level Architecture

```text
+------------------------------------------------------+
|                  SYSWATCH DESKTOP                    |
|                                                      |
|  +------------------------------------------------+  |
|  |                React Frontend                  |  |
|  |                                                |  |
|  | Dashboard | System | Network | Diagnostics     |  |
|  | Processes | Analytics | Settings | Alerts      |  |
|  +------------------------------------------------+  |
|                         |                            |
|                  Tauri IPC Layer                     |
|                         |                            |
|  +------------------------------------------------+  |
|  |                 Rust Core                      |  |
|  |                                                |  |
|  | Application State                              |  |
|  | Task Scheduler                                 |  |
|  | Event Dispatcher                               |  |
|  | Configuration Manager                          |  |
|  | Permission Management                          |  |
|  +------------------------------------------------+  |
|                         |                            |
|  +----------------------+-------------------------+  |
|  |                      |                         |  |
|  v                      v                         v  |
| System Engine       Network Engine       Diagnostics |
|                                                      |
| CPU                 Interfaces            Ping       |
| Memory              Traffic               DNS        |
| Processes           Connections           TCP        |
| Disk                Routing               HTTP       |
| Sensors             Network State         Tracepath  |
|                                                      |
|  +------------------------------------------------+  |
|  |            Shared Data Layer                   |  |
|  |                                                |  |
|  | Metric Processing                              |  |
|  | Historical Storage                             |  |
|  | Alert Evaluation                               |  |
|  | SQLite                                         |  |
|  +------------------------------------------------+  |
|                         |                            |
+-------------------------|----------------------------+
                          |
                          v
                Linux Operating System
```

### 3.3 Data Flow

1. Monitoring modules collect information from Linux interfaces.
2. Raw measurements are normalized into application-defined data structures.
3. Metric processors calculate utilization, throughput, and derived statistics.
4. Current metrics are maintained in memory.
5. Historical metrics are selectively persisted in SQLite.
6. The event dispatcher publishes updates to the frontend.
7. The frontend updates visualizations and status indicators.

---

## 4. Core Application Modules

### 4.1 System Monitoring

Responsible for collecting and presenting operating-system resource information.

#### CPU Monitoring

Features:

- Overall CPU utilization.
- Per-core utilization.
- CPU frequency where available.
- CPU load average.
- CPU model information.
- CPU usage history.

#### Memory Monitoring

Features:

- Total memory.
- Used memory.
- Available memory.
- Free memory.
- Cached memory where available.
- Swap utilization.
- Memory usage history.

#### Process Monitoring

Features:

- Running process list.
- PID.
- Process name.
- CPU utilization.
- Memory consumption.
- Process state.
- Parent process information where available.
- Process sorting and filtering.

Process termination should not be implemented in the initial release.

#### Storage Monitoring

Features:

- Available disks and partitions.
- Filesystem information.
- Mount points.
- Total capacity.
- Used capacity.
- Available capacity.
- Disk utilization.
- Disk I/O statistics where available.

#### Hardware Monitoring

Features:

- CPU temperature.
- GPU temperature where supported.
- Fan speed where supported.
- Available hardware sensors.

Use Linux hwmon interfaces and optional lm-sensors integration.

Hardware monitoring must gracefully handle unsupported devices.

---

## 5. Network Monitoring Engine

Networking is a first-class component of SysWatch.

It must be implemented independently from the system monitoring engine while sharing the same application infrastructure.

### 5.1 Network Interface Monitoring

Features:

- Detect available network interfaces.
- Identify Ethernet, Wi-Fi, loopback, and virtual interfaces.
- Interface status.
- Interface name.
- MAC address.
- IPv4 addresses.
- IPv6 addresses.
- MTU.
- Link speed where available.
- Received bytes.
- Transmitted bytes.
- Received packets.
- Transmitted packets.
- Dropped packets.
- Interface errors.

Data sources:

- `/sys/class/net`
- `/proc/net/dev`
- rtnetlink
- ethtool where needed.

### 5.2 Network Traffic Monitoring

Features:

- Real-time download throughput.
- Real-time upload throughput.
- Total received bytes.
- Total transmitted bytes.
- Per-interface traffic.
- Traffic history.
- Packet statistics.

Calculate throughput using counter differences.

```text
Download Throughput =
(Current Received Bytes - Previous Received Bytes)
/
Elapsed Time

Upload Throughput =
(Current Transmitted Bytes - Previous Transmitted Bytes)
/
Elapsed Time
```

Handle counter resets, interface restarts, and invalid sampling intervals.

### 5.3 Connection Monitoring

Features:

- Active TCP connections.
- UDP sockets.
- Listening ports.
- Local addresses.
- Remote addresses.
- Connection state.
- Associated process ID where permissions allow.
- Associated process name where available.

Use Linux socket diagnostic interfaces and netlink where practical.

`ss` may be used as an optional implementation or diagnostic fallback.

Do not promise accurate per-process bandwidth attribution in the initial release.

### 5.4 Network Routing Inspection

Features:

- Routing table.
- Default gateway.
- Destination networks.
- Network interface associated with routes.
- Route metrics.
- IPv4 and IPv6 route visibility.

Use rtnetlink.

### 5.5 Network Configuration Visibility

Features:

- DNS configuration.
- Network interface state.
- IP configuration.
- Default gateway.
- NetworkManager connection information where available.

NetworkManager integration should use D-Bus.

Initially, this module must be read-only.

---

## 6. Network Diagnostics Engine

This module provides interactive network troubleshooting tools.

### 6.1 Ping

Features:

- Hostname or IP input.
- Configurable packet count.
- Latency measurement.
- Minimum latency.
- Maximum latency.
- Average latency.
- Packet loss.
- Execution status.

### 6.2 DNS Lookup

Features:

- A record.
- AAAA record.
- MX record.
- NS record.
- TXT record.
- CNAME record.
- Reverse DNS lookup.

Use Hickory DNS where appropriate.

### 6.3 TCP Connectivity Test

Features:

- Host input.
- Port input.
- Connection success or failure.
- Connection duration.
- Timeout configuration.

Use Tokio networking APIs.

### 6.4 HTTP Diagnostics

Features:

- HTTP and HTTPS endpoint checks.
- Response status.
- Response duration.
- Connection errors.
- Timeout handling.

Use a Rust HTTP client such as reqwest.

### 6.5 Traceroute / Tracepath

Features:

- Target hostname or IP.
- Hop information.
- Intermediate router addresses.
- Round-trip time.
- Timeout reporting.

Prefer tracepath as an initial unprivileged integration where available.

Treat traceroute implementations and required permissions as platform-dependent.

### 6.6 Throughput Testing

Optional advanced feature.

Integrate iperf3 rather than creating a custom bandwidth-testing protocol.

Support an explicitly configured test endpoint.

Do not automatically run bandwidth tests without user initiation.

---

## 7. Security and Network Visibility

This module provides visibility into network exposure and system security-related configurations.

Features:

- Listening ports.
- Services bound to network interfaces.
- Active connections.
- Firewall status.
- nftables rules visibility.
- Unexpected listening services.
- Network interface state.

Do not describe the initial implementation as an intrusion detection system.

Do not automatically modify firewall rules.

Do not execute privileged commands without explicit user authorization.

---

## 8. Alerts and System Health

### 8.1 Alert Categories

- High CPU utilization.
- High memory utilization.
- High disk utilization.
- High CPU temperature.
- Network interface disconnected.
- High packet loss.
- Excessive latency.
- Network interface errors.

### 8.2 Alert Properties

Each alert should contain:

- Unique identifier.
- Metric type.
- Threshold.
- Current value.
- Severity.
- Timestamp.
- Acknowledgement status.

### 8.3 Health Evaluation

Implement deterministic, threshold-based health evaluation initially.

Avoid introducing AI-based anomaly detection in the MVP.

---

## 9. Data Collection and Scheduling

Collection frequency must be configurable.

Suggested defaults:

| Metric | Collection Interval | Persistence |
| --- | --- | --- |
| CPU | 1 second | 5 seconds |
| Memory | 1 second | 5 seconds |
| Processes | 2 seconds | Optional |
| Network interfaces | 1 second | 5 seconds |
| Network connections | 3 seconds | Optional |
| Disk usage | 10 seconds | 30 seconds |
| Sensors | 5 seconds | 30 seconds |

These are initial targets, not hard-coded requirements.

Use asynchronous background tasks and avoid blocking the UI thread.

### 9.1 Resource Efficiency

Requirements:

- Avoid excessive database writes.
- Reuse system information structures where possible.
- Avoid unnecessary allocations.
- Avoid collecting metrics that no active feature needs.
- Use bounded channels for event communication.
- Prevent overlapping collection tasks.
- Handle slow or unavailable hardware interfaces.
- Make sampling intervals configurable.

---

## 10. Database Architecture

Use SQLite.

### 10.1 Tables

#### system_info

```sql
CREATE TABLE system_info (
    id INTEGER PRIMARY KEY,
    hostname TEXT,
    operating_system TEXT,
    kernel_version TEXT,
    architecture TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### metric_snapshots

```sql
CREATE TABLE metric_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp DATETIME NOT NULL,
    cpu_usage REAL,
    memory_used INTEGER,
    memory_total INTEGER,
    swap_used INTEGER,
    swap_total INTEGER
);

CREATE INDEX idx_metric_snapshots_timestamp
ON metric_snapshots(timestamp);
```

#### disk_metrics

```sql
CREATE TABLE disk_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp DATETIME NOT NULL,
    mount_point TEXT,
    filesystem TEXT,
    used_bytes INTEGER,
    total_bytes INTEGER
);
```

#### network_metrics

```sql
CREATE TABLE network_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp DATETIME NOT NULL,
    interface_name TEXT NOT NULL,
    rx_bytes INTEGER,
    tx_bytes INTEGER,
    rx_packets INTEGER,
    tx_packets INTEGER,
    rx_errors INTEGER,
    tx_errors INTEGER,
    rx_dropped INTEGER,
    tx_dropped INTEGER
);

CREATE INDEX idx_network_metrics_timestamp
ON network_metrics(timestamp);
```

#### alerts

```sql
CREATE TABLE alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    metric_type TEXT NOT NULL,
    threshold REAL NOT NULL,
    current_value REAL,
    severity TEXT NOT NULL,
    acknowledged BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### settings

```sql
CREATE TABLE settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT UNIQUE NOT NULL,
    value TEXT NOT NULL
);
```

### 10.2 Database Requirements

- Use SQL migrations.
- Use prepared statements.
- Avoid blocking database operations.
- Add indexes to historical query columns.
- Implement configurable retention policies.
- Avoid indefinitely storing high-frequency process snapshots.
- Handle database failures without crashing the application.

Additional tables may be introduced when their corresponding modules are implemented.

---

## 11. Frontend Design

### 11.1 General UI Direction

Create a modern, information-dense Linux desktop application.

The interface should balance the visual clarity of graphical system monitors with the technical depth of professional monitoring tools.

Design requirements:

- Dark theme as initial default.
- Consistent spacing.
- Clear information hierarchy.
- Responsive desktop layout.
- Readable charts.
- Minimal unnecessary animations.
- Clear error and loading states.
- Accessible controls.

### 11.2 Navigation

Suggested sidebar:

```text
SYSWATCH

Overview
System
  CPU
  Memory
  Storage
  Processes
  Sensors

Network
  Interfaces
  Traffic
  Connections
  Routing

Diagnostics
  Ping
  DNS Lookup
  TCP Test
  HTTP Check
  Tracepath

Security
  Listening Ports
  Firewall

Analytics
Alerts
Settings
About
```

### 11.3 Dashboard

Display:

- CPU utilization.
- Memory utilization.
- Storage utilization.
- Network upload/download speed.
- CPU temperature.
- Active network interface.
- System uptime.
- Recent alerts.

### 11.4 Network Dashboard

Display:

- Interface status.
- Current IP address.
- MAC address.
- Download speed.
- Upload speed.
- Traffic history.
- Packet statistics.
- Active connections.

### 11.5 Diagnostics Interface

Provide separate diagnostic panels.

Each panel should support:

- Input validation.
- Configurable timeouts.
- Execution feedback.
- Structured results.
- Error reporting.
- Cancellation when supported.

---

## 12. Proposed Project Structure

```text
syswatch/
│
├── src/
│   ├── app/
│   ├── components/
│   │   ├── common/
│   │   ├── dashboard/
│   │   ├── system/
│   │   ├── network/
│   │   ├── diagnostics/
│   │   └── charts/
│   │
│   ├── pages/
│   ├── hooks/
│   ├── stores/
│   ├── services/
│   ├── types/
│   ├── utils/
│   └── main.tsx
│
├── src-tauri/
│   ├── src/
│   │   ├── main.rs
│   │   ├── lib.rs
│   │   │
│   │   ├── commands/
│   │   │   ├── system.rs
│   │   │   ├── network.rs
│   │   │   ├── diagnostics.rs
│   │   │   ├── processes.rs
│   │   │   └── settings.rs
│   │   │
│   │   ├── monitoring/
│   │   │   ├── cpu.rs
│   │   │   ├── memory.rs
│   │   │   ├── processes.rs
│   │   │   ├── disk.rs
│   │   │   ├── sensors.rs
│   │   │   └── mod.rs
│   │   │
│   │   ├── networking/
│   │   │   ├── interfaces.rs
│   │   │   ├── traffic.rs
│   │   │   ├── connections.rs
│   │   │   ├── routing.rs
│   │   │   ├── dns.rs
│   │   │   └── mod.rs
│   │   │
│   │   ├── diagnostics/
│   │   │   ├── ping.rs
│   │   │   ├── traceroute.rs
│   │   │   ├── tcp.rs
│   │   │   ├── http.rs
│   │   │   └── mod.rs
│   │   │
│   │   ├── database/
│   │   ├── services/
│   │   ├── events/
│   │   ├── alerts/
│   │   ├── config/
│   │   ├── models/
│   │   └── errors/
│   │
│   ├── migrations/
│   ├── capabilities/
│   ├── icons/
│   ├── Cargo.toml
│   └── tauri.conf.json
│
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   ├── API.md
│   └── CONTRIBUTING.md
│
├── tests/
├── scripts/
├── README.md
├── LICENSE
└── .gitignore
```

Adjust the structure when necessary. Avoid creating empty modules without an implementation purpose.

---

## 13. Security Architecture

Security must be considered from the beginning.

### 13.1 Privilege Model

The initial application should operate without root privileges.

Implement read-only monitoring first.

Some information may be unavailable to unprivileged users. Handle these cases gracefully.

Never assume that every process, socket, or hardware sensor is accessible.

### 13.2 Privileged Operations

If privileged network administration is introduced later, isolate it behind a dedicated, narrowly scoped service.

Do not run the entire desktop application as root.

Do not allow arbitrary shell execution through frontend commands.

Use an explicit allowlist for external utilities.

Validate all user-supplied arguments.

### 13.3 Tauri Security

- Configure restrictive Tauri capabilities.
- Expose only required commands.
- Validate IPC input.
- Avoid arbitrary command execution.
- Restrict frontend permissions.
- Keep secrets out of frontend storage.

---

## 14. Development Milestones

Implement incrementally.

Do not attempt to implement the entire system simultaneously.

### Milestone 1 — Desktop Foundation

Tasks:

- Initialize Tauri 2.
- Configure React and TypeScript.
- Configure Tailwind CSS.
- Establish application navigation.
- Establish Rust module organization.
- Create the application state.
- Configure structured logging.

Deliverable:

A functioning native desktop application with basic navigation.

### Milestone 2 — System Monitoring

Tasks:

- Integrate sysinfo.
- Implement CPU collection.
- Implement memory collection.
- Implement process inspection.
- Implement disk monitoring.
- Implement basic system dashboard.

Deliverable:

Functional Linux system monitoring.

### Milestone 3 — Network Monitoring

Tasks:

- Implement network interface discovery.
- Implement interface statistics.
- Calculate upload/download throughput.
- Implement interface status.
- Implement network traffic dashboard.

Deliverable:

Functional network monitoring.

### Milestone 4 — Network Diagnostics

Tasks:

- Implement ping.
- Implement DNS lookup.
- Implement TCP connectivity testing.
- Implement HTTP endpoint checks.
- Implement tracepath integration.
- Add input validation and diagnostic result handling.

Deliverable:

Functional network diagnostic toolkit.

### Milestone 5 — Connection and Security Visibility

Tasks:

- Inspect active connections.
- Display listening ports.
- Associate processes with sockets where permitted.
- Inspect routing tables.
- Display firewall status.
- Integrate NetworkManager visibility where available.

Deliverable:

Network and security visibility modules.

### Milestone 6 — Database and Analytics

Tasks:

- Integrate SQLite.
- Implement migrations.
- Persist historical metrics.
- Implement historical charts.
- Implement retention policies.
- Implement configurable alerts.

Deliverable:

Historical performance and alert system.

### Milestone 7 — Hardware and Optimization

Tasks:

- Implement hardware sensor discovery.
- Integrate temperature monitoring.
- Optimize collection tasks.
- Profile memory and CPU usage.
- Improve error handling.

Deliverable:

Optimized monitoring application.

### Milestone 8 — Packaging and Release

Tasks:

- Configure Linux packaging.
- Test on Arch Linux.
- Create installation documentation.
- Implement automated tests.
- Create GitHub release artifacts.
- Document dependencies and limitations.

Deliverable:

SysWatch v1.0.0 candidate.

---

## 15. Testing Requirements

### Backend

Test:

- Metric calculations.
- Network throughput calculations.
- Counter resets.
- Invalid interface states.
- DNS resolution errors.
- Connection timeouts.
- Database operations.
- Alert threshold evaluation.

### Frontend

Test:

- Dashboard rendering.
- Data updates.
- Loading states.
- Error states.
- User input validation.
- Chart rendering.
- Navigation.

### Integration

Test:

- Tauri IPC.
- Frontend/backend communication.
- SQLite persistence.
- Linux interface discovery.
- Network diagnostics.
- Missing external utilities.
- Missing hardware sensors.

Do not rely exclusively on manual testing.

---

## 16. Non-Functional Requirements

| Requirement | Target |
| --- | --- |
| Application type | Native Linux desktop |
| Initial target | Arch Linux |
| Backend | Rust |
| Frontend | React + TypeScript |
| Database | SQLite |
| Architecture | Modular monolith |
| Root requirement | Not required for ordinary monitoring |
| Network administration | Not in MVP |
| Data persistence | Configurable |
| Monitoring | Asynchronous |
| Error handling | Graceful degradation |
| Resource consumption | Minimize monitoring overhead |

---

## 17. Explicitly Out of Scope for Initial Release

Do not implement these prematurely:

- AI-powered anomaly detection.
- Automatic firewall modifications.
- Automatic network reconfiguration.
- Remote multi-machine management.
- Cloud synchronization.
- Custom kernel modules.
- Full packet capture and deep packet inspection.
- Intrusion prevention.
- Automatic process termination.
- Complex distributed monitoring infrastructure.

These may be considered in future releases.

---

## 18. Instructions for OpenCode

You are working on SysWatch, a native Linux desktop system and network observability application.

Your role is to implement the project according to this specification while maintaining clean architecture and engineering quality.

### Implementation Rules

1. Inspect the existing repository before making changes.
2. Do not overwrite existing working implementations without understanding them.
3. Follow the proposed architecture.
4. Implement one milestone at a time.
5. Keep system monitoring, networking, diagnostics, and persistence logically separated.
6. Use Rust for operating-system interaction and backend logic.
7. Use TypeScript for frontend logic.
8. Avoid unnecessary dependencies.
9. Do not introduce microservices.
10. Do not execute privileged commands without explicit authorization.
11. Handle unsupported Linux features gracefully.
12. Add tests alongside meaningful functionality.
13. Document architectural decisions.
14. Keep the application runnable after every milestone.
15. Do not use mock data as a substitute for real system metrics in completed modules.

### Development Workflow

Before implementation:

1. Inspect the repository.
2. Check the installed Rust and Node.js toolchains.
3. Check Linux dependencies.
4. Identify existing code and configuration.
5. Create an implementation plan.
6. Identify architectural risks.

During implementation:

1. Implement the smallest functional component.
2. Compile and test it.
3. Integrate it with the next component.
4. Verify actual Linux behavior.
5. Update documentation.

After each milestone, report:

- What was implemented.
- Files created or modified.
- Dependencies introduced.
- Tests performed.
- Known limitations.
- Remaining tasks.

Do not silently skip failing tests.

Do not claim a feature is functional without verifying it.

---

## 19. Initial Development Instruction

Start with Milestone 1: Desktop Foundation.

Do not implement every feature immediately.

First establish:

- Tauri 2 application.
- React and TypeScript frontend.
- Rust backend.
- Tailwind CSS.
- Application navigation.
- Basic dashboard layout.
- Backend/frontend communication.
- Structured logging.
- Initial module organization.

Then verify that the application builds and launches successfully on Arch Linux.

Once the foundation is stable, proceed to Milestone 2.

The primary objective is to build a maintainable, efficient, and genuinely functional Linux application—not merely a visually impressive prototype.
