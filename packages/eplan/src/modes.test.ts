import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contractTools, ToolContract } from "./contract";
import {
  eplanToolInMode,
  LOCAL_MODE_MAX_TOOLS,
  localMcpTools,
  localPartsTools,
  localTools,
  modeListedTools,
} from "./modes";
import { eplanToolPolicy } from "./tool-policy";

const pinned = contractTools(
  ToolContract.parse(
    JSON.parse(readFileSync(join(import.meta.dir, "fixtures", "eplan-mcp-tools.json"), "utf8")),
  ),
);
const pinnedTools = pinned.map((tool) => tool.name);
const policyOf = (name: string) => eplanToolPolicy(pinned.find((t) => t.name === name) ?? { name });

const toolsIn = (mode: "consult" | "tasks" | "draw" | "local") =>
  pinnedTools.filter((tool) => eplanToolInMode(tool, mode));

describe("tools per mode", () => {
  test("every listed tool exists upstream", () => {
    expect([...modeListedTools].filter((t) => !pinnedTools.includes(t))).toEqual([]);
  });

  test("Consult gets no EPLAN tool", () => {
    expect(toolsIn("consult")).toEqual([]);
  });

  test("Tasks gets no placement tool, and everything else", () => {
    const tasks = toolsIn("tasks");
    expect(tasks).not.toContain("eplan_live_place_symbol");
    expect(tasks).not.toContain("eplan_live_create_page");
    expect(tasks).toContain("eplan_set_project_property");
    expect(tasks).toContain("eplan_live_set_function_text");
  });

  test("Draw gets the placement tools", () => {
    const draw = toolsIn("draw");
    for (const tool of [
      "eplan_live_create_page",
      "eplan_live_place_symbol",
      "eplan_live_connect_pins",
      "eplan_list_dialogs",
    ]) {
      expect(draw).toContain(tool);
    }
  });

  test("no mode gets the script host or the clean-up of tools Bochica never enables", () => {
    for (const mode of ["consult", "tasks", "draw", "local"] as const) {
      const tools = toolsIn(mode);
      expect(tools.filter((t) => t.startsWith("eplan_script_"))).toEqual([]);
      expect(tools.filter((t) => t.startsWith("eplan_scratch_symbols_"))).toEqual([]);
      expect(tools).not.toContain("eplan_ui_dismiss_watch_stop");
    }
  });

  test("Tasks gets the new live object tools", () => {
    const tasks = toolsIn("tasks");
    for (const tool of ["eplan_live_objects_read", "eplan_live_objects_edit", "eplan_profile_get"])
      expect(tasks).toContain(tool);
  });

  test("Draw changes nothing project-wide: every change it can make is a drawing tool", () => {
    const writers = toolsIn("draw").filter((t) => policyOf(t).approval !== "never");
    for (const tool of writers)
      expect(
        tool.startsWith("eplan_live_") ||
          tool.startsWith("eplan_insert_") ||
          tool === "eplan_start_ged_interaction",
      ).toBe(true);
    expect(toolsIn("draw")).not.toContain("eplan_project_management");
    expect(toolsIn("draw")).not.toContain("eplan_app_shutdown");
  });

  test("Local gets exactly its short list, all of it upstream", () => {
    expect([...localTools].filter((t) => !pinnedTools.includes(t))).toEqual([]);
    expect(toolsIn("local").toSorted()).toEqual([...localTools].toSorted());
  });

  test("Local shows a small model at most 20 tools in all", () => {
    const docs = Object.values(localMcpTools).flat();
    const total = localTools.size + docs.length + localPartsTools.length;
    expect(LOCAL_MODE_MAX_TOOLS).toBe(20);
    expect(total).toBeLessThanOrEqual(LOCAL_MODE_MAX_TOOLS);
  });

  test("Local never deletes, runs code or changes EPLAN itself", () => {
    for (const tool of toolsIn("local")) expect(policyOf(tool).approval).not.toBe("always");
  });
});
