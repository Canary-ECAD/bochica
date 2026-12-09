// Writes the real descriptions and input schemas of Local mode's eplan-mcp tools to
// packages/eplan/src/fixtures/eplan-mcp-local-tools.json, for the evaluation's fake server
// (src/eval/fake-eplan.ts), and every tool's description to eplan-mcp-tool-docs.json, for S21's
// tool retrieval. Run on Windows after `bun run runtime`, and again after a bump:
//
//   bun run eval:schemas
//
// It starts the bundled server the way the app does (or BOCHICA_EPLAN_MCP_DIR + BOCHICA_PYTHON,
// a developer's checkout); EPLAN itself need not be running, listing tools doesn't touch it.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { McpManager, readOnlyPolicy } from "@bochica/agent";
import { eplanServerLaunch, localTools } from "@bochica/eplan";

const repoRoot = resolve(__dirname, "../../..");
const runtimeRoot = resolve(__dirname, "../runtime");
const fixtures = join(repoRoot, "packages", "eplan", "src", "fixtures");
const fixture = join(fixtures, "eplan-mcp-local-tools.json");
/** Every tool's name and description: what S21's tool retrieval will index. */
const docsFixture = join(fixtures, "eplan-mcp-tool-docs.json");

async function main(): Promise<void> {
  const logDir = mkdtempSync(join(tmpdir(), "bochica-eval-schemas-"));
  const launch = eplanServerLaunch(process.env, runtimeRoot, logDir);
  if (!launch) throw new Error("No eplan-mcp server: run `bun run runtime` first.");
  const manager = new McpManager();
  try {
    await new Promise<void>((done, fail) => {
      const timer = setTimeout(() => fail(new Error("The server didn't start in 60 s.")), 60_000);
      manager.onChange(() => {
        const state = manager.states()[0];
        if (state?.state === "ready") done();
        if (state?.state === "error") fail(new Error(`The server failed: ${state.error ?? ""}`));
        if (state?.state === "ready" || state?.state === "error") clearTimeout(timer);
      });
      manager.configure([
        {
          config: {
            id: "eplan",
            transport: "stdio",
            ...launch,
            required: true,
            policy: readOnlyPolicy,
          },
          enabled: true,
        },
      ]);
    });
    const tools = manager
      .tools()
      .filter((tool) => localTools.has(tool.tool))
      .map((tool) => ({
        name: tool.tool,
        description: tool.description,
        inputSchema: tool.inputSchema,
      }))
      .toSorted((a, b) => a.name.localeCompare(b.name));
    const missing = [...localTools].filter((name) => !tools.some((tool) => tool.name === name));
    if (missing.length > 0) throw new Error(`The server doesn't list: ${missing.join(", ")}`);
    writeFileSync(fixture, `${JSON.stringify(tools, null, 2)}\n`);
    console.log(`wrote ${tools.length} tools to ${fixture}`);
    const docs = manager
      .tools()
      .map((tool) => ({ name: tool.tool, description: tool.description }))
      .toSorted((a, b) => a.name.localeCompare(b.name));
    writeFileSync(docsFixture, `${JSON.stringify(docs, null, 2)}\n`);
    console.log(`wrote the descriptions of ${docs.length} tools to ${docsFixture}`);
  } finally {
    await manager.close();
    rmSync(logDir, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(`[eval:schemas] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
