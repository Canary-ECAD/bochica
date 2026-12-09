import { describe, expect, test } from "bun:test";
import type { ProviderId } from "@bochica/shared";
import { createModel, listModels } from "./models";
import { providerIds } from "./providers";

const respondWith = (body: unknown, status = 200): typeof fetch =>
  Object.assign(async () => Response.json(body, { status }), { preconnect: () => {} });

/** A local server: each path answers with its body, any other with 404. */
const routes = (bodies: Record<string, unknown>): typeof fetch =>
  Object.assign(
    async (url: string | URL | Request) => {
      const path = new URL(String(url)).pathname;
      return path in bodies
        ? Response.json(bodies[path])
        : new Response("not found", { status: 404 });
    },
    { preconnect: () => {} },
  );

describe("listModels", () => {
  test("Anthropic: uses display names, keeps the API order", async () => {
    const body = {
      data: [
        { id: "claude-newer", display_name: "Claude Newer" },
        { id: "claude-older", display_name: "Claude Older" },
      ],
    };
    expect(await listModels("anthropic", "k", respondWith(body))).toEqual([
      { id: "claude-newer", label: "Claude Newer" },
      { id: "claude-older", label: "Claude Older" },
    ]);
  });

  test("OpenAI: keeps chat models only, newest first", async () => {
    const body = {
      data: [
        { id: "gpt-old", created: 1 },
        { id: "text-embedding-3-small", created: 5 },
        { id: "gpt-realtime-preview", created: 6 },
        { id: "whisper-1", created: 7 },
        { id: "gpt-new", created: 9 },
        { id: "o4-mini", created: 3 },
      ],
    };
    const models = await listModels("openai", "k", respondWith(body));
    expect(models.map((m) => m.id)).toEqual(["gpt-new", "o4-mini", "gpt-old"]);
  });

  test("Google: Gemini models that can generate content, without the models/ prefix", async () => {
    const body = {
      models: [
        {
          name: "models/gemini-pro-x",
          displayName: "Gemini Pro X",
          supportedGenerationMethods: ["generateContent"],
          inputTokenLimit: 1048576,
        },
        {
          name: "models/gemini-embedding",
          displayName: "Embedding",
          supportedGenerationMethods: ["embedContent"],
        },
        {
          name: "models/other",
          displayName: "Other",
          supportedGenerationMethods: ["generateContent"],
        },
      ],
    };
    expect(await listModels("google", "k", respondWith(body))).toEqual([
      { id: "gemini-pro-x", label: "Gemini Pro X", contextWindow: 1048576 },
    ]);
  });

  test("OpenRouter and local servers: OpenAI-style lists", async () => {
    expect(
      await listModels("openrouter", "k", respondWith({ data: [{ id: "a/b", name: "A: B" }] })),
    ).toEqual([{ id: "a/b", label: "A: B" }]);
    expect(
      await listModels(
        "openrouter",
        "k",
        respondWith({ data: [{ id: "a/c", name: "C", context_length: 64_000 }] }),
      ),
    ).toEqual([{ id: "a/c", label: "C", contextWindow: 64_000 }]);
    expect(await listModels("ollama", "", respondWith({ data: [{ id: "llama-x" }] }))).toEqual([
      { id: "llama-x", label: "llama-x" },
    ]);
  });

  test("local servers: the context a model is loaded with, when the server reports it", async () => {
    const ollama = routes({
      "/v1/models": { data: [{ id: "qwen-a" }, { id: "qwen-b" }] },
      "/api/ps": { models: [{ name: "qwen-a", context_length: 32_768 }] },
    });
    expect(await listModels("ollama", "", ollama)).toEqual([
      { id: "qwen-a", label: "qwen-a", contextWindow: 32_768 },
      { id: "qwen-b", label: "qwen-b" },
    ]);
    const lmstudio = routes({
      "/v1/models": { data: [{ id: "small-4b" }, { id: "big" }] },
      "/api/v0/models": {
        data: [
          { id: "small-4b", loaded_context_length: 16_384, max_context_length: 131_072 },
          { id: "big", max_context_length: 262_144 },
        ],
      },
    });
    expect(await listModels("lmstudio", "", lmstudio)).toEqual([
      { id: "small-4b", label: "small-4b", contextWindow: 16_384 },
      { id: "big", label: "big" },
    ]);
    // An older LM Studio without /api/v0: the plain list.
    const older = routes({ "/v1/models": { data: [{ id: "small-4b" }] } });
    expect(await listModels("lmstudio", "", older)).toEqual([
      { id: "small-4b", label: "small-4b" },
    ]);
  });

  test("a failed request rejects", async () => {
    await expect(listModels("anthropic", "bad", respondWith({}, 401))).rejects.toThrow("401");
  });
});

/** A Claude Code run that yields nothing; createModel only needs one to exist. */
async function* claude() {}

describe("createModel", () => {
  test("Claude Agent needs Claude Code", () => {
    const pool = { keys: () => [], report: () => {} };
    expect(() => createModel("claude-agent", pool, "sonnet")).toThrow("Claude Code");
  });

  test.each(providerIds.map((id) => [id]))("builds a model for %s", (id: ProviderId) => {
    const pool = { keys: () => [{ id: "a", key: "k", paused: false }], report: () => {} };
    const model = createModel(id, pool, "some-model", claude);
    expect(model.modelId).toBe("some-model");
    expect(model.provider).toBe(id);
  });
});
