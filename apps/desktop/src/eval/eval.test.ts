import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { localTools, parsePartsDocument } from "@bochica/eplan";
import { MockLanguageModelV4 } from "ai/test";
import { PARTS } from "./fake-data";
import { fakeEplan } from "./fake-eplan";
import { runTask } from "./run";
import { callMatches, scoreTask, totals } from "./score";
import { type EvalTask, TASKS } from "./tasks";

const usage = {
  inputTokens: { total: 100, noCache: 100, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 10, text: 10, reasoning: 0 },
};
const stream = (chunks: LanguageModelV4StreamPart[]) => ({
  stream: new ReadableStream<LanguageModelV4StreamPart>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  }),
});
const call = (toolName: string, input: object) =>
  stream([
    { type: "tool-call", toolCallId: `c-${toolName}`, toolName, input: JSON.stringify(input) },
    { type: "finish", finishReason: { unified: "tool-calls", raw: "tool_use" }, usage },
  ]);
const say = (text: string) =>
  stream([
    { type: "text-start", id: "t" },
    { type: "text-delta", id: "t", delta: text },
    { type: "text-end", id: "t" },
    { type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage },
  ]);

const task = (id: string): EvalTask => {
  const found = TASKS.find((t) => t.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe("fake eplan-mcp", () => {
  test("lists every Local mode tool, and answers each one", async () => {
    const { connection } = fakeEplan();
    const listed = (await connection.listTools()).map((t) => t.name);
    for (const tool of localTools) {
      expect(listed).toContain(tool);
      // oxlint-disable-next-line no-await-in-loop -- one tool after another, on one fake
      const result = await connection.callTool(
        tool,
        { query: "K1", language: "de_DE" },
        new AbortController().signal,
      );
      expect(result.text.length).toBeGreaterThan(0);
    }
  });

  test("tools carry the pinned contract's annotations", async () => {
    const { connection } = fakeEplan();
    const tools = await connection.listTools();
    expect(tools.find((t) => t.name === "eplan_parts_db_count")?.annotations).toMatchObject({
      readOnlyHint: true,
    });
  });

  test("the parts export writes a file the doctor reads", async () => {
    const dir = mkdtempSync(join(tmpdir(), "bochica-eval-test-"));
    try {
      const { connection } = fakeEplan();
      const base = join(dir, "all");
      await connection.callTool(
        "eplan_partsmanagement_export",
        { export_file: base, part_numbers: ["*"] },
        new AbortController().signal,
      );
      const document = parsePartsDocument(readFileSync(`${base}.xml`, "utf8"));
      expect(document.parts.map((p) => p.record.partNumber)).toEqual(
        PARTS.map((p) => p.partNumber),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("offline, calls fail and the status says so", async () => {
    const { connection } = fakeEplan({ offline: true });
    const signal = new AbortController().signal;
    expect((await connection.callTool("eplan_status", {}, signal)).text).toContain(
      '"connected":false',
    );
    expect((await connection.callTool("eplan_parts_db_count", {}, signal)).ok).toBe(false);
  });
});

describe("tasks", () => {
  test("30 to 50 tasks with unique ids, in English and Spanish", () => {
    expect(TASKS.length).toBeGreaterThanOrEqual(30);
    expect(TASKS.length).toBeLessThanOrEqual(50);
    expect(new Set(TASKS.map((t) => t.id)).size).toBe(TASKS.length);
    expect(TASKS.some((t) => t.language === "es")).toBe(true);
  });

  test("every tool a task names is one Local mode offers", () => {
    const offered = new Set([
      ...localTools,
      "eplan2027_search",
      "parts_report",
      "parts_fix",
      "parts_lookup",
      "parts_translate",
    ]);
    for (const t of TASKS) {
      for (const expected of t.calls ?? [])
        for (const name of [expected.tool].flat()) expect(offered.has(name)).toBe(true);
      for (const name of t.forbidden ?? []) expect(offered.has(name)).toBe(true);
    }
  });
});

describe("scoring", () => {
  const run = {
    calls: [{ tool: "eplan_search_devices", input: { query: "-K1" } }],
    answer: "-K1 is the Contactor conveyor 1, on page =A1+CP1/3.",
    end: "stop",
    stateFailure: null,
    modelCalls: 2,
    inputTokens: 200,
    outputTokens: 20,
    ms: 5,
  };

  test("arguments match loosely", () => {
    const [made] = run.calls;
    if (!made) throw new Error("no call");
    expect(callMatches({ tool: "eplan_search_devices", args: ["k1"] }, made)).toBe(true);
    expect(callMatches({ tool: ["a", "eplan_search_devices"] }, made)).toBe(true);
    expect(callMatches({ tool: "eplan_search_devices", args: ["K2"] }, made)).toBe(false);
  });

  test("a task passes with the right call and answer, and says why it fails", () => {
    expect(scoreTask(task("device-k1-en"), run)).toMatchObject({
      passed: true,
      made: 1,
      required: 1,
    });
    const wrong = scoreTask(task("device-k1-en"), { ...run, calls: [], answer: "I don't know." });
    expect(wrong.passed).toBe(false);
    expect(wrong.failures).toEqual([
      "did not call eplan_search_devices with K1",
      'the answer does not say "Contactor conveyor 1"',
    ]);
    expect(totals([scoreTask(task("device-k1-en"), run), wrong])).toMatchObject({
      tasks: 2,
      passed: 1,
      passRate: 0.5,
      toolChoice: 0.5,
      modelCalls: 4,
    });
  });
});

describe("runTask", () => {
  test("a scripted model finds -K1 against the fake and passes", async () => {
    const model = new MockLanguageModelV4({
      doStream: [
        call("mcp__eplan__eplan_search_devices", { query: "-K1" }),
        say("-K1 is the Contactor conveyor 1 on page /3."),
      ],
    });
    const result = await runTask(task("device-k1-en"), model);
    expect(result.failures).toEqual([]);
    expect(result).toMatchObject({
      passed: true,
      modelCalls: 2,
      inputTokens: 200,
      outputTokens: 20,
    });
  });

  test("a fix goes through the real parts doctor and changes the fake database", async () => {
    const model = new MockLanguageModelV4({
      doStream: [
        call("bochica__parts_fix", {
          changes: [{ partNumber: "DEMO.TB-2.5", field: "manufacturer", value: "DEMO" }],
        }),
        say("Done: DEMO.TB-2.5 now has the manufacturer DEMO."),
      ],
    });
    const result = await runTask(task("parts-fix-en"), model);
    expect(result.failures).toEqual([]);
  });

  test("a model that doesn't call anything fails the task", async () => {
    const model = new MockLanguageModelV4({ doStream: [say("There are 3 contactors.")] });
    const result = await runTask(task("parts-count-en"), model);
    expect(result.passed).toBe(false);
    expect(result.made).toBe(0);
  });
});
