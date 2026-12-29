import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { format, useMessages } from "../../i18n";
import {
  classifyCapability,
  classifyModels,
  type CapabilityTier,
  type GpuInfo,
  type HardwareInfo,
  type LocalSoftware,
  type ModelRecommendation,
  type ModelStatus,
} from "../../domain/device";
import { getDeviceInfo, getLocalSoftware } from "../../lib/device";
import type { AppError } from "../../domain/core/errors";
import styles from "./DevicePanel.module.css";

type PagePhase = "loading" | "ready" | "error";

function Frame({
  description,
  action,
  children,
}: {
  description: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className={styles.headerRow}>
        <p className={styles.intro}>{description}</p>
        {action}
      </div>
      {children}
    </div>
  );
}

/** Settings, This device: hardware and what it means for local AI. */
export function DevicePanel() {
  const m = useMessages();
  const page = m.pages.device;

  const [phase, setPhase] = useState<PagePhase>("loading");
  const [error, setError] = useState<AppError | null>(null);
  const [hardware, setHardware] = useState<HardwareInfo | null>(null);
  const [gpus, setGpus] = useState<GpuInfo[]>([]);
  const [software, setSoftware] = useState<LocalSoftware | null>(null);
  const [capability, setCapability] = useState<CapabilityTier | null>(null);
  const [models, setModels] = useState<ModelRecommendation[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadTrigger, setLoadTrigger] = useState(0);

  const load = useCallback(() => {
    setRefreshing(true);
    setLoadTrigger((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([getDeviceInfo(), getLocalSoftware()]).then(
      ([deviceResult, softwareResult]) => {
        if (!active) return;
        setRefreshing(false);
        if (!deviceResult.ok) {
          setError(deviceResult.error);
          setPhase("error");
          return;
        }
        const [hw, gpuList] = deviceResult.value;
        const sw = softwareResult.ok ? softwareResult.value : null;

        const tier = classifyCapability(hw, gpuList);
        const recs = classifyModels(
          hw.memory.availableMib,
          hw.cpu.logicalCores,
        );

        setHardware(hw);
        setGpus(gpuList);
        setSoftware(sw);
        setCapability(tier);
        setModels(recs);
        setPhase("ready");
      },
    );
    return () => {
      active = false;
    };
  }, [loadTrigger]);

  if (phase === "loading" && !refreshing) {
    return (
      <Frame description={page.description}>
        <LoadingState />
      </Frame>
    );
  }

  if (phase === "error") {
    return (
      <Frame description={page.description}>
        <ErrorState
          title={page.loadError}
          details={error?.message}
          detailsLabel={m.states.errorDetails}
          action={<Button onClick={load}>{page.retry}</Button>}
        />
      </Frame>
    );
  }

  return (
    <Frame
      description={page.description}
      action={
        <Button onClick={load} disabled={refreshing} size="sm">
          {refreshing ? page.refreshing : page.refreshButton}
        </Button>
      }
    >
      {hardware && (
        <>
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>{page.sections.hardware}</h2>
            <dl className={styles.specs}>
              <HwRow label={page.hardware.cpu}>
                {hardware.cpu.model === "Unknown"
                  ? page.hardware.unknown
                  : hardware.cpu.model}
                {" · "}
                {hardware.cpu.logicalCores} {page.hardware.threads}
                {hardware.cpu.physicalCores !== null &&
                  ` (${hardware.cpu.physicalCores} ${page.hardware.cores})`}
                {hardware.cpu.frequencyMhz !== null &&
                  ` · ${hardware.cpu.frequencyMhz} MHz`}
              </HwRow>
              <HwRow label={page.hardware.arch}>{hardware.cpu.arch}</HwRow>
              <HwRow label={page.hardware.ram}>
                {mib(hardware.memory.totalMib)} ·{" "}
                {mib(hardware.memory.availableMib)} {page.hardware.available}
              </HwRow>
              {hardware.memory.swapTotalMib > 0 && (
                <HwRow label={page.hardware.swap}>
                  {mib(hardware.memory.swapTotalMib)}
                </HwRow>
              )}
              <HwRow label={page.hardware.os}>
                {hardware.os.name} {hardware.os.version}
                {hardware.os.kernelVersion && ` · ${hardware.os.kernelVersion}`}
              </HwRow>
              {hardware.disk.totalGib !== null && (
                <HwRow label={page.hardware.storage}>
                  {hardware.disk.totalGib} GiB · {hardware.disk.availableGib}{" "}
                  GiB {page.hardware.free}
                  {hardware.disk.mountPoint && ` (${hardware.disk.mountPoint})`}
                </HwRow>
              )}

              {gpus.length > 0 ? (
                gpus.map((gpu, i) => <GpuRow key={i} gpu={gpu} page={page} />)
              ) : (
                <HwRow label={page.hardware.gpu}>{page.hardware.unknown}</HwRow>
              )}
            </dl>
          </section>

          {capability && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>
                {page.sections.capability}
              </h2>
              <div className={styles.tierCard}>
                <div className={styles.tierHeader}>
                  <TierBadge
                    level={capability.level}
                    label={page.capability.tiers[capability.level].label}
                  />
                  <p className={styles.tierDescription}>
                    {page.capability.tiers[capability.level].description}
                  </p>
                </div>
                {capability.factors.length > 0 && (
                  <div className={styles.tierFactors}>
                    <p className={styles.tierFactorsLabel}>
                      {page.capability.factors}
                    </p>
                    <ul className={styles.factorList}>
                      {capability.factors.map((f) => (
                        <li key={f.code} className={styles.factorItem}>
                          {format(
                            page.capability.factorTexts[f.code],
                            f.values,
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className={styles.estimateNote}>
                  {page.capability.estimateNote}
                </p>
              </div>
            </section>
          )}

          {software && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>
                {page.sections.localSoftware}
              </h2>
              <dl className={styles.specs}>
                <HwRow label={page.software.ollama}>
                  <ProbeStatusDisplay status={software.ollama} page={page} />
                </HwRow>
                <HwRow label={page.software.lmStudio}>
                  <ProbeStatusDisplay status={software.lmStudio} page={page} />
                </HwRow>
              </dl>
              {software.ollama.status === "notFound" && (
                <p className={styles.softwareHint}>
                  {page.software.installHint}
                </p>
              )}
            </section>
          )}

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>
              {page.sections.modelRecommendations}
            </h2>
            <p className={styles.disclaimerNote}>
              {page.models.estimateDisclaimer}
            </p>
            <ModelTable models={models} page={page} />
          </section>
        </>
      )}
    </Frame>
  );
}

// -- Sub-components --

function HwRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <dt className={styles.specLabel}>{label}</dt>
      <dd className={styles.specValue}>{children}</dd>
    </>
  );
}

function GpuRow({
  gpu,
  page,
}: {
  gpu: GpuInfo;
  page: ReturnType<typeof useMessages>["pages"]["device"];
}) {
  const model = gpu.model ?? page.hardware.unknown;
  const vendor = gpu.vendor ? `${gpu.vendor} · ` : "";
  const vram =
    gpu.vramTotalMib !== null ? mib(gpu.vramTotalMib) : page.hardware.unknown;
  const cc = gpu.computeCapability ?? page.hardware.unknown;
  const accel = gpu.accelerationEstimate
    ? page.hardware.accelerationYes
    : page.hardware.accelerationNo;

  return (
    <>
      <HwRow label={page.hardware.gpu}>
        {vendor}
        {model}
      </HwRow>
      <HwRow label={page.hardware.vram}>{vram}</HwRow>
      <HwRow label={page.hardware.computeCapability}>{cc}</HwRow>
      <HwRow label={page.hardware.gpuAcceleration}>
        <span
          className={
            gpu.accelerationEstimate ? styles.accelYes : styles.accelNo
          }
        >
          {accel}
        </span>
      </HwRow>
    </>
  );
}

function TierBadge({ level, label }: { level: number; label: string }) {
  const variant =
    level === 0
      ? "danger"
      : level === 1
        ? "warning"
        : level === 2
          ? "info"
          : level === 3
            ? "success"
            : "active";
  return (
    <Badge variant={variant} size="md">
      {label}
    </Badge>
  );
}

function ProbeStatusDisplay({
  status,
  page,
}: {
  status: LocalSoftware["ollama"];
  page: ReturnType<typeof useMessages>["pages"]["device"];
}) {
  if (status.status === "running") {
    return (
      <span className={styles.statusRunning}>{page.software.running}</span>
    );
  }
  if (status.status === "notFound") {
    return (
      <span className={styles.statusNotFound}>{page.software.notFound}</span>
    );
  }
  if (status.status === "timeout") {
    return (
      <span className={styles.statusTimeout}>{page.software.timeout}</span>
    );
  }
  return (
    <span className={styles.statusError}>
      {page.software.error}: {status.message}
    </span>
  );
}

function ModelTable({
  models,
  page,
}: {
  models: ModelRecommendation[];
  page: ReturnType<typeof useMessages>["pages"]["device"];
}) {
  const comfortable = models.filter((m) => m.status === "comfortable");
  const possible = models.filter((m) => m.status === "possible");

  return (
    <div className={styles.modelGroups}>
      {comfortable.length > 0 && (
        <ModelGroup
          title={page.models.comfortable}
          hint={page.models.comfortableHint}
          models={comfortable}
          variant="comfortable"
          page={page}
        />
      )}
      {possible.length > 0 && (
        <ModelGroup
          title={page.models.possible}
          hint={page.models.possibleHint}
          models={possible}
          variant="possible"
          page={page}
        />
      )}
      {comfortable.length === 0 && possible.length === 0 && (
        <p className={styles.noModels}>{page.models.notRecommendedHint}</p>
      )}
    </div>
  );
}

function ModelGroup({
  title,
  hint,
  models,
  variant,
  page,
}: {
  title: string;
  hint: string;
  models: ModelRecommendation[];
  variant: ModelStatus;
  page: ReturnType<typeof useMessages>["pages"]["device"];
}) {
  const statusClass =
    variant === "comfortable" ? styles.modelComfortable : styles.modelPossible;

  return (
    <div>
      <h3 className={styles.modelGroupTitle}>
        {title}
        <span className={styles.modelGroupHint}> — {hint}</span>
      </h3>
      <ul className={styles.modelList}>
        {models.map((m) => (
          <li
            key={m.ollamaId}
            className={[styles.modelItem, statusClass].join(" ")}
          >
            <div className={styles.modelName}>{m.name}</div>
            <div className={styles.modelMeta}>
              {format(page.models.needs, {
                params: m.params,
                memory: Math.round(
                  (m.weightsMib + m.kvCacheMib + m.runtimeMib) / 1024,
                ),
                threads: m.minThreads,
              })}
            </div>
            <div className={styles.modelNote}>
              {page.models.notes[m.ollamaId]}
            </div>
            <code className={styles.modelPull}>
              {page.models.pullCommand} {m.ollamaId}
            </code>
          </li>
        ))}
      </ul>
    </div>
  );
}

// -- Helpers --

function mib(mibValue: number): string {
  if (mibValue <= 0) return "—";
  if (mibValue >= 1024) {
    return `${(mibValue / 1024).toFixed(1)} GiB`;
  }
  return `${mibValue} MiB`;
}
