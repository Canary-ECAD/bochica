# S20 — Parts translator and `packages/workflows`

**Status:** active (code done; to try on Windows with EPLAN and a local model)
**Goal:** the app runs the translation job, the model only translates. `bochica__parts_translate`
exports the parts, gathers the descriptions missing in a language, sends each different text once
in small batches with the user's glossary, checks every answer, shows source and translation for
approval and writes through the parts doctor's batch writer (backup, mode 1 import, smoke test).
A cache keeps every translation, so a text is never sent twice and a stopped job resumes.

## Decisions

- **`packages/workflows`**, pure TypeScript with no Electron, holds the deterministic part:
  `pendingTexts` (texts in the source language missing in the target, grouped by text),
  `translationPrompt` / `parseTranslations` (numbered texts in, a JSON object by number out,
  tolerant of fences and chatter), `checkTranslation` (keeps numbers, units, codes and glossary
  terms; no `;`; a sane length), `TranslationCache` (a JSON file, `userData\parts\translations.json`)
  and `translateTexts`, which ties them together. An unreadable batch is asked once more; a
  translation that fails its check is rejected, never written.
- **The writer is not extracted yet.** The parts doctor's batch writer moved into one method,
  `PartsService.applyChanges` (backup, import, smoke test, halting the session on a failure),
  shared by `parts_fix` and `parts_translate`; each change can name its language. Moving it to
  `packages/workflows` waits for the second workflow that writes to EPLAN (S24), so the shared
  shape comes from two real users, not one.
- **The model translating is the session's model**, through `completeText` (`@bochica/agent`):
  in Local mode the small model on the user's PC, so nothing leaves it.
- **Description (22009) only** in this first version: it is the one multilingual field the doctor
  writes. Other multilingual properties come when a user needs them.
- **At most 500 parts per call** (what one approval card shows); the result says how many are
  left, and the next call skips what is done.
- The translation happens while the approval card is prepared (`preview`), so the user approves
  the real text; `execute` reuses it (10 minutes), so the model is not asked twice.
- `parts_translate` is Local mode's 20th tool, as S18 planned, and is in Tasks mode too.

## Tasks

- [x] `packages/workflows`: translation logic, cache, language codes (`eplanLanguageCode`), tests.
- [x] `PartsService.applyChanges` shared by `parts_fix` and `parts_translate`; changes per language.
- [x] `bochica__parts_translate`: preview table, batches of 100 parts, rejected texts listed,
      tests against the fake parts database.
- [x] `completeText` in `@bochica/agent`; `ChatService` and the eval pass the turn's model.
- [x] Local mode's 20th tool; activity log sentences (en, es); the `parts-doctor` skill.
- [x] An eval task (`parts-translate-es`).
- [ ] Seed the glossary from EPLAN's dictionary (needs an eplan-mcp tool that reads it).
- [ ] Try it on Windows with EPLAN and a local model.

## Demo

In Local mode with a ~4B model: "Traduce al alemán las descripciones de los artículos" shows a
table of Spanish and German descriptions; approving writes them, with the backup and the check,
and asking again says nothing is left to translate.
