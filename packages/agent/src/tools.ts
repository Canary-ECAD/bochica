import type {
  ApprovalPreview,
  AutoApproval,
  Confirmation,
  FileDiff,
  ToolCard,
  ToolStatus,
} from "@bochica/shared";
import { dynamicTool, jsonSchema, type ToolSet } from "ai";
import { redactSecrets } from "./redact";

/** A tool the agent can call, whatever its source (MCP server or built-in). */
export interface AgentTool {
  /** Name the model sees: letters, digits, `_` and `-`, at most 64 characters. */
  name: string;
  /** MCP server id, or "bochica" for built-in tools. */
  server: string;
  /** The tool's own name on its server. */
  tool: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /**
   * Guardrails layer 5. "never": read-only, runs straight away. "ask": waits for the user, who
   * may allow it for the rest of the session. "always": waits for the user every time.
   */
  approval: ToolApproval;
  /** Changes an EPLAN project, so a backup must exist first (see the desktop BackupGuard). */
  changesProject?: boolean;
  /**
   * Guardrails layer 6: for a destructive call, what the user must type before it runs. When
   * this returns something, the call asks every time, whatever `approval` says.
   */
  confirmation?: (input: unknown) => Confirmation | null;
  /**
   * Guardrails layers 1, 2, 4 and 5 for this one call, before anyone is asked: refuse it, or
   * make it ask every time and say why.
   */
  assess?: (input: unknown) => Assessment;
  /**
   * The file this call would write, as an absolute path, or null when it writes none or the
   * path is refused. Lets Bochica save a checkpoint of the file before it changes.
   */
  writes?: (input: unknown) => string | null;
  /**
   * What the approval card shows about this call, read before anyone is asked (e.g. the current
   * values a parts batch would replace). A failure only leaves the card without it.
   */
  preview?: (input: unknown, signal: AbortSignal) => Promise<ApprovalPreview | undefined>;
  execute(input: unknown, signal: AbortSignal): Promise<ToolRunResult>;
}

export interface ToolRunResult {
  ok: boolean;
  text: string;
  diff?: FileDiff;
  /** A card the result shows in the chat, besides its text. */
  card?: ToolCard;
}

export type ToolApproval = "never" | "ask" | "always";

export type Assessment =
  /** Refused. `code` is for the UI ("system-delete"); `reason` tells the model why. */
  | { block: string; reason: string }
  /** Allowed to ask; `risks` make it ask every time and are listed on the card. */
  | { risks: string[] };

/** The user's answer, or why the call was allowed without asking them. */
export type ApprovalAnswer = "allow" | "deny" | { auto: AutoApproval };

export type Approver = (call: {
  callId: string;
  server: string;
  tool: string;
  input: unknown;
  /** "ask": may be allowed for the session or always. "always": asks every time. */
  approval: Exclude<ToolApproval, "never">;
  /** The tool itself always asks (its policy says so), not just this call. */
  fixed: boolean;
  confirm?: Confirmation;
  risks?: string[];
  preview?: ApprovalPreview;
}) => Promise<ApprovalAnswer>;

/** What a tool call produced, as the loop and the UI see it. */
export interface ToolOutcome {
  status: ToolStatus;
  text: string;
  blocked?: string;
  diff?: FileDiff;
  card?: ToolCard;
  auto?: AutoApproval;
}

/** Longest tool output sent to the model by default; longer output is cut with a note. */
export const MODEL_OUTPUT_LIMIT = 20_000;
/** Longest tool output shown in the activity log. */
export const DISPLAY_OUTPUT_LIMIT = 2_000;

export function truncate(text: string, limit: number, hint = ""): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit)}\n\n[… ${text.length - limit} more characters not shown${hint}]`;
}

/** What a model is told when its tool output was cut, so it asks for less instead of guessing. */
const NARROW_HINT =
  ". To see more, call the tool again with a narrower query (a filter, fewer items) or ask for one specific item";

export function qualifiedName(server: string, tool: string): string {
  return `mcp__${server}__${tool}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64);
}

/**
 * Runs one call the way the model's calls run: assessment, approval, then redaction and
 * truncation. Without `approve`, anything that would ask is denied.
 */
export async function runTool(
  tool: AgentTool,
  input: unknown,
  {
    callId,
    approve,
    signal,
    outputLimit = MODEL_OUTPUT_LIMIT,
  }: {
    callId: string;
    approve: Approver | undefined;
    signal: AbortSignal;
    /** Longest output the model gets; small models get a tighter one. */
    outputLimit?: number;
  },
): Promise<ToolOutcome> {
  const assessment = tool.assess?.(input) ?? { risks: [] };
  if ("block" in assessment) {
    return {
      status: "blocked",
      blocked: assessment.block,
      text: `Bochica blocked this action: ${assessment.reason} Do not retry it, and do not try to get the same result another way. Tell the user it was blocked and why.`,
    };
  }
  const { risks } = assessment;
  const confirm = tool.confirmation?.(input) ?? undefined;
  let auto: AutoApproval | undefined;
  if (confirm || risks.length > 0 || tool.approval !== "never") {
    // Destructive and risky calls ask every time, even on an otherwise read-only tool.
    const approval =
      confirm || risks.length > 0 || tool.approval === "never" ? "always" : tool.approval;
    const preview = approve
      ? await tool.preview?.(input, signal).catch(() => undefined)
      : undefined;
    const answer = approve
      ? await approve({
          callId,
          server: tool.server,
          tool: tool.tool,
          input,
          approval,
          fixed: tool.approval === "always",
          ...(confirm ? { confirm } : {}),
          ...(risks.length > 0 ? { risks } : {}),
          ...(preview ? { preview } : {}),
        })
      : "deny";
    if (answer === "deny") {
      return {
        status: "denied",
        text: "The user did not allow this action. Do not retry it; ask the user how to continue.",
      };
    }
    if (typeof answer === "object") auto = answer.auto;
  }
  try {
    const result = await tool.execute(input, signal);
    return {
      status: result.ok ? "ok" : "error",
      text: truncate(redactSecrets(result.text), outputLimit, NARROW_HINT),
      ...(result.diff ? { diff: { ...result.diff, patch: redactSecrets(result.diff.patch) } } : {}),
      ...(result.card ? { card: result.card } : {}),
      ...(auto ? { auto } : {}),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { status: "error", text: redactSecrets(message), ...(auto ? { auto } : {}) };
  }
}

/** Wraps agent tools for the AI SDK: approval first, then redaction and truncation. */
export function toToolSet(
  tools: AgentTool[],
  approve: Approver | undefined,
  outputLimit = MODEL_OUTPUT_LIMIT,
): ToolSet {
  return Object.fromEntries(
    tools.map((tool) => [
      tool.name,
      dynamicTool({
        description: tool.description,
        inputSchema: jsonSchema(tool.inputSchema),
        execute: (input, { abortSignal, toolCallId }): Promise<ToolOutcome> =>
          runTool(tool, input, {
            callId: toolCallId,
            approve,
            signal: abortSignal ?? new AbortController().signal,
            outputLimit,
          }),
        toModelOutput: ({ output }) => ({ type: "text", value: (output as ToolOutcome).text }),
      }),
    ]),
  );
}
