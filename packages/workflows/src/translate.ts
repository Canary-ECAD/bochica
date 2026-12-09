import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { languages } from "@bochica/eplan";

// Translating multilingual texts (S20): the app does the deterministic work, the model only
// translates. Texts are gathered and deduplicated, sent in small batches with the user's
// glossary, every answer is checked before it is kept, and a cache makes sure a text is never
// sent twice, so a stopped job resumes where it was.

export interface GlossaryEntry {
  source: string;
  target: string;
}

/** One text that has no translation yet, and the parts that use it. */
export interface PendingText {
  text: string;
  partNumbers: string[];
}

/** Texts per model call: small enough for a 4B model to keep in order. */
const TRANSLATION_BATCH = 40;

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  es: "Spanish",
  de: "German",
  fr: "French",
  it: "Italian",
  pt: "Portuguese",
  nl: "Dutch",
  pl: "Polish",
  cs: "Czech",
  sv: "Swedish",
  tr: "Turkish",
  ru: "Russian",
  zh: "Chinese",
  ja: "Japanese",
  ko: "Korean",
};

/**
 * EPLAN's code for a language as a person or a model writes it: "de_DE", "de-DE", "de", "German",
 * "alemán". Undefined when it can't tell.
 */
export function eplanLanguageCode(value: string): string | undefined {
  const text = value.trim();
  const code = /^([a-z]{2})(?:[_-]([a-z]{2}))?$/i.exec(text);
  if (code?.[1]) {
    const language = code[1].toLowerCase();
    const country =
      code[2] ??
      { en: "US", cs: "CZ", sv: "SE", ja: "JP", ko: "KR", zh: "CN" }[language] ??
      language;
    return `${language}_${country.toUpperCase()}`;
  }
  const names: Record<string, string> = {
    alemán: "de",
    aleman: "de",
    deutsch: "de",
    español: "es",
    espanol: "es",
    inglés: "en",
    ingles: "en",
    francés: "fr",
    frances: "fr",
    italiano: "it",
    portugués: "pt",
    portugues: "pt",
  };
  const lower = text.toLowerCase();
  const byName =
    names[lower] ??
    Object.entries(LANGUAGE_NAMES).find(([, name]) => name.toLowerCase() === lower)?.[0];
  return byName ? eplanLanguageCode(byName) : undefined;
}

/** "de_DE" → "German (de_DE)", for the model. */
export function languageName(code: string): string {
  const name = LANGUAGE_NAMES[code.slice(0, 2).toLowerCase()];
  return name ? `${name} (${code})` : code;
}

/**
 * The texts to translate: every part whose property has a text in `source` and none in
 * `target`, grouped by text so each is translated once.
 */
export function pendingTexts(
  parts: ReadonlyArray<{ partNumber: string; value: string | undefined }>,
  source: string,
  target: string,
): PendingText[] {
  const byText = new Map<string, string[]>();
  for (const part of parts) {
    const texts = languages(part.value);
    const text = (texts.get(source) || texts.get("??_??") || "").trim();
    if (!text || (texts.get(target) ?? "").trim()) continue;
    byText.set(text, [...(byText.get(text) ?? []), part.partNumber]);
  }
  return [...byText].map(([text, partNumbers]) => ({ text, partNumbers }));
}

