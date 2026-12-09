import type { ChatMessage, ChatMode, ContextUsage, ProviderId } from "@bochica/shared";
import { type AgentTool, MODEL_OUTPUT_LIMIT } from "./tools";

// How big the model's context is and how full a turn will make it. Providers report the real
// count after each call; before a call, and to split the total into parts, Bochica estimates
// from characters, which is close enough to decide when to compact.

/**
 * Windows to assume when the model list doesn't say. Local servers start small; 16k is what a
 * small model on an ordinary PC can usually hold (the server's real value wins when reported).
 */
const DEFAULT_WINDOWS: Record<ProviderId, number> = {
  anthropic: 200_000,
  openai: 128_000,
  google: 1_000_000,
  openrouter: 128_000,
  "claude-agent": 200_000,
  ollama: 16_384,
  lmstudio: 16_384,
};

/** Above this share of the window, the older conversation is summarised before the turn. */
const COMPACT_AT = 0.75;

/** Small windows (and Local mode) compact sooner, leaving room for the next tool results. */
const COMPACT_AT_SMALL = 0.6;
const SMALL_WINDOW = 32_768;

/** The share of the window above which a turn compacts first. */
export function compactAtFor(mode: ChatMode, window: number): number {
  return mode === "local" || window <= SMALL_WINDOW ? COMPACT_AT_SMALL : COMPACT_AT;
}

/** Local mode's small models get shorter tool output: about a thousand tokens. */
const LOCAL_OUTPUT_LIMIT = 4_000;

/** Local mode's cap on one task's tokens, every model call of the turn added up. */
const LOCAL_TASK_TOKENS = 200_000;

/** The token cap of a turn in a mode; cloud modes keep their step limit only. */
export function taskTokenCapFor(mode: ChatMode): number | undefined {
  return mode === "local" ? LOCAL_TASK_TOKENS : undefined;
}

/** The longest tool output the model gets in a mode, in characters. */
export function toolOutputLimitFor(mode: ChatMode): number {
  return mode === "local" ? LOCAL_OUTPUT_LIMIT : MODEL_OUTPUT_LIMIT;
}

export function contextWindowFor(provider: ProviderId, reported?: number): number {
  return reported ?? DEFAULT_WINDOWS[provider];
}

/** A rough token count: about 3.5 characters per token, on the high side on purpose. */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}

export interface ContextEstimate {
  instructions: number;
  tools: number;
  conversation: number;
}

/** What a turn will send, by part, before anything is sent. */
export function estimateContext(
  system: string,
  tools: readonly AgentTool[],
  messages: readonly ChatMessage[],
): ContextEstimate {
  return {
    instructions: estimateTokens(system),
    tools: estimateTokens(JSON.stringify(tools.map((t) => [t.name, t.description, t.inputSchema]))),
    conversation: estimateTokens(messages.map((m) => m.content).join("\n")),
  };
}

export function total(estimate: ContextEstimate): number {
  return estimate.instructions + estimate.tools + estimate.conversation;
}

/**
 * The usage to show after a turn: the provider's real count when there is one. Instructions
 * and tools don't change during a turn, so whatever the turn added (tool results, the answer)
 * counts as conversation; when the estimate ran high, every part shrinks with it.
 */
export function contextUsage(
  reported: number | null | undefined,
  window: number,
  estimate: ContextEstimate,
): ContextUsage {
  const estimated = total(estimate);
  const used = reported ?? estimated;
  const scale = estimated > 0 ? Math.min(1, used / estimated) : 0;
  const instructions = Math.round(estimate.instructions * scale);
  const tools = Math.round(estimate.tools * scale);
  return {
    used,
    window,
    instructions,
    tools,
    conversation: Math.max(0, used - instructions - tools),
  };
}
