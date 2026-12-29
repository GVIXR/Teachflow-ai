import { describe, expect, it } from "vitest";
import { catalogs } from "./catalogs";

/** Every text of a catalog by its key, e.g. `nav.items.settings`. */
function texts(value: unknown, path = ""): Array<[string, string]> {
  if (typeof value === "string") return [[path, value]];
  return Object.entries(value as object).flatMap(([key, child]) =>
    texts(child, path ? `${path}.${key}` : key),
  );
}

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

/** Names and words that are the same in Indonesian. */
const sameInIndonesian = [
  "app.name",
  "labels.outputLanguages.id",
  "labels.uiLocales.en",
  "labels.uiLocales.id",
  "labels.providerKinds.cloud",
  "labels.protocols.openai",
  "labels.protocols.anthropic",
  "labels.protocols.gemini",
  "labels.protocols.ollama",
  "pages.resources.detail.model",
  "pages.aiProviders.fields.model",
  "pages.aiProviders.agents.modelLabel",
  "pages.aiProviders.mcp.claudeCodeTitle",
  "pages.aiProviders.mcp.claudeDesktopTitle",
  "pages.quizGenerator.runnerProvider",
  "pages.quizGenerator.editQuestion",
  "pages.device.hardware.cpu",
  "pages.device.hardware.ram",
  "pages.device.hardware.gpu",
  "pages.device.hardware.vram",
  "pages.device.hardware.kernel",
  "pages.device.hardware.unknown",
  "pages.device.software.ollama",
  "pages.device.software.lmStudio",
  "pages.device.models.pullCommand",
];

describe("Indonesian catalog", () => {
  const en = texts(catalogs.en);
  const id = new Map(texts(catalogs.id));

  it("translates every text", () => {
    const same = en.filter(([key, text]) => id.get(key) === text);
    expect(same.map(([key]) => key).sort()).toEqual(
      [...sameInIndonesian].sort(),
    );
  });

  it("keeps the placeholders of every text", () => {
    for (const [key, text] of en) {
      expect(placeholders(id.get(key) ?? ""), key).toEqual(placeholders(text));
    }
  });
});
