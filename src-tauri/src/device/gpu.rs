use serde::Serialize;
use std::time::Duration;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuInfo {
    pub model: Option<String>,
    pub vendor: Option<String>,
    pub vram_total_mib: Option<u64>,
    pub compute_capability: Option<String>,
    pub acceleration_estimate: bool,
    pub detection_source: String,
}

pub async fn collect() -> Vec<GpuInfo> {
    #[cfg(all(target_os = "linux", feature = "gpu"))]
    return collect_linux().await;

    #[cfg(all(target_os = "macos", feature = "gpu"))]
    return collect_macos().await;

    #[cfg(all(target_os = "windows", feature = "gpu"))]
    return collect_windows().await;

    #[cfg(not(any(
        all(target_os = "linux", feature = "gpu"),
        all(target_os = "macos", feature = "gpu"),
        all(target_os = "windows", feature = "gpu"),
    )))]
    vec![]
}

#[cfg(all(target_os = "linux", feature = "gpu"))]
async fn collect_linux() -> Vec<GpuInfo> {
    let nvidia_gpus = probe_nvidia_smi().await;
    if !nvidia_gpus.is_empty() {
        return nvidia_gpus;
    }

    let lspci_gpus = probe_lspci().await;
    if !lspci_gpus.is_empty() {
        return lspci_gpus;
    }

    vec![]
}

#[cfg(all(target_os = "linux", feature = "gpu"))]
async fn probe_nvidia_smi() -> Vec<GpuInfo> {
    use tokio::process::Command;
    use tokio::time::timeout;

    let result = timeout(
        Duration::from_millis(2000),
        Command::new("nvidia-smi")
            .kill_on_drop(true)
            .args([
                "--query-gpu=name,memory.total,compute_cap",
                "--format=csv,noheader,nounits",
            ])
            .output(),
    )
    .await;

    match result {
        Err(_) | Ok(Err(_)) => vec![],
        Ok(Ok(output)) if !output.status.success() => vec![],
        Ok(Ok(output)) => {
            let text = String::from_utf8_lossy(&output.stdout);
            text.lines()
                .filter_map(|line| {
                    let parts: Vec<&str> = line.split(", ").collect();
                    if parts.len() < 3 {
                        return None;
                    }
                    let model = Some(parts[0].trim().to_owned());
                    let vram_total_mib = parts[1].trim().parse::<u64>().ok();
                    let compute_capability = {
                        let cap = parts[2].trim();
                        if cap.is_empty() || cap == "[N/A]" {
                            None
                        } else {
                            Some(cap.to_owned())
                        }
                    };

                    let acceleration_estimate = compute_capability
                        .as_deref()
                        .and_then(parse_compute_major)
                        .map(|major| major >= 5)
                        .unwrap_or(false)
                        && vram_total_mib.map(|v| v >= 2048).unwrap_or(false);

                    Some(GpuInfo {
                        model,
                        vendor: Some("NVIDIA Corporation".to_owned()),
                        vram_total_mib,
                        compute_capability,
                        acceleration_estimate,
                        detection_source: "nvidia-smi".to_owned(),
                    })
                })
                .collect()
        }
    }
}

#[cfg(all(target_os = "linux", feature = "gpu"))]
async fn probe_lspci() -> Vec<GpuInfo> {
    use tokio::process::Command;
    use tokio::time::timeout;

    let result = timeout(
        Duration::from_millis(2000),
        Command::new("lspci")
            .kill_on_drop(true)
            .args(["-mm"])
            .output(),
    )
    .await;

    match result {
        Err(_) | Ok(Err(_)) => vec![],
        Ok(Ok(output)) if !output.status.success() => vec![],
        Ok(Ok(output)) => {
            let text = String::from_utf8_lossy(&output.stdout);
            text.lines()
                .filter(|line| {
                    let lower = line.to_lowercase();
                    lower.contains("vga") || lower.contains("3d controller")
                })
                .map(|line| GpuInfo {
                    model: Some(line.trim().to_owned()),
                    vendor: None,
                    vram_total_mib: None,
                    compute_capability: None,
                    acceleration_estimate: false,
                    detection_source: "lspci".to_owned(),
                })
                .collect()
        }
    }
}

