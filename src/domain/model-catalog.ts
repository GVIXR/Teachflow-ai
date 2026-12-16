/**
 * Static model catalog for supported AI providers.
 *
 * Data is accurate as of December 2026. Provider APIs evolve quickly —
 * this list is a convenient starting point. Users may always enter a
 * custom model ID not listed here.
 *
 * Sources: OpenAI API docs, Anthropic API docs.
 */
import type { ProviderProtocol } from "./providers";

export interface CatalogModel {
  /** Model ID sent in API requests. */
  id: string;
  /** Human-readable display name. */
  name: string;
  /** Context window in tokens, if known. */
  contextWindow?: number;
  /** Short description. */
  description?: string;
}

/** Returns the static catalog for a given protocol, or [] if none. */
export function getCatalogModels(protocol: ProviderProtocol): CatalogModel[] {
  return CATALOG[protocol] ?? [];
}

/** Returns true if the protocol has a static catalog. */
export function hasCatalog(protocol: ProviderProtocol): boolean {
  const models = CATALOG[protocol];
  return models !== undefined && models.length > 0;
}

const CATALOG: Partial<Record<ProviderProtocol, CatalogModel[]>> = {
  openai: [
    {
      id: "gpt-4o",
      name: "GPT-4o",
      contextWindow: 128_000,
      description: "Most capable multimodal model.",
    },
    {
      id: "gpt-4o-mini",
      name: "GPT-4o Mini",
      contextWindow: 128_000,
      description: "Fast and affordable for lightweight tasks.",
    },
    {
      id: "o1",
      name: "o1 Reasoning",
      contextWindow: 200_000,
      description: "Advanced reasoning model.",
    },
    {
      id: "o1-mini",
      name: "o1-mini",
      contextWindow: 128_000,
      description: "Compact reasoning model.",
    },
    {
      id: "gpt-4-turbo",
      name: "GPT-4 Turbo",
      contextWindow: 128_000,
      description: "Previous-generation GPT-4 with large context.",
    },
    {
      id: "gpt-3.5-turbo",
      name: "GPT-3.5 Turbo",
      contextWindow: 16_385,
      description: "Fast and cost-efficient for simple tasks.",
    },
  ],
  anthropic: [
    {
      id: "claude-sonnet-4-6",
      name: "Claude Sonnet 4.6",
      contextWindow: 200_000,
      description: "Balanced performance and speed.",
    },
    {
      id: "claude-opus-4-5",
      name: "Claude Opus 4.5",
      contextWindow: 200_000,
      description: "Highest capability for complex tasks.",
    },
    {
      id: "claude-3-5-sonnet-20241022",
      name: "Claude 3.5 Sonnet",
      contextWindow: 200_000,
      description: "High performance, cost-efficient.",
    },
    {
      id: "claude-3-5-haiku-20241022",
      name: "Claude 3.5 Haiku",
      contextWindow: 200_000,
      description: "Fastest Claude model.",
    },
    {
      id: "claude-3-opus-20240229",
      name: "Claude 3 Opus",
      contextWindow: 200_000,
      description: "Claude 3 generation flagship.",
    },
  ],
  agy: [
    {
      id: "default",
      name: "CLI Default",
      description: "Uses your logged-in agy CLI active model.",
    },
  ],
  "claude-code": [
    {
      id: "default",
      name: "CLI Default",
      description: "Uses your logged-in Claude Code default model.",
    },
    {
      id: "claude-sonnet-4-6",
      name: "Claude Sonnet 4.6",
      contextWindow: 200_000,
      description: "Balanced performance and speed.",
    },
    {
      id: "claude-opus-4-5",
      name: "Claude Opus 4.5",
      contextWindow: 200_000,
      description: "Highest capability for complex tasks.",
    },
  ],
  codex: [
    {
      id: "default",
      name: "CLI Default",
      description: "Uses your logged-in Codex CLI default model.",
    },
  ],
};
