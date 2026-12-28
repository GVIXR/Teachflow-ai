import { describe, expect, it } from "vitest";
import { uiLocales } from "./preferences";
import { parsePreferences } from "./preferences";

describe("preferences locale", () => {
  it("supports English and Indonesian", () => {
    expect(uiLocales).toEqual(["en", "id"]);
  });

  it("accepts id and keeps other preferences", () => {
    const parsed = parsePreferences({
      uiLocale: "id",
      defaultOutputLanguage: "id",
      uiTheme: "dark",
      activeProviderId: "provider-1",
    });

    expect(parsed.uiLocale).toBe("id");
    expect(parsed.defaultOutputLanguage).toBe("id");
    expect(parsed.uiTheme).toBe("dark");
    expect(parsed.activeProviderId).toBe("provider-1");
  });

  it("falls back an invalid uiLocale to en without dropping other preferences", () => {
    const parsed = parsePreferences({
      uiLocale: "fr",
      defaultOutputLanguage: "id",
      uiTheme: "light",
      activeProviderId: "provider-2",
    });

    expect(parsed.uiLocale).toBe("en");
    expect(parsed.defaultOutputLanguage).toBe("id");
    expect(parsed.uiTheme).toBe("light");
    expect(parsed.activeProviderId).toBe("provider-2");
  });
});
