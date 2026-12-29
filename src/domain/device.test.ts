import { describe, expect, it } from "vitest";
import {
  classifyCapability,
  classifyModels,
  type HardwareInfo,
  type GpuInfo,
} from "./device";

function hw(overrides?: Partial<HardwareInfo>): HardwareInfo {
  return {
    cpu: {
      model: "Test CPU",
      vendor: null,
      logicalCores: 4,
      physicalCores: 2,
      frequencyMhz: 2500,
      arch: "x86_64",
      ...overrides?.cpu,
    },
    memory: {
      totalMib: 8192,
      availableMib: 6000,
      swapTotalMib: 2048,
      ...overrides?.memory,
    },
    os: {
      name: "Linux",
      version: "24.04",
      kernelVersion: null,
      ...overrides?.os,
    },
    disk: {
      totalGib: null,
      availableGib: null,
      mountPoint: null,
      ...overrides?.disk,
    },
  };
}

const noGpu: GpuInfo[] = [];

// -- classifyCapability --

describe("classifyCapability — RAM tiers (MiB boundaries)", () => {
  it("3072 MiB → Tier 0 (Incompatible)", () => {
    const r = classifyCapability(
      hw({
        memory: { totalMib: 3072, availableMib: 2048, swapTotalMib: 0 },
      }),
      noGpu,
    );
    expect(r.level).toBe(0);
  });
  it("4096 MiB → Tier 1 (Limited)", () => {
    const r = classifyCapability(
      hw({
        memory: { totalMib: 4096, availableMib: 3000, swapTotalMib: 0 },
      }),
      noGpu,
    );
    expect(r.level).toBe(1);
  });
  it("7883 MiB → Tier 1, NOT Tier 2 (boundary at 8192)", () => {
    const r = classifyCapability(
      hw({
        memory: { totalMib: 7883, availableMib: 5841, swapTotalMib: 2048 },
      }),
      noGpu,
    );
    expect(r.level).toBe(1);
  });
  it("8192 MiB → Tier 2 (Capable)", () => {
    const r = classifyCapability(
      hw({
        memory: { totalMib: 8192, availableMib: 6000, swapTotalMib: 0 },
      }),
      noGpu,
    );
    expect(r.level).toBe(2);
  });
  it("16384 MiB → Tier 3 (Strong)", () => {
    const r = classifyCapability(
      hw({
        memory: { totalMib: 16384, availableMib: 12000, swapTotalMib: 0 },
      }),
      noGpu,
    );
    expect(r.level).toBe(3);
  });
  it("32768 MiB → Tier 4 (Powerhouse)", () => {
    const r = classifyCapability(
      hw({
        memory: { totalMib: 32768, availableMib: 24000, swapTotalMib: 0 },
      }),
      noGpu,
    );
    expect(r.level).toBe(4);
  });
});

describe("classifyCapability — memory pressure", () => {
  it("available < 30% of total → downgrade 1", () => {
    const r = classifyCapability(
      hw({
        memory: { totalMib: 8192, availableMib: 2000, swapTotalMib: 0 },
      }),
      noGpu,
    );
    expect(r.level).toBe(1);
    expect(r.factors.some((f) => f.code === "highMemoryPressure")).toBe(true);
  });
  it("available 30–40% → warning only, no tier change", () => {
    const r = classifyCapability(
      hw({
        memory: { totalMib: 8192, availableMib: 2867, swapTotalMib: 0 },
      }),
      noGpu,
    );
    expect(r.level).toBe(2);
    expect(r.factors.some((f) => f.code === "someMemoryPressure")).toBe(true);
  });
});

describe("classifyCapability — CPU threads", () => {
  it("1 logical core → downgrade 2", () => {
    const r = classifyCapability(
      hw({
        cpu: {
          model: "X",
          vendor: null,
          logicalCores: 1,
          physicalCores: 1,
          frequencyMhz: 2000,
          arch: "x86_64",
        },
      }),
      noGpu,
    );
    expect(r.level).toBeLessThanOrEqual(1);
  });
  it("2 logical cores → downgrade 1 for Tier ≥ 2", () => {
    const r = classifyCapability(
      hw({
        memory: { totalMib: 8192, availableMib: 6000, swapTotalMib: 0 },
        cpu: {
          model: "X",
          vendor: null,
          logicalCores: 2,
          physicalCores: 1,
          frequencyMhz: 2000,
          arch: "x86_64",
        },
      }),
      noGpu,
    );
    expect(r.level).toBe(1);
  });
  it("4 logical cores → no modifier", () => {
    const r = classifyCapability(hw(), noGpu);
    expect(r.level).toBe(2);
  });
});

describe("classifyCapability — GPU acceleration", () => {
  it("capable GPU upgrades tier by 1", () => {
    const gpu: GpuInfo = {
      model: "RTX 3080",
      vendor: "NVIDIA",
      vramTotalMib: 10240,
      computeCapability: "8.6",
      accelerationEstimate: true,
      detectionSource: "test",
    };
    const r = classifyCapability(hw(), [gpu]);
    expect(r.level).toBe(3);
  });
  it("old GPU (SM 2.1, Fermi) with accelerationEstimate=false → no upgrade", () => {
    const gpu: GpuInfo = {
      model: "GT 520M",
      vendor: "NVIDIA",
      vramTotalMib: 512,
      computeCapability: "2.1",
      accelerationEstimate: false,
      detectionSource: "test",
    };
    const r = classifyCapability(hw(), [gpu]);
    expect(r.level).toBe(2);
    expect(
      r.factors.some(
        (f) => f.code === "gpuTooOld" && f.values?.version === "2.1",
      ),
    ).toBe(true);
  });
});

// -- classifyModels --

describe("classifyModels — basic classification", () => {
  it("TinyLlama is comfortable with 5841 MiB and 4 threads", () => {
    const models = classifyModels(5841, 4);
    const tiny = models.find((m) => m.ollamaId === "tinyllama:1.1b")!;
    expect(tiny.status).toBe("comfortable");
  });
  it("Llama 3.1 70B is not_recommended with 5841 MiB", () => {
    const models = classifyModels(5841, 4);
    const large = models.find((m) => m.ollamaId === "llama3.1:70b")!;
    expect(large.status).toBe("not_recommended");
  });
  it("model requiring 4 threads is not_recommended with 2 threads even if RAM ok", () => {
    const models = classifyModels(10000, 2);
    const llama3 = models.find((m) => m.ollamaId === "llama3.2:3b")!;
    expect(llama3.status).toBe("not_recommended");
  });
  it("totalRequired × 1.25 fits → comfortable", () => {
    const models = classifyModels(1958, 4);
    const tiny = models.find((m) => m.ollamaId === "tinyllama:1.1b")!;
    expect(tiny.status).toBe("comfortable");
  });
  it("totalRequired fits but not × 1.25 → possible", () => {
    const models = classifyModels(1700, 4);
    const tiny = models.find((m) => m.ollamaId === "tinyllama:1.1b")!;
    expect(tiny.status).toBe("possible");
  });
  it("less RAM than totalRequired → not_recommended", () => {
    const models = classifyModels(500, 4);
    const tiny = models.find((m) => m.ollamaId === "tinyllama:1.1b")!;
    expect(tiny.status).toBe("not_recommended");
  });
});
