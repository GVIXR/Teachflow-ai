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
  | { status: "Running" }
  | { status: "NotFound" }
  | { status: "Timeout" }
  | { status: "Error"; message: string };

export interface LocalSoftware {
  ollama: ProbeStatus;
  lmStudio: ProbeStatus;
}

// -- Capability tiers --

export type CapabilityLevel = 0 | 1 | 2 | 3 | 4;

export interface CapabilityTier {
  level: CapabilityLevel;
  label: string;
  description: string;
  factors: string[];
}

const TIER_DEFINITIONS: Record<
  CapabilityLevel,
  { label: string; description: string }
> = {
  0: {
    label: "Not supported",
    description:
      "This device cannot run local AI models. Use cloud providers instead.",
  },
  1: {
    label: "Limited",
    description:
      "Very small models only (1–3B parameters). Expect slow inference.",
  },
  2: {
    label: "Capable",
    description:
      "Small to medium models (3–7B parameters). Reasonable speed with 4+ threads.",
  },
  3: {
    label: "Strong",
    description:
      "Medium to large models (7–13B parameters). Good performance.",
  },
  4: {
    label: "Powerhouse",
    description:
      "Large models (30B+ parameters). Excellent local AI experience.",
  },
};

export function classifyCapability(
  hw: HardwareInfo,
  gpus: GpuInfo[],
): CapabilityTier {
  const { memory, cpu } = hw;
  const factors: string[] = [];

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
      factors.push(
        "High memory pressure — available RAM is under 30% of total. Close other applications.",
      );
    } else if (availRatio < 0.4) {
      factors.push(
        "Moderate memory pressure — available RAM is 30–40% of total. Consider closing background applications.",
      );
    }
  }

  if (cpu.logicalCores < 2) {
    tier = clamp(tier - 2);
    factors.push(
      "Single-threaded CPU — inference will be extremely slow. Local AI is not recommended.",
    );
  } else if (cpu.logicalCores === 2) {
    if (tier >= 2) tier = clamp(tier - 1);
    factors.push(
      "Dual-threaded CPU — inference will be slow on models above 3B parameters.",
    );
  } else if (cpu.logicalCores >= 8) {
    factors.push("8+ CPU threads — good parallelism for local inference.");
  }

  if (cpu.arch === "x86") {
    tier = clamp(tier - 1);
    factors.push(
      "32-bit CPU architecture — most modern GGUF models require 64-bit.",
    );
  } else if (cpu.arch === "aarch64") {
    factors.push(
      "ARM64 architecture detected. If this is Apple Silicon, Metal acceleration may be available through Ollama.",
    );
  }

  if (cpu.frequencyMhz !== null && cpu.frequencyMhz < 1800) {
    if (tier >= 2) tier = clamp(tier - 1);
    factors.push(
      `Low CPU frequency (${cpu.frequencyMhz} MHz) — token generation will be very slow.`,
    );
  }

  const capableGpu = gpus.find((g) => g.accelerationEstimate);
  if (capableGpu) {
    const vramGib =
      capableGpu.vramTotalMib !== null
        ? Math.floor(capableGpu.vramTotalMib / 1024)
        : null;
    tier = clamp(tier + 1);
    factors.push(
      `GPU acceleration available: ${capableGpu.model ?? "GPU"}${
        vramGib !== null ? ` (${vramGib} GiB VRAM)` : ""
      }. Compute capability ${capableGpu.computeCapability ?? "unknown"} ≥ SM 5.0.`,
    );
  } else if (gpus.length > 0) {
    const g = gpus[0];
    if (g.computeCapability !== null) {
      factors.push(
        `GPU present (${g.model ?? "unknown"}, SM ${g.computeCapability}) but compute capability < 5.0 — CUDA offload not supported for LLMs.`,
      );
    } else if (g.model !== null) {
      factors.push(
        `GPU present (${g.model}) — VRAM or compute capability unknown. Acceleration cannot be confirmed.`,
      );
    }
  }

  const def = TIER_DEFINITIONS[tier];
  return {
    level: tier,
    label: def.label,
    description: def.description,
    factors,
  };
}

function clamp(tier: number): CapabilityLevel {
  return Math.max(0, Math.min(4, tier)) as CapabilityLevel;
}

// -- Model recommendations --

export type ModelStatus = "comfortable" | "possible" | "not_recommended";

export interface ModelRecommendation {
  ollamaId: string;
  name: string;
  params: string;
  weightsMib: number;
  kvCacheMib: number;
  runtimeMib: number;
  minThreads: number;
  note: string;
  status: ModelStatus;
}

const RUNTIME_OVERHEAD_MIB = 600;

const MODEL_CATALOG: Omit<ModelRecommendation, "status">[] = [
  {
    ollamaId: "tinyllama:1.1b",
    name: "TinyLlama 1.1B",
    params: "1.1B",
    weightsMib: 710,
    kvCacheMib: 256,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 2,
    note: "Fastest option; suitable for simple text tasks.",
  },
  {
    ollamaId: "gemma2:2b",
    name: "Gemma 2 2B",
    params: "2B",
    weightsMib: 1600,
    kvCacheMib: 256,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 2,
    note: "Google's efficient 2B model; good quality-to-size ratio.",
  },
  {
    ollamaId: "llama3.2:3b",
    name: "Llama 3.2 3B",
    params: "3B",
    weightsMib: 1900,
    kvCacheMib: 512,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
    note: "Meta's current small model; multilingual support.",
  },
  {
    ollamaId: "phi3:mini",
    name: "Phi-3 Mini 3.8B",
    params: "3.8B",
    weightsMib: 2300,
    kvCacheMib: 512,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
    note: "Microsoft's compact model; strong reasoning per parameter.",
  },
  {
    ollamaId: "qwen2.5:3b",
    name: "Qwen 2.5 3B",
    params: "3B",
    weightsMib: 1900,
    kvCacheMib: 512,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
    note: "Multilingual including Indonesian; good for education tasks.",
  },
  {
    ollamaId: "mistral:7b",
    name: "Mistral 7B",
    params: "7B",
    weightsMib: 4100,
    kvCacheMib: 1024,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
    note: "Strong general-purpose 7B model; best for quality-focused use.",
  },
  {
    ollamaId: "llama3.1:8b",
    name: "Llama 3.1 8B",
    params: "8B",
    weightsMib: 4700,
    kvCacheMib: 1024,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
    note: "Meta's current 8B flagship; best balance of quality and size.",
  },
  {
    ollamaId: "qwen2.5:7b",
    name: "Qwen 2.5 7B",
    params: "7B",
    weightsMib: 4300,
    kvCacheMib: 1024,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 4,
    note: "Strong multilingual 7B; recommended for Indonesian content.",
  },
  {
    ollamaId: "mistral-nemo:12b",
    name: "Mistral NeMo 12B",
    params: "12B",
    weightsMib: 7000,
    kvCacheMib: 2048,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 8,
    note: "12B with 128k context; for high-RAM devices.",
  },
  {
    ollamaId: "llama3.1:70b",
    name: "Llama 3.1 70B Q4",
    params: "70B",
    weightsMib: 40000,
    kvCacheMib: 8192,
    runtimeMib: RUNTIME_OVERHEAD_MIB,
    minThreads: 16,
    note: "Requires GPU or ≥ 48 GiB RAM. Best quality.",
  },
];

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
