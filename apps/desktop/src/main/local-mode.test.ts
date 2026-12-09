import { describe, expect, test } from "bun:test";
import { systemPrompt } from "@bochica/agent";
import { localMcpTools, localPartsTools, localTools } from "@bochica/eplan";

describe("Local mode's prompt", () => {
  test("names only tools Local mode offers, and every one of them", () => {
    const offered = new Set([
      ...localTools,
      ...Object.values(localMcpTools).flat(),
      ...localPartsTools,
    ]);
    const named = new Set(
      systemPrompt("local").match(/\b(?:eplan2027_search|eplan_[a-z_]+|parts_[a-z]+)\b/g) ?? [],
    );
    expect([...named].filter((name) => !offered.has(name))).toEqual([]);
    expect([...offered].filter((name) => !named.has(name))).toEqual([]);
  });
});
