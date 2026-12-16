use serde::Serialize;
use sysinfo::{Disks, RefreshKind, System};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuInfo {
    pub model: String,
    pub vendor: Option<String>,
    pub logical_cores: u32,
    pub physical_cores: Option<u32>,
    pub frequency_mhz: Option<u64>,
    pub arch: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryInfo {
    pub total_mib: u64,
    pub available_mib: u64,
    pub swap_total_mib: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OsInfo {
    pub name: String,
    pub version: String,
    pub kernel_version: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskInfo {
    pub total_gib: Option<u64>,
    pub available_gib: Option<u64>,
    pub mount_point: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HardwareInfo {
    pub cpu: CpuInfo,
    pub memory: MemoryInfo,
    pub os: OsInfo,
    pub disk: DiskInfo,
}

const BYTES_PER_MIB: u64 = 1024 * 1024;
const BYTES_PER_GIB: u64 = 1024 * 1024 * 1024;

pub fn collect() -> HardwareInfo {
    let refresh = RefreshKind::nothing()
        .with_memory(sysinfo::MemoryRefreshKind::everything())
        .with_cpu(sysinfo::CpuRefreshKind::everything());

    let sys = match System::new_with_specifics(refresh) {
        Ok(s) => s,
        Err(_) => {
            return HardwareInfo {
                cpu: CpuInfo {
                    model: "Unknown".to_owned(),
                    vendor: None,
                    logical_cores: 1,
                    physical_cores: None,
                    frequency_mhz: None,
                    arch: std::env::consts::ARCH.to_owned(),
                },
                memory: MemoryInfo {
                    total_mib: 0,
                    available_mib: 0,
                    swap_total_mib: 0,
                },
                os: collect_os(),
                disk: collect_disk(),
            };
        }
    };

    let cpu = collect_cpu(&sys);
    let memory = collect_memory(&sys);
    let os = collect_os();
    let disk = collect_disk();

    HardwareInfo {
        cpu,
        memory,
        os,
        disk,
    }
}

fn collect_cpu(sys: &System) -> CpuInfo {
    let cpus = sys.cpus();
    let first = cpus.first();

    let model = first
        .map(|c| c.brand().trim().to_owned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Unknown".to_owned());

    let vendor = first
        .map(|c| c.vendor_id().trim().to_owned())
        .filter(|s| !s.is_empty());

    let logical_cores = cpus.len() as u32;

    let physical_cores = System::physical_core_count().ok().map(|n| n as u32);

    let frequency_mhz = cpus.iter().map(|c| c.frequency()).filter(|&f| f > 0).max();

    let arch = std::env::consts::ARCH.to_owned();

    CpuInfo {
        model,
        vendor,
        logical_cores,
        physical_cores,
        frequency_mhz,
        arch,
    }
}

fn collect_memory(sys: &System) -> MemoryInfo {
    let total_mib = sys.total_memory() / BYTES_PER_MIB;
    let available_mib = sys.available_memory() / BYTES_PER_MIB;
    let swap_total_mib = sys.total_swap() / BYTES_PER_MIB;

    MemoryInfo {
        total_mib,
        available_mib,
        swap_total_mib,
    }
}

fn collect_os() -> OsInfo {
    let name = System::name().unwrap_or_else(|_| "Unknown".to_owned());
    let version = System::long_os_version()
        .or_else(|_| System::os_version())
        .unwrap_or_else(|_| "Unknown".to_owned());
    let kernel_version = System::kernel_version().ok();

    OsInfo {
        name,
        version,
        kernel_version,
    }
}

fn collect_disk() -> DiskInfo {
    let disks = match Disks::new_with_refreshed_list() {
        Ok(d) => d,
        Err(_) => {
            return DiskInfo {
                total_gib: None,
                available_gib: None,
                mount_point: None,
            };
        }
    };

    let disk_list: &[sysinfo::Disk] = &disks;

    let root = disk_list
        .iter()
        .find(|d| {
            let mp = d.mount_point().to_string_lossy();
            mp == "/" || mp == "C:\\"
        })
        .or_else(|| disk_list.iter().max_by_key(|d| d.total_space()));

    match root {
        None => DiskInfo {
            total_gib: None,
            available_gib: None,
            mount_point: None,
        },
        Some(d) => DiskInfo {
            total_gib: Some(d.total_space() / BYTES_PER_GIB),
            available_gib: Some(d.available_space() / BYTES_PER_GIB),
            mount_point: Some(d.mount_point().to_string_lossy().to_string()),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn collect_returns_sane_values() {
        let info = collect();
        assert!(!info.cpu.model.is_empty(), "CPU model must not be empty");
        assert!(
            info.cpu.logical_cores >= 1,
            "Must have at least 1 logical core"
        );
        assert!(!info.cpu.arch.is_empty(), "Architecture must not be empty");
        assert!(info.memory.total_mib > 0, "total RAM must be > 0");
        assert!(
            info.memory.available_mib <= info.memory.total_mib,
            "available must not exceed total"
        );
        assert!(!info.os.name.is_empty(), "OS name must not be empty");
    }

    #[test]
    fn memory_values_in_mib_not_bytes() {
        let info = collect();
        assert!(
            info.memory.total_mib >= 512 && info.memory.total_mib <= 4_194_304,
            "total_mib={} is not plausibly in MiB",
            info.memory.total_mib
        );
    }

    #[test]
    fn arch_is_known_value() {
        let info = collect();
        let known = ["x86_64", "aarch64", "x86", "arm", "riscv64", "mips"];
        assert!(
            known.contains(&info.cpu.arch.as_str()),
            "Unexpected arch: {}",
            info.cpu.arch
        );
    }
}
