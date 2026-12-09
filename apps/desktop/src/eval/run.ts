import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type Approver,
  completeText,
  type createModel,
  McpManager,
  readOnlyPolicy,
  retryEmptyReplies,
  runTurn,
  systemPrompt,
  taskTokenCapFor,
  toolOutputLimitFor,
} from "@bochica/agent";
import type { TurnEvent } from "@bochica/shared";
import { eplanBlock, eplanConfirmation, eplanToolPolicy } from "@bochica/eplan";
import { localModeTools } from "../main/local-mode";
import { EPLAN_SERVER_ID } from "../main/mcp-service";
import { PartsService } from "../main/parts";
import { fakeDocs, fakeEplan, fakePortal } from "./fake-eplan";
import { type RecordedCall, scoreTask, type TaskResult } from "./score";
import type { EvalTask } from "./tasks";

type LanguageModelV4 = ReturnType<typeof createModel>;

// One task, run the way a Local mode chat turn runs (ChatService): the same tool selection,
// prompt, output limit and token cap, against a fresh fake EPLAN.

/** Longest a task may take; a local model on a small PC can be slow. */
const TASK_TIMEOUT_MS = 10 * 60_000;

/** Counts the model calls a turn makes. */
function counted(model: LanguageModelV4): { model: LanguageModelV4; calls: () => number } {
  let calls = 0;
  const wrapped: LanguageModelV4 = Object.create(model);
  wrapped.doStream = (options) => {
    calls++;
    return model.doStream(options);
  };
  wrapped.doGenerate = (options) => {
    calls++;
    return model.doGenerate(options);
  };
  return { model: wrapped, calls: () => calls };
}

/** A manager whose servers are the fakes, ready once both list their tools. */
async function fakeServers(task: EvalTask) {
  const eplan = fakeEplan(task.fake);
  const manager = new McpManager(async (config) =>
    config.id === EPLAN_SERVER_ID ? eplan.connection : fakeDocs(),
  );
  const ready = new Promise<void>((done) => {
    const check = () => {
      if (manager.isReady(EPLAN_SERVER_ID) && manager.isReady("eplan-docs-2027")) done();
    };
    manager.onChange(check);
    check();
  });
  manager.configure([
    {
      config: {
        id: EPLAN_SERVER_ID,
        transport: "stdio",
        command: "fake",
        args: [],
        env: {},
        required: true,
        policy: eplanToolPolicy,
        confirm: eplanConfirmation,
        block: eplanBlock,
      },
      enabled: true,
    },
    {
      config: {
        id: "eplan-docs-2027",
        transport: "http",
        url: "http://127.0.0.1/fake",
        required: true,
        policy: readOnlyPolicy,
      },
      enabled: true,
    },
  ]);
  await ready;
  return { manager, state: eplan.state };
}

export async function runTask(
  task: EvalTask,
  base: LanguageModelV4,
  /** Sees every event of the turn (the CLI's --verbose). */
  onEvent?: (event: TurnEvent) => void,
): Promise<TaskResult> {
  const root = mkdtempSync(join(tmpdir(), "bochica-eval-"));
  const { manager, state } = await fakeServers(task);
  // Counted inside the retry, so a retried empty reply counts as the two calls it is.
  const { model: inner, calls: modelCalls } = counted(base);
  const model = retryEmptyReplies(inner);
  const language = task.language ?? "en";
  const parts = new PartsService({
    call: (tool, args, signal) => manager.callTool(EPLAN_SERVER_ID, tool, args, signal),
    workRoot: join(root, "parts"),
    backupRoot: join(root, "backups"),
    fetch: fakePortal,
  });
  const tools = localModeTools(
    manager.tools(),
    parts.tools({
      sessionId: task.id,
      folder: root,
      language,
      translate: (system, prompt, signal) => completeText(model, system, prompt, signal),
    }),
  );
  const approve: Approver = async () => (task.deny ? "deny" : "allow");
  const calls = new Map<string, RecordedCall>();
  let answer = "";
  let end = "stop";
  let inputTokens = 0;
  let outputTokens = 0;
  const cap = taskTokenCapFor("local");
  const started = Date.now();
  try {
    for await (const event of runTurn({
      model,
      messages: [{ role: "user", content: task.request }],
      abortSignal: AbortSignal.timeout(TASK_TIMEOUT_MS),
      system: systemPrompt("local"),
      tools,
      approve,
      toolOutputLimit: toolOutputLimitFor("local"),
      ...(cap === undefined ? {} : { maxTaskTokens: cap }),
    })) {
      onEvent?.(event);
      if (event.type === "text-delta") answer += event.text;
      if (event.type === "tool-call")
        calls.set(event.callId, { tool: event.tool, input: event.input });
      if (event.type === "tool-result") {
        const call = calls.get(event.callId);
        if (call) call.status = event.status;
      }
      if (event.type === "error") end = `error:${event.code}`;
      if (event.type === "turn-end") {
        end = event.reason;
        inputTokens = event.usage?.inputTokens ?? 0;
        outputTokens = event.usage?.outputTokens ?? 0;
      }
    }
  } finally {
    await manager.close();
    rmSync(root, { recursive: true, force: true });
  }
  return scoreTask(task, {
    calls: [...calls.values()],
    answer,
    end,
    stateFailure: task.check?.(state) ?? null,
    modelCalls: modelCalls(),
    inputTokens,
    outputTokens,
    ms: Date.now() - started,
  });
}
