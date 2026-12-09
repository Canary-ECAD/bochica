import type { AgentTool } from "@bochica/agent";
import { eplanToolInMode, localMcpTools, localPartsTools } from "@bochica/eplan";
import { EPLAN_SERVER_ID } from "./mcp-service";

// Local mode's tools, picked the same way for a chat turn (ChatService) and for the evaluation
// (src/eval), so what is measured is what users get.

/**
 * The tools a Local mode turn offers, out of every ready MCP tool and the parts doctor's tools:
 * eplan-mcp's short list, the docs search and the parts tools. Nothing else.
 */
export function localModeTools(
  mcpTools: readonly AgentTool[],
  partsTools: readonly AgentTool[],
): AgentTool[] {
  return [
    ...mcpTools.filter((tool) =>
      tool.server === EPLAN_SERVER_ID
        ? eplanToolInMode(tool.tool, "local")
        : (localMcpTools[tool.server]?.includes(tool.tool) ?? false),
    ),
    ...partsTools.filter((tool) => localPartsTools.includes(tool.tool)),
  ];
}
