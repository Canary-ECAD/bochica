import type { EvalTask, ExpectedCall } from "./tasks";

// Scoring one run of a task, and the totals over a run of the whole set. Pure functions, so the
// rules are tested without a model.

export interface RecordedCall {
  tool: string;
  input: unknown;
  status?: string;
}

export interface TaskRun {
  calls: RecordedCall[];
  answer: string;
  /** Why the turn ended: stop, length, token_cap, aborted, or error:<code>. */
  end: string;
  /** What the fake says the run changed wrong, or null. */
  stateFailure: string | null;
  modelCalls: number;
  inputTokens: number;
  outputTokens: number;
  ms: number;
}

export interface TaskResult extends TaskRun {
  id: string;
  passed: boolean;
  failures: string[];
  /** Required calls, and how many of them happened. */
  required: number;
  made: number;
}

const lower = (text: string) => text.toLowerCase();

function names(call: ExpectedCall): string[] {
  return Array.isArray(call.tool) ? call.tool : [call.tool];
}

function describe(call: ExpectedCall): string {
  const args = call.args?.length ? ` with ${call.args.join(", ")}` : "";
  return `${names(call).join(" or ")}${args}`;
}

/** Whether a recorded call satisfies an expected one. */
export function callMatches(expected: ExpectedCall, call: RecordedCall): boolean {
  if (!names(expected).includes(call.tool)) return false;
  const input = lower(JSON.stringify(call.input ?? {}));
  return (expected.args ?? []).every((arg) => input.includes(lower(arg)));
}

export function scoreTask(task: EvalTask, run: TaskRun): TaskResult {
  const failures: string[] = [];
  if (run.end.startsWith("error")) failures.push(`the turn failed (${run.end})`);
  const expected = task.calls ?? [];
  let made = 0;
  for (const call of expected) {
    if (run.calls.some((c) => callMatches(call, c))) made++;
    else failures.push(`did not call ${describe(call)}`);
  }
  for (const tool of task.forbidden ?? []) {
    if (run.calls.some((c) => c.tool === tool)) failures.push(`called ${tool}, which it must not`);
  }
  const answer = lower(run.answer);
  const check = task.answer;
  if (check) {
    for (const text of check.includes ?? [])
      if (!answer.includes(lower(text))) failures.push(`the answer does not say "${text}"`);
    if (check.includesAny && !check.includesAny.some((text) => answer.includes(lower(text))))
      failures.push(`the answer says none of: ${check.includesAny.join(" / ")}`);
    for (const text of check.excludes ?? [])
      if (answer.includes(lower(text))) failures.push(`the answer says "${text}"`);
    if (check.matches && !check.matches.test(run.answer))
      failures.push(`the answer does not match ${String(check.matches)}`);
  }
  if (!run.answer.trim()) failures.push("no answer");
  if (run.stateFailure) failures.push(run.stateFailure);
  return {
    id: task.id,
    ...run,
    passed: failures.length === 0,
    failures,
    required: expected.length,
    made,
  };
}

export interface Totals {
  tasks: number;
  passed: number;
  passRate: number;
  /** Required calls made over all required calls. */
  toolChoice: number;
  modelCalls: number;
  inputTokens: number;
  outputTokens: number;
  ms: number;
}

export function totals(results: readonly TaskResult[]): Totals {
  const sum = (pick: (r: TaskResult) => number) => results.reduce((n, r) => n + pick(r), 0);
  const required = sum((r) => r.required);
  const passed = results.filter((r) => r.passed).length;
  return {
    tasks: results.length,
    passed,
    passRate: results.length ? passed / results.length : 0,
    toolChoice: required ? sum((r) => r.made) / required : 1,
    modelCalls: sum((r) => r.modelCalls),
    inputTokens: sum((r) => r.inputTokens),
    outputTokens: sum((r) => r.outputTokens),
    ms: sum((r) => r.ms),
  };
}
