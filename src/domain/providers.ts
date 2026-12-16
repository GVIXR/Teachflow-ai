import { FieldReader, isRecord, type Validation } from "./core/validation";

/**
 * AI provider configuration. This is everything the frontend may know about a
 * provider: the API key itself is never part of it. Keys are stored by the
 * Rust side in OS secure storage; the frontend only sees whether one exists.
 */
export const httpProviderProtocols = [
  "openai",
  "anthropic",
  "gemini",
  "openai-compatible",
  "ollama",
] as const;

/**
 * CLI-based cloud agents invoked via their own logged-in headless mode.
 * TeachFlow AI never reads or scrapes CLI auth tokens.
 */
export const cliProviderProtocols = ["agy", "claude-code", "codex"] as const;

export type HttpProviderProtocol = (typeof httpProviderProtocols)[number];
export type CliProviderProtocol = (typeof cliProviderProtocols)[number];

export const providerProtocols = [
  ...httpProviderProtocols,
  ...cliProviderProtocols,
] as const;
export type ProviderProtocol = (typeof providerProtocols)[number];

export function isCliProtocol(
  protocol: ProviderProtocol,
): protocol is CliProviderProtocol {
  return (cliProviderProtocols as readonly string[]).includes(protocol);
}

export const cliCommandDefaults: Readonly<Record<CliProviderProtocol, string>> =
  {
    agy: "agy",
    "claude-code": "claude",
    codex: "codex",
  };

export interface ProviderPreset {
  id: string;
  label: string;
  protocol: ProviderProtocol;
  kind: ProviderKind;
  baseUrl: string;
  model: string;
}

export const providerPresets: readonly ProviderPreset[] = [
  {
    id: "ollama",
    label: "Local Ollama",
    protocol: "ollama",
    kind: "local",
    baseUrl: "http://localhost:11434",
    model: "",
  },
  {
    id: "lm-studio",
    label: "LM Studio",
    protocol: "openai-compatible",
    kind: "local",
    baseUrl: "http://localhost:1234/v1",
    model: "",
  },
  {
    id: "openai",
    label: "OpenAI",
    protocol: "openai",
    kind: "cloud",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
  },
  {
    id: "anthropic",
    label: "Anthropic",
    protocol: "anthropic",
    kind: "cloud",
    baseUrl: "https://api.anthropic.com",
    model: "claude-sonnet-4-6",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    protocol: "openai-compatible",
    kind: "cloud",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.0-flash",
  },
  {
    id: "claude-code",
    label: "Claude Code CLI",
    protocol: "claude-code",
    kind: "cloud",
    baseUrl: "",
    model: "default",
  },
];

export function defaultBaseUrlFor(
  protocol: ProviderProtocol,
  kind: ProviderKind,
): string {
  switch (protocol) {
    case "openai":
      return "https://api.openai.com/v1";
    case "anthropic":
      return "https://api.anthropic.com";
    case "ollama":
      return "http://localhost:11434";
    case "openai-compatible":
      return kind === "local" ? "http://localhost:1234/v1" : "";
    default:
      return "";
  }
}

/** `local` = runs on this computer; content never leaves the device. */
export type ProviderKind = "cloud" | "local";

export type ProviderAuthMode = "api-key" | "cli-session" | "none";

/** Kinds each protocol may be used as (an OpenAI-compatible server can be either). */
const protocolKinds: Readonly<
  Record<ProviderProtocol, readonly ProviderKind[]>
> = {
  openai: ["cloud"],
  anthropic: ["cloud"],
  gemini: ["cloud"],
  "openai-compatible": ["cloud", "local"],
  ollama: ["local"],
  agy: ["cloud"],
  "claude-code": ["cloud"],
  codex: ["cloud"],
};

/** Which kinds a protocol supports. */
export function kindsForProtocol(
  protocol: ProviderProtocol,
): readonly ProviderKind[] {
  return protocolKinds[protocol];
}

