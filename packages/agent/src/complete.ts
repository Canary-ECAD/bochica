import { generateText, type LanguageModel } from "ai";

/**
 * One plain model call outside the chat loop: a system prompt, a prompt, the text back. For
 * workflows where the app does the job and the model only fills in text (parts_translate).
 */
export async function completeText(
  model: LanguageModel,
  system: string,
  prompt: string,
  abortSignal: AbortSignal,
): Promise<string> {
  const { text } = await generateText({
    model,
    instructions: system,
    messages: [{ role: "user", content: prompt }],
    abortSignal,
    maxRetries: 2,
  });
  return text;
}