export function batches<T>(items: readonly T[], size: number = TRANSLATION_BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** What a translation batch asks the model. */
export function translationPrompt(
  texts: readonly string[],
  source: string,
  target: string,
  glossary: readonly GlossaryEntry[],
): { system: string; prompt: string } {
  const terms = glossary.filter((entry) =>
    texts.some((text) => text.toLowerCase().includes(entry.source.toLowerCase())),
  );
  const system = [
    `You translate short descriptions of electrical parts from ${languageName(source)} into ${languageName(target)}, for an EPLAN parts database.`,
    "Keep every number, unit, code and part number exactly as written (24 V DC, 2.5 mm², C10, IP65, NO, NC).",
    "Use the usual technical terms of the target language. Keep it as short as the original.",
    terms.length > 0
      ? `Always translate these terms like this:\n${terms.map((t) => `- ${t.source} → ${t.target}`).join("\n")}`
      : "",
    'Answer with JSON only: an object from each text\'s number to its translation, e.g. {"1": "…", "2": "…"}.',
  ]
    .filter(Boolean)
    .join("\n");
  const prompt = texts.map((text, i) => `${i + 1}. ${text}`).join("\n");
  return { system, prompt };
}

/** The translations in a model's answer, by position; tolerant of code fences and chatter. */
export function parseTranslations(answer: string, count: number): Map<number, string> {
  const out = new Map<number, string>();
  const start = answer.indexOf("{");
  const end = answer.lastIndexOf("}");
  if (start < 0 || end <= start) return out;
  let parsed: unknown;
  try {
    parsed = JSON.parse(answer.slice(start, end + 1));
  } catch {
    return out;
  }
  if (typeof parsed !== "object" || parsed === null) return out;
  for (const [key, value] of Object.entries(parsed)) {
    const index = Number(key) - 1;
    if (Number.isInteger(index) && index >= 0 && index < count && typeof value === "string")
      out.set(index, value.trim());
  }
  return out;
}

/** Numbers, units and codes a translation must keep: "24", "2.5", "C10", "IP65", "DC". */
function keptTokens(text: string): string[] {
  return [
    ...new Set(
      text.match(/\d+(?:[.,]\d+)?|\b[A-Z]{1,4}\d+[A-Z0-9]*\b|\b(?:AC|DC|IP\d\d)\b/g) ?? [],
    ),
  ];
}

/** Why a translation can't be kept, or null when it can. */
export function checkTranslation(
  source: string,
  translation: string,
  glossary: readonly GlossaryEntry[],
): string | null {
  if (!translation.trim()) return "the translation is empty";
  if (translation.includes(";")) return "it contains a semicolon, which EPLAN can't store";
  const ratio = translation.length / Math.max(1, source.length);
  if (source.length >= 8 && (ratio < 0.3 || ratio > 3))
    return "its length is far from the original's";
  // Decimal commas and points are the same number.
  const normalized = translation.replaceAll(",", ".");
  for (const token of keptTokens(source)) {
    if (!normalized.includes(token.replaceAll(",", "."))) return `it lost "${token}"`;
  }
  for (const entry of glossary) {
    if (
      source.toLowerCase().includes(entry.source.toLowerCase()) &&
      !translation.toLowerCase().includes(entry.target.toLowerCase())
    )
      return `it doesn't use the glossary's "${entry.target}" for "${entry.source}"`;
  }
  return null;
}

/** Every translation kept so far, by language pair and text; a JSON file on disk. */
export class TranslationCache {
  private readonly entries: Record<string, string>;

  constructor(private readonly file: string) {
    let loaded: Record<string, string> = {};
    if (existsSync(file)) {
      try {
        loaded = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
      } catch {
        // A damaged cache only costs translating again.
      }
    }
    this.entries = loaded;
  }

  private static key(source: string, target: string, text: string): string {
    return `${source}>${target}\u0000${text}`;
  }

  get(source: string, target: string, text: string): string | undefined {
    return this.entries[TranslationCache.key(source, target, text)];
  }

  set(source: string, target: string, text: string, translation: string): void {
    this.entries[TranslationCache.key(source, target, text)] = translation;
  }

  save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.entries), "utf8");
  }
}

export type Translate = (system: string, prompt: string, signal: AbortSignal) => Promise<string>;

export interface TranslationResult {
  /** Source text → translation, from the cache or the model, every one checked. */
  translated: Map<string, string>;
  /** Texts with no usable translation, and why. */
  rejected: Array<{ text: string; reason: string }>;
  /** Texts the cache already had. */
  cached: number;
  modelCalls: number;
}

/**
 * Translates texts: the cache first, then the model in batches. A batch whose answer can't be
 * read is asked once more; a translation that fails its check is rejected, never kept.
 */
export async function translateTexts(
  texts: readonly string[],
  options: {
    translate: Translate;
    cache: TranslationCache;
    source: string;
    target: string;
    glossary?: readonly GlossaryEntry[];
    signal: AbortSignal;
    batchSize?: number;
  },
): Promise<TranslationResult> {
  const { cache, source, target, signal } = options;
  const glossary = options.glossary ?? [];
  const translated = new Map<string, string>();
  const rejected: TranslationResult["rejected"] = [];
  let cached = 0;
  let modelCalls = 0;
  const todo: string[] = [];
  for (const text of texts) {
    const hit = cache.get(source, target, text);
    if (hit === undefined) todo.push(text);
    else {
      translated.set(text, hit);
      cached++;
    }
  }
  for (const batch of batches(todo, options.batchSize)) {
    const { system, prompt } = translationPrompt(batch, source, target, glossary);
    let answers = new Map<number, string>();
    for (let attempt = 0; attempt < 2 && answers.size === 0; attempt++) {
      modelCalls++;
      // oxlint-disable-next-line no-await-in-loop -- one batch at a time: a local model runs one call
      answers = parseTranslations(await options.translate(system, prompt, signal), batch.length);
    }
    batch.forEach((text, i) => {
      const answer = answers.get(i);
      const problem =
        answer === undefined
          ? "the model gave no translation"
          : checkTranslation(text, answer, glossary);
      if (problem || answer === undefined) {
        rejected.push({ text, reason: problem ?? "no translation" });
        return;
      }
      translated.set(text, answer);
      cache.set(source, target, text, answer);
    });
    cache.save();
  }
  return { translated, rejected, cached, modelCalls };
}
