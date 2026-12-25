import { describe, expect, it } from "vitest";
import {
  claudeCodeCommand,
  claudeDesktopConfig,
  parseMcpLaunchInfo,
  shellQuote,
} from "./mcp";

describe("parseMcpLaunchInfo", () => {
  it("reads what get_mcp_launch_info returns", () => {
    const raw = { command: "/opt/TeachFlow.AppImage", args: ["--mcp"] };
    expect(parseMcpLaunchInfo(raw)).toEqual(raw);
  });

  it("rejects anything else", () => {
    expect(parseMcpLaunchInfo({ command: "", args: [] })).toBeNull();
    expect(parseMcpLaunchInfo({ command: "/x", args: [1] })).toBeNull();
    expect(parseMcpLaunchInfo("teachflow")).toBeNull();
  });
});

describe("shellQuote", () => {
  it("leaves plain paths bare", () => {
    expect(shellQuote("/usr/bin/teachflow-ai")).toBe("/usr/bin/teachflow-ai");
    expect(shellQuote("--mcp")).toBe("--mcp");
  });

  it("single-quotes POSIX paths with spaces or quotes", () => {
    expect(shellQuote("/home/a b/teachflow")).toBe("'/home/a b/teachflow'");
    expect(shellQuote("/home/o'neil/tf")).toBe("'/home/o'\\''neil/tf'");
  });

  it("double-quotes Windows paths", () => {
    expect(shellQuote("C:\\Program Files\\TeachFlow\\teachflow-ai.exe")).toBe(
      '"C:\\Program Files\\TeachFlow\\teachflow-ai.exe"',
    );
  });
});

describe("snippets", () => {
  const info = { command: "/home/a b/teachflow-ai", args: ["--mcp"] };

  it("builds a claude mcp add command for every project", () => {
    expect(claudeCodeCommand(info)).toBe(
      "claude mcp add --scope user teachflow -- '/home/a b/teachflow-ai' --mcp",
    );
  });

  it("builds a Claude Desktop mcpServers entry", () => {
    expect(JSON.parse(claudeDesktopConfig(info))).toEqual({
      mcpServers: { teachflow: info },
    });
  });
});
