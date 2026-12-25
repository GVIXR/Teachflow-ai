import { isRecord } from "./core/validation";

/** How an agent app starts TeachFlow's MCP server (`get_mcp_launch_info`). */
export interface McpLaunchInfo {
  command: string;
  args: string[];
}

/** The server name the snippets register TeachFlow under. */
export const mcpServerName = "teachflow";

export function parseMcpLaunchInfo(raw: unknown): McpLaunchInfo | null {
  if (!isRecord(raw)) return null;
  const { command, args } = raw;
  if (
    typeof command !== "string" ||
    command === "" ||
    !Array.isArray(args) ||
    !args.every((a) => typeof a === "string")
  ) {
    return null;
  }
  return { command, args: [...args] };
}

/**
 * Quotes one word for a terminal. Plain paths stay bare. Windows paths
 * (with backslashes) get double quotes, which cmd and PowerShell accept;
 * anything else gets POSIX single quotes.
 */
export function shellQuote(word: string): string {
  if (/^[A-Za-z0-9_./:@%+=,-]+$/.test(word)) return word;
  if (word.includes("\\") && !word.includes('"')) return `"${word}"`;
  return `'${word.replace(/'/g, `'\\''`)}'`;
}

/** A `claude mcp add` command the teacher runs themselves. */
export function claudeCodeCommand(info: McpLaunchInfo): string {
  return [
    "claude",
    "mcp",
    "add",
    "--scope",
    "user",
    mcpServerName,
    "--",
    shellQuote(info.command),
    ...info.args.map(shellQuote),
  ].join(" ");
}

/** The `mcpServers` entry for Claude Desktop's config file. */
export function claudeDesktopConfig(info: McpLaunchInfo): string {
  return JSON.stringify(
    {
      mcpServers: {
        [mcpServerName]: { command: info.command, args: info.args },
      },
    },
    null,
    2,
  );
}