export function providerAuthMode(
  protocol: ProviderProtocol,
  kind: ProviderKind,
): ProviderAuthMode {
  if (isCliProtocol(protocol)) return "cli-session";
  return kind === "cloud" ? "api-key" : "none";
}

/**
 * Generates a valid provider ID from a human-readable label.
 * Result: lowercase slug + 4-char random suffix, max 64 chars, [a-z0-9-_]+.
 */
export function generateProviderId(label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 55);
  const suffix = Math.random().toString(36).slice(2, 6).padEnd(4, "0");
  return slug ? `${slug}-${suffix}` : suffix;
}

export type CredentialStatus = "none" | "stored";

export interface ProviderConfig {
  id: string;
  label: string;
  kind: ProviderKind;
  protocol: ProviderProtocol;
  baseUrl: string;
  model: string;
  credential: CredentialStatus;
}

/** What a generated resource records about where it came from. */
export interface ProviderSummary {
  providerId: string;
  label: string;
  kind: ProviderKind;
  model: string;
}

const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Cloud API providers must authenticate; local and CLI-session providers do not store keys here. */
export function requiresCredential(
  config: Pick<ProviderConfig, "kind"> &
    Partial<Pick<ProviderConfig, "protocol">>,
): boolean {
  if (config.protocol && isCliProtocol(config.protocol)) return false;
  return config.kind === "cloud";
}

export function summarizeProvider(config: ProviderConfig): ProviderSummary {
  return {
    providerId: config.id,
    label: config.label,
    kind: config.kind,
    model: config.model,
  };
}

/**
 * Validates a provider configuration from a form or from storage. Unknown
 * fields (including any `apiKey`) are dropped, never copied.
 */
export function validateProviderConfig(
  raw: unknown,
): Validation<ProviderConfig> {
  const data = isRecord(raw) ? raw : {};
  const r = new FieldReader();

  const id = r.text(data.id, "id", 64);
  const label = r.text(data.label, "label", 60);
  const protocol = r.oneOf(data.protocol, "protocol", providerProtocols);
  const kind = r.oneOf(data.kind, "kind", ["cloud", "local"] as const);
  const model = r.text(data.model, "model", 120);
  const isCli = protocol !== undefined && isCliProtocol(protocol);
  const baseUrl = isCli
    ? (r.optionalText(data.baseUrl, "baseUrl", 300) ?? "")
    : r.text(data.baseUrl, "baseUrl", 300);
  const credential: CredentialStatus =
    !isCli && data.credential === "stored" ? "stored" : "none";

  if (protocol && kind && !protocolKinds[protocol].includes(kind)) {
    r.fail("kind", "not_allowed");
  }

  if (isCli && baseUrl) {
    if (/\s/.test(baseUrl)) {
      r.fail("baseUrl", "invalid_format");
    }
  } else if (!isCli && baseUrl && kind) {
    let url: URL | undefined;
    try {
      url = new URL(baseUrl);
    } catch {
      r.fail("baseUrl", "invalid_format");
    }
    if (url) {
      if (url.protocol !== "https:" && url.protocol !== "http:") {
        r.fail("baseUrl", "invalid_format");
      } else if (url.username || url.password) {
        // Credentials embedded in a URL would end up in plain config.
        r.fail("baseUrl", "not_allowed");
      } else if (kind === "cloud" && url.protocol !== "https:") {
        r.fail("baseUrl", "not_allowed", { reason: "https_required" });
      } else if (kind === "local" && !loopbackHosts.has(url.hostname)) {
        // "Local" must really mean this computer, or the privacy promise breaks.
        r.fail("baseUrl", "not_allowed", { reason: "loopback_required" });
      }
    }
  }

  return r.finish(() => ({
    id: id!,
    label: label!,
    kind: kind!,
    protocol: protocol!,
    baseUrl: isCli ? (baseUrl ?? "") : baseUrl!.replace(/\/+$/, ""),
    model: model!,
    credential,
  }));
}
