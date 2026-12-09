import { describe, expect, test } from "bun:test";
import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { MockLanguageModelV4 } from "ai/test";
import { runTurn } from "./loop";
import { retryEmptyReplies } from "./nudge";

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};
const stream = (chunks: LanguageModelV4StreamPart[]) => ({
  stream: new ReadableStream<LanguageModelV4StreamPart>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  }),
});
const finish: LanguageModelV4StreamPart = {
  type: "finish",
  finishReason: { unified: "stop", raw: "stop" },
  usage,
};
const thinkingOnly = () =>
  stream([
    { type: "reasoning-start", id: "r" },
    { type: "reasoning-delta", id: "r", delta: "Let me think." },
    { type: "reasoning-end", id: "r" },
    finish,
  ]);
const text = (value: string) =>
  stream([
    { type: "text-start", id: "t" },
    { type: "text-delta", id: "t", delta: value },
    { type: "text-end", id: "t" },
    finish,
  ]);

let spent = 0;

async function answer(model: MockLanguageModelV4): Promise<string> {
  let out = "";
  for await (const event of runTurn({
    model: retryEmptyReplies(model),
    messages: [{ role: "user", content: "How many parts?" }],
    abortSignal: new AbortController().signal,
  }))
    if (event.type === "text-delta") out += event.text;
    else if (event.type === "turn-end")
      spent = (event.usage?.inputTokens ?? 0) + (event.usage?.outputTokens ?? 0);
  return out;
}

describe("retryEmptyReplies", () => {
  test("an empty reply is asked again once, with a reminder", async () => {
    const model = new MockLanguageModelV4({ doStream: [thinkingOnly(), text("There are 16.")] });
    expect(await answer(model)).toBe("There are 16.");
    expect(model.doStreamCalls).toHaveLength(2);
    expect(JSON.stringify(model.doStreamCalls[1]?.prompt.at(-1))).toContain("last reply was empty");
    // Both calls' tokens: 1 + 1 each.
    expect(spent).toBe(4);
  });

  test("a reply with text goes straight through", async () => {
    const model = new MockLanguageModelV4({ doStream: [text("There are 16.")] });
    expect(await answer(model)).toBe("There are 16.");
    expect(model.doStreamCalls).toHaveLength(1);
  });

  test("a second empty reply is left as it is", async () => {
    const model = new MockLanguageModelV4({ doStream: [thinkingOnly(), thinkingOnly()] });
    expect(await answer(model)).toBe("");
    expect(model.doStreamCalls).toHaveLength(2);
  });
});
