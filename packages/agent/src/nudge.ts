import type {
  LanguageModelV4,
  LanguageModelV4CallOptions,
  LanguageModelV4StreamPart,
  LanguageModelV4Usage,
} from "@ai-sdk/provider";

// Small local models sometimes end a call with neither text nor a tool call (they only
// "think"), and the user is left with an empty answer. This wrapper notices it and asks the
// model once more, with a short reminder at the end of the prompt. The loop doesn't know.

const NUDGE =
  "Your last reply was empty. Reply to the user now in plain words, or call one of your tools.";

/** Whether a stream part shows the reply has content: text, or a tool call. */
function meaningful(part: LanguageModelV4StreamPart): boolean {
  if (part.type === "text-delta") return part.delta.trim().length > 0;
  return part.type === "tool-call" || part.type === "tool-input-start";
}

const add = (a: number | undefined, b: number | undefined) =>
  a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0);

/** Both calls' tokens, so a retried reply costs what it really cost. */
function sum(a: LanguageModelV4Usage, b: LanguageModelV4Usage): LanguageModelV4Usage {
  return {
    inputTokens: {
      total: add(a.inputTokens.total, b.inputTokens.total),
      noCache: add(a.inputTokens.noCache, b.inputTokens.noCache),
      cacheRead: add(a.inputTokens.cacheRead, b.inputTokens.cacheRead),
      cacheWrite: add(a.inputTokens.cacheWrite, b.inputTokens.cacheWrite),
    },
    outputTokens: {
      total: add(a.outputTokens.total, b.outputTokens.total),
      text: add(a.outputTokens.text, b.outputTokens.text),
      reasoning: add(a.outputTokens.reasoning, b.outputTokens.reasoning),
    },
  };
}

/** Copies the rest of a stream through. */
async function pipe(
  from: { read(): Promise<{ done: boolean; value?: LanguageModelV4StreamPart | undefined }> },
  to: { enqueue(part: LanguageModelV4StreamPart): void },
  /** Added to the usage of the stream's finish. */
  spent?: LanguageModelV4Usage,
): Promise<void> {
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- a stream is read part by part
    const next = await from.read();
    if (next.done || next.value === undefined) return;
    const part = next.value;
    to.enqueue(part.type === "finish" && spent ? { ...part, usage: sum(spent, part.usage) } : part);
  }
}

/** The model, retrying once any streamed call that comes back empty. */
export function retryEmptyReplies(model: LanguageModelV4): LanguageModelV4 {
  const wrapped: LanguageModelV4 = Object.create(model);
  wrapped.doStream = async (options: LanguageModelV4CallOptions) => {
    const first = await model.doStream(options);
    const reader = first.stream.getReader();
    const stream = new ReadableStream<LanguageModelV4StreamPart>({
      async start(controller) {
        try {
          // Parts before anything meaningful wait: if the reply ends empty they are dropped.
          const held: LanguageModelV4StreamPart[] = [];
          for (;;) {
            // oxlint-disable-next-line no-await-in-loop -- a stream is read part by part
            const { done, value } = await reader.read();
            if (done) {
              for (const part of held) controller.enqueue(part);
              break;
            }
            if (value.type === "finish") {
              // Empty: ask again, once, and stream that answer instead.
              const again = await model.doStream({
                ...options,
                prompt: [
                  ...options.prompt,
                  { role: "user", content: [{ type: "text", text: NUDGE }] },
                ],
              });
              await pipe(again.stream.getReader(), controller, value.usage);
              break;
            }
            held.push(value);
            if (meaningful(value)) {
              for (const part of held) controller.enqueue(part);
              await pipe(reader, controller);
              break;
            }
          }
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
      cancel: (reason) => reader.cancel(reason),
    });
    return { ...first, stream };
  };
  return wrapped;
}
