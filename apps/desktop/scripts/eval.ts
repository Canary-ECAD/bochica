// Runs the Local mode evaluation (docs/eval.md) against a fake EPLAN with made-up data:
//
//   bun run eval --provider lmstudio --model qwen3-4b
//   bun run eval --provider anthropic --model claude-sonnet-5-5 --out baseline.json
//   bun run eval --provider ollama --model llama3.2 --tasks parts-count-en,device-k1-en --repeat 3
//
// Keys come from the provider's environment variables (ANTHROPIC_API_KEY…); local servers need
// none. Prints one row per task and the totals; --out writes every result as JSON.

import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createModel, getProvider, type KeyPool, providerIds } from "@bochica/agent";
import type { ProviderId, TurnEvent } from "@bochica/shared";
import { runTask } from "../src/eval/run";
import { type TaskResult, totals } from "../src/eval/score";
import { TASKS } from "../src/eval/tasks";

const { values } = parseArgs({
  options: {
    provider: { type: "string" },
    model: { type: "string" },
    tasks: { type: "string" },
    out: { type: "string" },
    repeat: { type: "string", default: "1" },
    verbose: { type: "boolean", default: false },
  },
});

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const provider = values.provider as ProviderId | undefined;
if (!provider || !providerIds.includes(provider)) {
  fail(`--provider is one of: ${providerIds.filter((id) => id !== "claude-agent").join(", ")}`);
}
if (provider === "claude-agent") fail("Claude Agent is not supported by the evaluation yet.");
const modelId = values.model ?? fail("--model is required (the provider's model id).");
const repeat = Math.max(1, Number(values.repeat) || 1);

const info = getProvider(provider);
const key =
  info.auth === "local" ? "" : (info.envVars.map((name) => process.env[name]).find(Boolean) ?? "");
if (info.auth !== "local" && !key) fail(`Set ${info.envVars.join(" or ")} to the provider's key.`);
const pool: KeyPool = { keys: () => [{ id: "env", key, paused: false }], report: () => {} };
const model = createModel(provider, pool, modelId);

const wanted = values.tasks?.split(",").map((id) => id.trim());
const tasks = wanted ? TASKS.filter((task) => wanted.includes(task.id)) : TASKS;
const unknown = wanted?.filter((id) => !TASKS.some((task) => task.id === id)) ?? [];
if (unknown.length > 0) fail(`Unknown tasks: ${unknown.join(", ")}`);

/** --verbose: what the model did, as it happens. */
function show(event: TurnEvent): void {
  if (event.type === "tool-call")
    console.log(`      → ${event.tool} ${JSON.stringify(event.input)}`);
  if (event.type === "tool-result")
    console.log(`      ← ${event.status}: ${event.output.slice(0, 160).replaceAll("\n", " ")}`);
  if (event.type === "error") console.log(`      ! ${event.code}: ${event.message.slice(0, 300)}`);
  if (event.type === "turn-end") console.log(`      ■ ${event.reason}`);
}

/** Writes every result so far as JSON: after each task, so a long run cut short keeps its work. */
function save(file: string): void {
  writeFileSync(
    file,
    `${JSON.stringify(
      {
        provider,
        model: modelId,
        date: new Date().toISOString().slice(0, 10),
        repeat,
        totals: totals(results),
        results: results.map(({ answer, ...rest }) => ({
          ...rest,
          answer: answer.slice(0, 2_000),
        })),
      },
      null,
      2,
    )}\n`,
  );
}

const percent = (share: number) => `${Math.round(share * 100)}%`;
const results: TaskResult[] = [];
console.log(`${provider} / ${modelId}: ${tasks.length} tasks${repeat > 1 ? ` × ${repeat}` : ""}\n`);
for (let round = 0; round < repeat; round++) {
  for (const task of tasks) {
    // oxlint-disable-next-line no-await-in-loop -- one task at a time: a local model runs one call
    const result = await runTask(task, model, values.verbose ? show : undefined);
    results.push(result);
    if (values.out) save(values.out);
    const row = [
      result.passed ? "PASS" : "FAIL",
      task.id.padEnd(28),
      `${result.made}/${result.required} calls`.padEnd(10),
      `${result.modelCalls} model calls`.padEnd(15),
      `${result.inputTokens + result.outputTokens} tokens`.padEnd(14),
      `${(result.ms / 1000).toFixed(1)} s`,
    ].join("  ");
    console.log(row);
    for (const failure of result.failures) console.log(`      - ${failure}`);
  }
}

const sum = totals(results);
console.log(
  [
    "",
    `passed      ${sum.passed}/${sum.tasks} (${percent(sum.passRate)})`,
    `tool choice ${percent(sum.toolChoice)} of the required calls`,
    `model calls ${sum.modelCalls} (${(sum.modelCalls / Math.max(1, sum.tasks)).toFixed(1)} per task)`,
    `tokens      ${sum.inputTokens} in, ${sum.outputTokens} out`,
    `time        ${(sum.ms / 1000).toFixed(0)} s`,
  ].join("\n"),
);

if (values.out) {
  save(values.out);
  console.log(`\nwrote ${values.out}`);
}
