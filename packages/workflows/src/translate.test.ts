import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  batches,
  checkTranslation,
  eplanLanguageCode,
  parseTranslations,
  pendingTexts,
  translateTexts,
  TranslationCache,
  translationPrompt,
} from "./translate";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function cacheFile(): string {
  const dir = mkdtempSync(join(tmpdir(), "bochica-translate-"));
  dirs.push(dir);
  return join(dir, "cache.json");
}
const signal = new AbortController().signal;

test("language codes as people write them", () => {
  expect(["de_DE", "de-de", "de", "German", "alemán"].map(eplanLanguageCode)).toEqual(
    Array(5).fill("de_DE"),
  );
  expect(eplanLanguageCode("en")).toBe("en_US");
  expect(eplanLanguageCode("Klingon")).toBeUndefined();
});

describe("pendingTexts", () => {
  test("texts in the source language with none in the target, grouped by text", () => {
    const pending = pendingTexts(
      [
        { partNumber: "A", value: "en_US@Contactor 3 kW;" },
        { partNumber: "B", value: "en_US@Contactor 3 kW;es_ES@Contactor 3 kW;" },
        { partNumber: "C", value: "en_US@Contactor 3 kW;de_DE@;" },
        { partNumber: "D", value: "Terminal 2.5 mm²" },
        { partNumber: "E", value: undefined },
      ],
      "en_US",
      "es_ES",
    );
    expect(pending).toEqual([
      { text: "Contactor 3 kW", partNumbers: ["A", "C"] },
      { text: "Terminal 2.5 mm²", partNumbers: ["D"] },
    ]);
  });
});

describe("the model's part", () => {
  test("the prompt numbers the texts and brings only the glossary terms they use", () => {
    const { system, prompt } = translationPrompt(
      ["Contactor 3 kW", "Push button"],
      "en_US",
      "es_ES",
      [
        { source: "push button", target: "pulsador" },
        { source: "terminal", target: "borna" },
      ],
    );
    expect(prompt).toBe("1. Contactor 3 kW\n2. Push button");
    expect(system).toContain("English (en_US) into Spanish (es_ES)");
    expect(system).toContain("push button → pulsador");
    expect(system).not.toContain("borna");
  });

  test("answers are read past fences and chatter, by number", () => {
    const answer = 'Sure!\n```json\n{"1": "Contactor 3 kW", "2": " Pulsador ", "9": "x"}\n```';
    expect([...parseTranslations(answer, 2)]).toEqual([
      [0, "Contactor 3 kW"],
      [1, "Pulsador"],
    ]);
    expect(parseTranslations("no json here", 2).size).toBe(0);
  });

  test("a translation keeps numbers, units, codes and glossary terms", () => {
    const glossary = [{ source: "push button", target: "pulsador" }];
    expect(
      checkTranslation("Contactor 3 kW, coil 24 V DC", "Contactor 3 kW, bobina 24 V DC", []),
    ).toBeNull();
    expect(checkTranslation("Terminal 2.5 mm²", "Borna 2,5 mm²", [])).toBeNull();
    expect(checkTranslation("Circuit breaker C10", "Interruptor automático", [])).toContain("C10");
    expect(checkTranslation("Contactor 3 kW", "Contactor kW", [])).toContain('"3"');
    expect(checkTranslation("Push button, green", "Botón verde", glossary)).toContain("pulsador");
    expect(checkTranslation("Push button, green", "Pulsador verde", glossary)).toBeNull();
    expect(checkTranslation("Motor protection switch", "", [])).toContain("empty");
    expect(checkTranslation("Motor protection switch", "a;b", [])).toContain("semicolon");
  });

  test("batches", () => {
    expect(batches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe("translateTexts", () => {
  const spanish: Record<string, string> = {
    "Contactor 3 kW": "Contactor 3 kW",
    "Push button, green": "Pulsador verde",
    "Circuit breaker C10": "Interruptor automático",
  };
  /** A model that translates from the table above, and counts its calls. */
  function model(calls: string[]) {
    return async (_system: string, prompt: string) => {
      calls.push(prompt);
      const texts = prompt.split("\n").map((line) => line.replace(/^\d+\. /, ""));
      return JSON.stringify(Object.fromEntries(texts.map((t, i) => [i + 1, spanish[t] ?? ""])));
    };
  }

  test("checks every answer, caches the good ones and never asks twice", async () => {
    const file = cacheFile();
    const calls: string[] = [];
    const texts = Object.keys(spanish);
    const first = await translateTexts(texts, {
      translate: model(calls),
      cache: new TranslationCache(file),
      source: "en_US",
      target: "es_ES",
      signal,
    });
    expect([...first.translated.keys()]).toEqual(["Contactor 3 kW", "Push button, green"]);
    expect(first.rejected).toEqual([{ text: "Circuit breaker C10", reason: 'it lost "C10"' }]);
    expect(first.modelCalls).toBe(1);

    // A second job reads the cache from disk: only the rejected text goes to the model again.
    const second = await translateTexts(texts, {
      translate: model(calls),
      cache: new TranslationCache(file),
      source: "en_US",
      target: "es_ES",
      signal,
    });
    expect(second.cached).toBe(2);
    expect(calls.at(-1)).toBe("1. Circuit breaker C10");
  });

  test("an unreadable answer is asked once more, then its texts are rejected", async () => {
    let calls = 0;
    const result = await translateTexts(["Contactor 3 kW"], {
      translate: async () => {
        calls++;
        return "I can't do JSON.";
      },
      cache: new TranslationCache(cacheFile()),
      source: "en_US",
      target: "es_ES",
      signal,
    });
    expect(calls).toBe(2);
    expect(result.rejected).toEqual([
      { text: "Contactor 3 kW", reason: "the model gave no translation" },
    ]);
  });
});