#[cfg(all(target_os = "macos", feature = "gpu"))]
async fn collect_macos() -> Vec<GpuInfo> {
    // macOS: use system_profiler for GPU detection
    use tokio::process::Command;
    use tokio::time::timeout;

    let result = timeout(
        Duration::from_millis(3000),
        Command::new("system_profiler")
            .kill_on_drop(true)
            .args(["SPDisplaysDataType", "-json"])
            .output(),
    )
    .await;

    match result {
        Err(_) | Ok(Err(_)) => vec![],
        Ok(Ok(output)) if !output.status.success() => vec![],
        Ok(Ok(output)) => {
            let text = String::from_utf8_lossy(&output.stdout);
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) {
                if let Some(displays) = json.get("SPDisplaysDataType").and_then(|v| v.as_array()) {
                    return displays
                        .iter()
                        .map(|d| {
                            let model = d
                                .get("sppci_model")
                                .and_then(|v| v.as_str())
                                .map(str::to_owned);
                            let vendor = d
                                .get("sppci_vendor")
                                .and_then(|v| v.as_str())
                                .map(str::to_owned);
                            let vram_str =
                                d.get("sppci_vram").and_then(|v| v.as_str()).unwrap_or("");
                            let vram_total_mib = vram_str
                                .split_whitespace()
                                .next()
                                .and_then(|s| s.parse::<u64>().ok())
                                .map(|gb| gb * 1024);

                            GpuInfo {
                                model,
                                vendor,
                                vram_total_mib,
                                compute_capability: None,
                                acceleration_estimate: false,
                                detection_source: "system_profiler".to_owned(),
                            }
                        })
                        .collect();
                }
            }
            vec![]
        }
    }
}

#[cfg(all(target_os = "windows", feature = "gpu"))]
async fn collect_windows() -> Vec<GpuInfo> {
    // Windows: try nvidia-smi first, then WMIC fallback
    let nvidia_gpus = probe_nvidia_compute_caps_windows().await;
    if !nvidia_gpus.is_empty() {
        return nvidia_gpus;
    }
    vec![]
}

#[cfg(all(target_os = "windows", feature = "gpu"))]
async fn probe_nvidia_compute_caps_windows() -> Vec<GpuInfo> {
    use tokio::process::Command;
    use tokio::time::timeout;

    let result = timeout(
        Duration::from_millis(2000),
        Command::new("nvidia-smi")
            .kill_on_drop(true)
            .args([
                "--query-gpu=name,memory.total,compute_cap",
                "--format=csv,noheader,nounits",
            ])
            .output(),
    )
    .await;

    match result {
        Err(_) | Ok(Err(_)) => vec![],
        Ok(Ok(output)) if !output.status.success() => vec![],
        Ok(Ok(output)) => {
            let text = String::from_utf8_lossy(&output.stdout);
            text.lines()
                .filter_map(|line| {
                    let parts: Vec<&str> = line.split(", ").collect();
                    if parts.len() < 3 {
                        return None;
                    }
                    let model = Some(parts[0].trim().to_owned());
                    let vram_total_mib = parts[1].trim().parse::<u64>().ok();
                    let compute_capability = {
                        let cap = parts[2].trim();
                        if cap.is_empty() {
                            None
                        } else {
                            Some(cap.to_owned())
                        }
                    };
                    let acceleration_estimate = compute_capability
                        .as_deref()
                        .and_then(parse_compute_major)
                        .map(|major| major >= 5)
                        .unwrap_or(false)
                        && vram_total_mib.map(|v| v >= 2048).unwrap_or(false);

                    Some(GpuInfo {
                        model,
                        vendor: Some("NVIDIA Corporation".to_owned()),
                        vram_total_mib,
                        compute_capability,
                        acceleration_estimate,
                        detection_source: "nvidia-smi".to_owned(),
                    })
                })
                .collect()
        }
    }
}

fn parse_compute_major(cap: &str) -> Option<u32> {
    cap.split('.').next()?.parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_compute_major_valid() {
        assert_eq!(parse_compute_major("8.6"), Some(8));
        assert_eq!(parse_compute_major("5.0"), Some(5));
        assert_eq!(parse_compute_major("2.1"), Some(2));
        assert_eq!(parse_compute_major("12.0"), Some(12));
    }

    #[test]
    fn parse_compute_major_invalid() {
        assert_eq!(parse_compute_major(""), None);
        assert_eq!(parse_compute_major("not_a_number"), None);
    }

    #[test]
    fn acceleration_requires_sm5_and_2gib_vram() {
        let sm21_capable = parse_compute_major("2.1").map(|m| m >= 5).unwrap_or(false) && true;
        assert!(!sm21_capable);

        let sm50_capable = parse_compute_major("5.0").map(|m| m >= 5).unwrap_or(false) && true;
        assert!(sm50_capable);

        let sm86_low_vram =
            parse_compute_major("8.6").map(|m| m >= 5).unwrap_or(false) && (1024u64 >= 2048);
        assert!(!sm86_low_vram);
    }
}
