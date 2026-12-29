export interface CpuInfo {
  model: string;
  vendor: string | null;
  logicalCores: number;
  physicalCores: number | null;
  frequencyMhz: number | null;
  arch: string;
}

export interface MemoryInfo {
  totalMib: number;
  availableMib: number;
  swapTotalMib: number;
}

export interface OsInfo {
  name: string;
  version: string;
  kernelVersion: string | null;
}

export interface DiskInfo {
  totalGib: number | null;
  availableGib: number | null;
  mountPoint: string | null;
}

export interface HardwareInfo {
  cpu: CpuInfo;
  memory: MemoryInfo;
  os: OsInfo;
  disk: DiskInfo;
}

export interface GpuInfo {
  model: string | null;
  vendor: string | null;
  vramTotalMib: number | null;
  computeCapability: string | null;
  accelerationEstimate: boolean;
  detectionSource: string;
}

export type ProbeStatus =
  | { status: "running" }
  | { status: "notFound" }
  | { status: "timeout" }
  | { status: "error"; message: string };

export interface LocalSoftware {
  ollama: ProbeStatus;
  lmStudio: ProbeStatus;
}

// -- Capability tiers --

export type CapabilityLevel = 0 | 1 | 2 | 3 | 4;

/** What influenced the level. The text for each `code` is in the catalog. */
export interface CapabilityFactor {
  code:
    | "highMemoryPressure"
    | "someMemoryPressure"
    | "oneThread"
    | "twoThreads"
    | "manyThreads"
    | "cpu32Bit"
    | "arm64"
    | "slowCpu"
    | "gpu"
    | "gpuTooOld"
    | "gpuUnclear";
  values?: Record<string, string | number>;
}

export interface CapabilityTier {
  level: CapabilityLevel;
  factors: CapabilityFactor[];
}

export function classifyCapability(
  hw: HardwareInfo,
  gpus: GpuInfo[],
): CapabilityTier {
  const { memory, cpu } = hw;
  const factors: CapabilityFactor[] = [];

  let tier: CapabilityLevel;
  if (memory.totalMib < 4096) tier = 0;
  else if (memory.totalMib < 8192) tier = 1;
  else if (memory.totalMib < 16384) tier = 2;
  else if (memory.totalMib < 32768) tier = 3;
  else tier = 4;

  if (memory.totalMib > 0) {
    const availRatio = memory.availableMib / memory.totalMib;
    if (availRatio < 0.3) {
      tier = clamp(tier - 1);
      factors.push({ code: "highMemoryPressure" });
    } else if (availRatio < 0.4) {
      factors.push({ code: "someMemoryPressure" });
    }
  }

  if (cpu.logicalCores < 2) {
    tier = clamp(tier - 2);
    factors.push({ code: "oneThread" });
  } else if (cpu.logicalCores === 2) {
    if (tier >= 2) tier = clamp(tier - 1);
    factors.push({ code: "twoThreads" });
  } else if (cpu.logicalCores >= 8) {
    factors.push({ code: "manyThreads" });
  }

  if (cpu.arch === "x86") {
    tier = clamp(tier - 1);
    factors.push({ code: "cpu32Bit" });
  } else if (cpu.arch === "aarch64") {
    factors.push({ code: "arm64" });
  }

  if (cpu.frequencyMhz !== null && cpu.frequencyMhz < 1800) {
    if (tier >= 2) tier = clamp(tier - 1);
    factors.push({ code: "slowCpu", values: { mhz: cpu.frequencyMhz } });
  }

  const capableGpu = gpus.find((g) => g.accelerationEstimate);
  if (capableGpu) {
    tier = clamp(tier + 1);
    factors.push({ code: "gpu", values: { name: capableGpu.model ?? "GPU" } });
  } else if (gpus.length > 0) {
    const g = gpus[0];
    if (g.computeCapability !== null) {
      factors.push({
        code: "gpuTooOld",
        values: { name: g.model ?? "GPU", version: g.computeCapability },
      });
    } else if (g.model !== null) {
      factors.push({ code: "gpuUnclear", values: { name: g.model } });
    }
  }

  return { level: tier, factors };
}

function clamp(tier: number): CapabilityLevel {
  return Math.max(0, Math.min(4, tier)) as CapabilityLevel;
}

// -- Model recommendations --

export type ModelStatus = "comfortable" | "possible" | "not_recommended";

export type ModelId = (typeof MODEL_CATALOG)[number]["ollamaId"];

export interface ModelRecommendation {
  ollamaId: ModelId;
  name: string;
  params: string;
  weightsMib: number;
  kvCacheMib: number;
  runtimeMib: number;
  minThreads: number;
  status: ModelStatus;
}

const RUNTIME_OVERHEAD_MIB = 600;

const MODEL_CATALOG = [
  {
    ollamaId: "tinyllama:1.1b",
    name: "TinyLlama 1.1B",
    params: "1.1B",
    weightsMib: 710,
    kvCacheMib: 256,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 2,
  },
  {
    ollamaId: "gemma2:2b",
    name: "Gemma 2 2B",
    params: "2B",
    weightsMib: 1600,
    kvCacheMib: 256,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 2,
  },
  {
    ollamaId: "llama3.2:3b",
    name: "Llama 3.2 3B",
    params: "3B",
    weightsMib: 1900,
    kvCacheMib: 512,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
  },
  {
    ollamaId: "phi3:mini",
    name: "Phi-3 Mini 3.8B",
    params: "3.8B",
    weightsMib: 2300,
    kvCacheMib: 512,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
  },
  {
    ollamaId: "qwen2.5:3b",
    name: "Qwen 2.5 3B",
    params: "3B",
    weightsMib: 1900,
    kvCacheMib: 512,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
  },
  {
    ollamaId: "mistral:7b",
    name: "Mistral 7B",
    params: "7B",
    weightsMib: 4100,
    kvCacheMib: 1024,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
  },
  {
    ollamaId: "llama3.1:8b",
    name: "Llama 3.1 8B",
    params: "8B",
    weightsMib: 4700,
    kvCacheMib: 1024,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
  },
  {
    ollamaId: "qwen2.5:7b",
    name: "Qwen 2.5 7B",
    params: "7B",
    weightsMib: 4300,
    kvCacheMib: 1024,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
  },
  {
    ollamaId: "mistral-nemo:12b",
    name: "Mistral NeMo 12B",
    params: "12B",
    weightsMib: 7000,
    kvCacheMib: 2048,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 8,
  },
  {
    ollamaId: "llama3.1:70b",
    name: "Llama 3.1 70B Q4",
    params: "70B",
    weightsMib: 40000,
    kvCacheMib: 8192,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 16,
  },
] as const satisfies ReadonlyArray<
  Omit<ModelRecommendation, "status" | "ollamaId"> & { ollamaId: string }
>;

export function classifyModels(
  availableMib: number,
  logicalCores: number,
): ModelRecommendation[] {
  return MODEL_CATALOG.map((m) => {
    const totalRequired = m.weightsMib + m.kvCacheMib + m.runtimeMib;
    const comfortableThreshold = Math.ceil(totalRequired * 1.25);
    const threadOk = logicalCores >= m.minThreads;

    let status: ModelStatus;
    if (!threadOk || availableMib < totalRequired) {
      status = "not_recommended";
    } else if (availableMib >= comfortableThreshold) {
      status = "comfortable";
    } else {
      status = "possible";
    }
    return { ...m, status };
  });
}
