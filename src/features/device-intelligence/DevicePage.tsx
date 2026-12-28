import { useCallback, useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { format, useMessages } from "../../i18n";
import { useNavigate } from "../../lib/navigation";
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
import styles from "./DevicePage.module.css";

type PagePhase = "loading" | "ready" | "error";

export function DevicePage() {
  const m = useMessages();
  const page = m.pages.device;
  const navigate = useNavigate();

  const [phase, setPhase] = useState<PagePhase>("loading");
  const [error, setError] = useState<AppError | null>(null);
  const [hardware, setHardware] = useState<HardwareInfo | null>(null);
  const [gpus, setGpus] = useState<GpuInfo[]>([]);
  const [software, setSoftware] = useState<LocalSoftware | null>(null);
  const [softwareError, setSoftwareError] = useState(false);
  const [capability, setCapability] = useState<CapabilityTier | null>(null);
  const [models, setModels] = useState<ModelRecommendation[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<string>("");
  const [loadTrigger, setLoadTrigger] = useState(0);

  const load = useCallback(() => {
    setRefreshing(true);
    setRefreshStatus("");
    setLoadTrigger((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const isRefresh = loadTrigger > 0;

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
        setSoftwareError(!softwareResult.ok);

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
        if (isRefresh) {
          setRefreshStatus(page.refreshedStatus);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [loadTrigger, page.refreshedStatus]);

  if (phase === "loading" && !refreshing) {
    return (
      <Page title={page.title} description={page.description}>
        <LoadingState />
      </Page>
    );
  }

  if (phase === "error") {
    return (
      <Page title={page.title} description={page.description}>
        <ErrorState
          title={page.loadError}
          details={error?.message}
          detailsLabel={m.states.errorDetails}
          action={<Button onClick={load}>{page.retry}</Button>}
        />
      </Page>
    );
  }

  return (
    <Page title={page.title} description={page.description}>
      <div className={styles.headerRow}>
        {refreshStatus && (
          <p className={styles.refreshStatus} role="status">
            {refreshStatus}
          </p>
        )}
        <Button onClick={load} disabled={refreshing} size="sm">
          {refreshing ? page.refreshing : page.refreshButton}
        </Button>
      </div>

      {hardware && (
        <>
          {capability && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>
                {page.sections.capability}
              </h2>
              <div className={styles.tierCard}>
                <div className={styles.tierHeader}>
                  <TierBadge
                    level={capability.level}
                    label={capability.label}
                  />
                  <strong className={styles.verdictHeadline}>
                    {capability.level >= 2
                      ? page.capability.verdictReady
                      : page.capability.verdictCloud}
                  </strong>
                </div>
                <p className={styles.tierDescription}>
                  {capability.description}
                </p>
                <p className={styles.estimateNote}>
                  {page.capability.estimateNote}
                </p>
                {capability.factors.length > 0 && (
                  <details className={styles.details}>
                    <summary className={styles.detailsSummary}>
                      {page.capability.factors}
                    </summary>
                    <ul className={styles.factorList}>
                      {capability.factors.map((f, i) => (
                        <li key={i} className={styles.factorItem}>
                          {f}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            </section>
          )}

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>
              {page.sections.localSoftware}
            </h2>
            {softwareError && (
              <p className={styles.statusError} role="alert">
                {page.softwareLoadError}
              </p>
            )}
            <dl className={styles.specs}>
              {software && (
                <>
                  <HwRow label={page.software.ollama}>
                    <div className={styles.softwareRow}>
                      <ProbeStatusDisplay
                        status={software.ollama}
                        page={page}
                      />
                      {software.ollama.status === "Running" && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            navigate("aiProviders", {
                              addProviderPreset: {
                                protocol: "ollama",
                                label: "Local Ollama",
                                baseUrl: "http://localhost:11434",
                                kind: "local",
                              },
                            })
                          }
                        >
                          {page.software.connectOllama}
                        </Button>
                      )}
                    </div>
                  </HwRow>
                  <HwRow label={page.software.lmStudio}>
                    <div className={styles.softwareRow}>
                      <ProbeStatusDisplay
                        status={software.lmStudio}
                        page={page}
                      />
                      {software.lmStudio.status === "Running" && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            navigate("aiProviders", {
                              addProviderPreset: {
                                protocol: "openai-compatible",
                                label: "LM Studio",
                                baseUrl: "http://localhost:1234/v1",
                                kind: "local",
                              },
                            })
                          }
                        >
                          {page.software.connectLmStudio}
                        </Button>
                      )}
                    </div>
                  </HwRow>
                </>
              )}
              <HwRow label={page.software.cliAgents}>
                <div className={styles.softwareRow}>
                  <span>{page.software.cliAgentsHint}</span>
                  <Button
                    size="sm"
                    onClick={() =>
                      navigate("aiProviders", {
                        addProviderPreset: {
                          protocol: "claude-code",
                          label: "Claude Code CLI",
                          baseUrl: "",
                          kind: "cloud",
                          model: "default",
                        },
                      })
                    }
                  >
                    {page.software.configureCli}
                  </Button>
                </div>
              </HwRow>
            </dl>
            {software && software.ollama.status === "NotFound" && (
              <p className={styles.softwareHint}>{page.software.installHint}</p>
            )}
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>
              {page.sections.modelRecommendations}
            </h2>
            <p className={styles.disclaimerNote}>
              {page.models.estimateDisclaimer}
            </p>
            <ModelTable models={models} page={page} />
          </section>

          <section className={styles.section}>
            <details className={styles.details}>
              <summary className={styles.detailsSummary}>
                {page.sections.hardware} — {mib(hardware.memory.totalMib)}{" "}
                {page.hardware.ram} · {hardware.cpu.logicalCores}{" "}
                {page.hardware.threads}
              </summary>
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
                  {hardware.os.kernelVersion &&
                    ` · ${hardware.os.kernelVersion}`}
                </HwRow>
                {hardware.disk.totalGib !== null && (
                  <HwRow label={page.hardware.storage}>
                    {hardware.disk.totalGib} GiB · {hardware.disk.availableGib}{" "}
                    GiB {page.hardware.free}
                    {hardware.disk.mountPoint &&
                      ` (${hardware.disk.mountPoint})`}
                  </HwRow>
                )}

                {gpus.length > 0 ? (
                  gpus.map((gpu, i) => <GpuRow key={i} gpu={gpu} page={page} />)
                ) : (
                  <HwRow label={page.hardware.gpu}>
                    {page.hardware.unknown}
                  </HwRow>
                )}
              </dl>
            </details>
          </section>
        </>
      )}
    </Page>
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
    : gpu.computeCapability === null && gpu.vramTotalMib === null
      ? page.hardware.accelerationUnknown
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
  if (status.status === "Running") {
    return (
      <span className={styles.statusRunning}>{page.software.running}</span>
    );
  }
  if (status.status === "NotFound") {
    return (
      <span className={styles.statusNotFound}>{page.software.notFound}</span>
    );
  }
  if (status.status === "Timeout") {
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
      {possible.length > 0 && comfortable.length > 0 && (
        <details className={styles.details}>
          <summary className={styles.detailsSummary}>
            {format(page.models.tightModelsToggle, {
              count: String(possible.length),
            })}
          </summary>
          <ModelGroup
            title={page.models.possible}
            hint={page.models.possibleHint}
            models={possible}
            variant="possible"
            page={page}
          />
        </details>
      )}
      {possible.length > 0 && comfortable.length === 0 && (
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
    <div className={styles.modelGroup}>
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
              {m.params} · ~
              {Math.round((m.weightsMib + m.kvCacheMib + m.runtimeMib) / 1024)}{" "}
              GiB min · {m.minThreads}+ threads
            </div>
            <div className={styles.modelNote}>{m.note}</div>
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
