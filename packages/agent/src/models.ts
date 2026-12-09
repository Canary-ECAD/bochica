import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { ModelInfo, ProviderId } from "@bochica/shared";
import type { LanguageModelV4 } from "@ai-sdk/provider";
import { z } from "zod";
import { claudeAgentModel, type ClaudeRun } from "./claude-agent";
import { type KeyPool, pooledModel } from "./pool";
import { getProvider } from "./providers";

// Main-process side of the provider catalog: building SDK models and listing what a key can
// use. Kept apart from providers.ts so the renderer can import the catalog without pulling in
// the SDKs.

// includeUsage: OpenAI-compatible servers report token usage on a stream only when asked; without it the
// context ring guesses and Local mode's token cap never trips.
const localModel = (id: ProviderId) => (key: string, modelId: string) =>
  createOpenAICompatible({
    name: id,
    baseURL: getProvider(id).baseUrl ?? "",
    includeUsage: true,
    ...(key ? { apiKey: key } : {}),
  }).chatModel(modelId);

/** Providers reached over HTTP with a key or a local server; Claude Agent runs Claude Code. */
type HttpProvider = Exclude<ProviderId, "claude-agent">;

const factories: Record<HttpProvider, (key: string, modelId: string) => LanguageModelV4> = {
  anthropic: (key, modelId) => createAnthropic({ apiKey: key })(modelId),
  openai: (key, modelId) => createOpenAI({ apiKey: key })(modelId),
  google: (key, modelId) => createGoogle({ apiKey: key })(modelId),
  openrouter: (key, modelId) =>
    createOpenAICompatible({
      name: "openrouter",
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: key,
      includeUsage: true,
    }).chatModel(modelId),
  ollama: localModel("ollama"),
  lmstudio: localModel("lmstudio"),
};

/**
 * The provider's model over its keys: each call uses the first usable key (see pool.ts). Claude
 * Agent needs `claude`, the way to run the user's Claude Code (claude-code.ts), and no key.
 */
export function createModel(
  provider: ProviderId,
  pool: KeyPool,
  modelId: string,
  claude?: ClaudeRun,
): LanguageModelV4 {
  if (provider === "claude-agent") {
    if (!claude) throw new Error("Claude Code was not found on this computer.");
    return claudeAgentModel(modelId, claude);
  }
  return pooledModel(provider, modelId, pool, (key) => factories[provider](key, modelId));
}

interface ModelSource {
  url: string;
  parse: (body: unknown) => ModelInfo[];
  /**
   * Local servers: the context each model is loaded with, from the server's own API. Optional:
   * a failure keeps the plain list.
   */
  contexts?: { url: string; parse: (body: unknown) => Map<string, number> };
}

const IdList = z.object({ data: z.array(z.object({ id: z.string() })) });

const openAiChat = /^(gpt-|o\d|chatgpt-)/;
const openAiNonChat = /(audio|realtime|transcribe|tts|image|search|embedding|moderation|instruct)/;

const sources: Record<HttpProvider, ModelSource> = {
  anthropic: {
    url: "https://api.anthropic.com/v1/models?limit=100",
    parse: (body) =>
      z
        .object({ data: z.array(z.object({ id: z.string(), display_name: z.string() })) })
        .parse(body)
        .data.map((m) => ({ id: m.id, label: m.display_name })),
  },
  openai: {
    url: "https://api.openai.com/v1/models",
    parse: (body) =>
      z
        .object({ data: z.array(z.object({ id: z.string(), created: z.number() })) })
        .parse(body)
        .data.filter((m) => openAiChat.test(m.id) && !openAiNonChat.test(m.id))
        .toSorted((a, b) => b.created - a.created)
        .map((m) => ({ id: m.id, label: m.id })),
  },
  google: {
    url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000",
    parse: (body) =>
      z
        .object({
          models: z.array(
            z.object({
              name: z.string(),
              displayName: z.string(),
              supportedGenerationMethods: z.array(z.string()).default([]),
              inputTokenLimit: z.number().int().positive().optional(),
            }),
          ),
        })
        .parse(body)
        .models.filter(
          (m) =>
            m.name.includes("gemini") && m.supportedGenerationMethods.includes("generateContent"),
        )
        .map((m) => ({
          id: m.name.replace(/^models\//, ""),
          label: m.displayName,
          ...(m.inputTokenLimit ? { contextWindow: m.inputTokenLimit } : {}),
        })),
  },
  openrouter: {
    url: "https://openrouter.ai/api/v1/models",
    parse: (body) =>
      z
        .object({
          data: z.array(
            z.object({
              id: z.string(),
              name: z.string(),
              context_length: z.number().int().positive().nullish(),
            }),
          ),
        })
        .parse(body)
        .data.map((m) => ({
          id: m.id,
          label: m.name,
          ...(m.context_length ? { contextWindow: m.context_length } : {}),
        })),
  },
  // Only the context a model is loaded with counts: a model's maximum (Ollama's /api/show, LM
  // Studio's max_context_length) is often far more than the server gives it, and the server
  // cuts what doesn't fit. Models not loaded yet get the provider's default (contextWindowFor).
  ollama: {
    url: "http://127.0.0.1:11434/v1/models",
    parse: (body) => IdList.parse(body).data.map((m) => ({ id: m.id, label: m.id })),
    contexts: {
      url: "http://127.0.0.1:11434/api/ps",
      parse: (body) =>
        new Map(
          z
            .object({
              models: z.array(
                z.object({
                  name: z.string(),
                  context_length: z.number().int().positive().optional(),
                }),
              ),
            })
            .parse(body)
            .models.flatMap((m) => (m.context_length ? [[m.name, m.context_length] as const] : [])),
        ),
    },
  },
  lmstudio: {
    url: "http://127.0.0.1:1234/v1/models",
    parse: (body) => IdList.parse(body).data.map((m) => ({ id: m.id, label: m.id })),
    contexts: {
      url: "http://127.0.0.1:1234/api/v0/models",
      parse: (body) =>
        new Map(
          z
            .object({
              data: z.array(
                z.object({
                  id: z.string(),
                  loaded_context_length: z.number().int().positive().optional(),
                }),
              ),
            })
            .parse(body)
            .data.flatMap((m) =>
              m.loaded_context_length ? [[m.id, m.loaded_context_length] as const] : [],
            ),
        ),
    },
  },
};

/** The chat models a key can use, in the provider's own order (newest first where it has one). */
export async function listModels(
  provider: ProviderId,
  key: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ModelInfo[]> {
  if (provider === "claude-agent") throw new Error("Claude Code lists its own models.");
  const source = sources[provider];
  const response = await fetchImpl(source.url, {
    headers: getProvider(provider).check?.headers(key) ?? {},
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Listing models failed with HTTP ${response.status}`);
  const models = source.parse(await response.json());
  if (!source.contexts) return models;
  const contexts = await loadedContexts(source.contexts, fetchImpl);
  return models.map((model) => {
    const window = contexts.get(model.id);
    return window ? { ...model, contextWindow: window } : model;
  });
}

async function loadedContexts(
  source: NonNullable<ModelSource["contexts"]>,
  fetchImpl: typeof fetch,
): Promise<Map<string, number>> {
  try {
    const response = await fetchImpl(source.url, { signal: AbortSignal.timeout(5_000) });
    return response.ok ? source.parse(await response.json()) : new Map();
  } catch {
    // An older server without this API, or one that answers differently: keep the plain list.
    return new Map();
  }
}
