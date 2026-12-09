// Compares two evaluation runs (`bun run eval --out …`), e.g. a model before and after a prompt
// change, or two models:
//
//   bun run eval:compare before.json after.json
//
// Prints the totals side by side and every task whose result changed.

import { readFileSync } from "node:fs";
import { z } from "zod";

const Run = z.object({
  provider: z.string(),
  model: z.string(),
  date: z.string(),
  totals: z.object({
    tasks: z.number(),
    passed: z.number(),
    passRate: z.number(),
    toolChoice: z.number(),
    modelCalls: z.number(),
    inputTokens: z.number(),
    outputTokens: z.number(),
    ms: z.number(),
  }),
  results: z.array(
    z.object({ id: z.string(), passed: z.boolean(), failures: z.array(z.string()) }),
  ),
});
type Run = z.infer<typeof Run>;

const [first, second] = process.argv.slice(2);
if (!first || !second) {
  console.error("Usage: bun run eval:compare <before.json> <after.json>");
  process.exit(1);
}
const read = (file: string): Run => Run.parse(JSON.parse(readFileSync(file, "utf8")));
const a = read(first);
const b = read(second);

const percent = (share: number) => `${Math.round(share * 100)}%`;
const name = (run: Run) => `${run.provider}/${run.model} (${run.date})`;
const rows: Array<[string, string, string]> = [
  [
    "passed",
    `${a.totals.passed}/${a.totals.tasks} ${percent(a.totals.passRate)}`,
    `${b.totals.passed}/${b.totals.tasks} ${percent(b.totals.passRate)}`,
  ],
  ["tool choice", percent(a.totals.toolChoice), percent(b.totals.toolChoice)],
  [
    "model calls / task",
    (a.totals.modelCalls / Math.max(1, a.totals.tasks)).toFixed(1),
    (b.totals.modelCalls / Math.max(1, b.totals.tasks)).toFixed(1),
  ],
  [
    "tokens / task",
    String(
      Math.round((a.totals.inputTokens + a.totals.outputTokens) / Math.max(1, a.totals.tasks)),
    ),
    String(
      Math.round((b.totals.inputTokens + b.totals.outputTokens) / Math.max(1, b.totals.tasks)),
    ),
  ],
  [
    "seconds / task",
    (a.totals.ms / 1000 / Math.max(1, a.totals.tasks)).toFixed(1),
    (b.totals.ms / 1000 / Math.max(1, b.totals.tasks)).toFixed(1),
  ],
];
console.log(`${"".padEnd(20)}${name(a).padEnd(40)}${name(b)}`);
for (const [label, left, right] of rows)
  console.log(`${label.padEnd(20)}${left.padEnd(40)}${right}`);

// A task run several times (--repeat) counts as passed when every run passed.
const outcome = (run: Run) => {
  const byTask = new Map<string, { passed: boolean; failures: string[] }>();
  for (const result of run.results) {
    const seen = byTask.get(result.id);
    byTask.set(result.id, {
      passed: (seen?.passed ?? true) && result.passed,
      failures: seen?.failures.length ? seen.failures : result.failures,
    });
  }
  return byTask;
};
const before = outcome(a);
const after = outcome(b);
const changed = [...new Set([...before.keys(), ...after.keys()])].filter(
  (id) => before.get(id)?.passed !== after.get(id)?.passed,
);
console.log(changed.length > 0 ? "\nChanged:" : "\nNo task changed.");
for (const id of changed) {
  const now = after.get(id);
  const was = before.get(id);
  const label = !was ? "new " : !now ? "gone" : now.passed ? "+ now passes" : "- now fails";
  console.log(`  ${label.padEnd(14)}${id}`);
  if (now && !now.passed)
    for (const failure of now.failures) console.log(`                ${failure}`);
}
