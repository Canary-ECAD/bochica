# S18 — Local mode

**Status:** active (code done; the demo on Windows with a local model is still to run)
**Goal:** Bochica works reliably with a small local model (~4B dense on 4 GB VRAM or Qwen4-35B-A3B
in RAM) running on the engineer's own PC via Ollama or LM Studio. A dedicated `local` mode caps the
visible toolset at **at most 20 tools**, trims the system prompt, budgets context per model with
earlier compaction and tighter tool-output truncation, caps total tokens per task, and surfaces
hardware-tier recommendations plus detected local context lengths in Settings.

## Decisions

- **A fourth mode, `local`, next to Consult, Tasks and Draw.** Added to `ChatMode` (`packages/shared`)
  and exposed in the mode picker and `/local` slash command. Existing modes keep their full
  behaviour for cloud models.
- **Hard ceiling of 20 tools, enforced by tests.** In `local` mode, the total count of tools sent to
  the model — eplan-mcp tools, `bochica__parts_*` tools, and the P8 2027 docs RAG search — must not
  exceed 20. The initial list has 19 tools, leaving slot 20 for `bochica__parts_translate` in S20:
  - **Core (4):** `eplan_status`, `eplan_connect`, `eplan_get_current_project`, `eplan_list_dialogs`.
  - **Docs (1):** the P8 2027 RAG search tool (optional 2026 / EEC Pro RAGs are omitted in Local
    mode so user toggles cannot push the count past 20).
  - **Parts (6):** `bochica__parts_report`, `bochica__parts_fix`, `bochica__parts_lookup`,
    `eplan_parts_db_count`, `eplan_parts_db_query`, `eplan_parts_db_get_part`.
  - **Project, read only (6):** `eplan_search_devices`, `eplan_search_text`,
    `eplan_get_project_property`, `eplan_live_terminal_strips`, `eplan_live_plc_io_list`,
    `eplan_live_read_check_messages`.
  - **Project translation (2):** `eplan_export_missing_translations`, `eplan_translate_project`.
- **No heavy agent scaffolding in Local mode.** No PowerShell, no file tools, no subagents
  (`bochica__task`), no `todo_write`, and no skills in `local` mode. Small local models lose
  tool-calling accuracy when extra meta-tools and skill catalogs fill the prompt.
- **Guardrails stay intact.** Every approval card, project backup (`BackupGuard`), parts backup +
  smoke check (`PartsService`), and hardline block applies in Local mode just as in Tasks mode.
- **Compact system prompt.** `systemPrompt("local")` uses a dedicated short prompt (≤ 1,500
  estimated tokens) covering role, plain language, EPLAN safety basics, and concise tool use.
- **Per-model context budget.** Default context window for local providers (`ollama`, `lmstudio`) is
  raised from 8k to **16k** when the server does not report one, and overridden by the loaded
  model's actual context length when Ollama or LM Studio reports it. In Local mode (or on small
  context windows), compaction triggers earlier and tool outputs are truncated more aggressively
  with a hint telling the model it can narrow its query or ask for more.
- **Per-task token cap.** Default **200k** total tokens (input + output across steps) per turn/task.
  Tracked inside `runTurn`; reaching the cap stops the turn cleanly with a clear user-facing
  message, and the usage ring displays task token usage against the cap.
- **Hardware tiers in Settings.** Settings shows the Light / Recommended / Cloud hardware tiers from
  `ROADMAP.md` as plain-language guidance next to local provider configuration, without hard-coding
  model IDs in the model picker.

## Tasks

### S18-01 · Local mode and ≤ 20 tool allowlist

Packages: `shared`, `eplan`, `desktop` (`main/chat.ts`, `main/folders.ts`).

- [x] Add `"local"` to `ChatMode` in `packages/shared/src/ipc.ts`, and `/local` to the app commands
      (`APP_COMMANDS` in `main/skills.ts`, `composer.tsx`).
- [x] Add `localTools` (the 15 eplan-mcp tools above) and `case "local"` to `eplanToolInMode` in
      `packages/eplan/src/modes.ts`; export the Local mode cap (`LOCAL_MODE_MAX_TOOLS = 20`) and
      allowlist for testing.
- [x] In `apps/desktop/src/main/chat.ts` (`toolsFor`), wire `local` mode to include only: the
      allowed eplan-mcp tools, the P8 2027 docs RAG search tool, and the 3 `PartsService` tools
      (`parts_report`, `parts_fix`, `parts_lookup`) — excluding built-in file/PowerShell tools,
      skills, `todo_write`, and `subagentTool`.
- [x] Tests: `modes.test.ts` fails if any tool in `localTools` is missing from
      `fixtures/eplan-mcp-tools.json`, or if the combined Local mode tool count exceeds 20.

### S18-02 · Compact system prompt for Local mode

Packages: `agent` (`prompts.ts`), `desktop` (`main/chat.ts`).

- [x] Add a concise `local` branch to `systemPrompt` in `packages/agent/src/prompts.ts` that omits
      the workspace, skills, and longer-jobs sections.
- [x] Ensure `ChatService.send` passes no skills or folder prompt options in `local` mode.
- [x] Tests: `prompts.test.ts` checks that `systemPrompt("local")` stays under 1,500 estimated
      tokens and still states core safety rules (plain language, check current project first, never
      claim a change unless confirmed).

### S18-03 · Context budget, earlier compaction and tighter tool truncation

Packages: `agent` (`context.ts`, `tools.ts`, `loop.ts`), `desktop` (`main/chat.ts`).

- [x] Update `DEFAULT_WINDOWS` in `packages/agent/src/context.ts` to `16_384` for `ollama` and
      `lmstudio`, and add a compaction threshold helper (e.g. `compactAtFor(mode, window)` that
      compacts earlier on `local` / small windows than the default `0.75`).
- [x] Make `toToolSet` / `runTool` (`packages/agent/src/tools.ts`) accept a configurable
      `modelOutputLimit` (default `20_000`; tighter limit in `local` mode, e.g. `4_000`) and include
      a short hint in the truncation footer telling the model to narrow its query or request more
      specific items.
- [x] Wire both into `runTurn` (`loop.ts`) and `ChatService.send` (`chat.ts`).
- [x] Tests: unit tests for default local windows, earlier compaction threshold, and tighter
      truncation with the hint footer.

### S18-04 · Per-task token cap and usage ring

Packages: `shared`, `agent` (`loop.ts`), `desktop` (`main/chat.ts`, `renderer`).

- [x] Add `maxTaskTokens` (default `200_000`) to `TurnOptions` in `packages/agent/src/loop.ts`,
      accumulating `inputTokens + outputTokens` across steps in `finish-step`. When the cap is
      reached, stop further steps cleanly and emit `turn-end` with a dedicated reason (e.g.
      `"token_cap"`) and usage totals.
- [x] Extend `ContextUsage` / `TurnEvent` schemas in `packages/shared/src/ipc.ts` (and
      `conversation.ts`) to carry task token usage and cap so the renderer can display it.
- [x] Show the task token cap in `ContextMeter` (`apps/desktop/src/renderer/src/components/context-meter.tsx`)
      and render a clear, localized message when a turn stops due to the cap.
- [x] Tests: `loop.test.ts` verifies that a multi-step turn stops as soon as cumulative tokens
      reach `maxTaskTokens` and emits the cap reason.

### S18-05 · Local context-length detection and hardware tiers in Settings

Packages: `agent` (`models.ts`, `providers.ts`), `desktop` (`renderer/components/settings/`, `i18n`).

- [x] Extend `listModels` in `packages/agent/src/models.ts` for `ollama` (query `/api/show` or
      reported metadata when available) and `lmstudio` (read `max_context_length` /
      `loaded_context_length` from `/api/v0/models`, falling back to `/v1/models`) so `ModelInfo.contextWindow`
      is populated whenever the local server reports it.
- [x] Add a hardware-tier recommendation card/table (Light / Recommended / Cloud) in Settings for
      local providers, showing the detected context window when available.
- [x] Tests: `models.test.ts` with mocked Ollama and LM Studio responses (with and without reported
      context length, plus graceful fallback).

### S18-06 · UI mode picker, i18n and docs

Packages: `desktop` (`renderer`), docs.

- [x] Add `local` to `mode-picker.tsx`, `composer.tsx` (`/local`), and both `en.json` and `es.json`
      (keeping `translations.test.ts` green).
- [x] Update `CLAUDE.md` status/architecture notes for Local mode.
- [x] Verify `bun run check` passes (and note any Windows-only tests when running on Linux).

## Notes from the work

- The P8 2027 docs server offers three tools (`eplan2027_search`, `_get`, `_stats`); Local mode
  keeps only the search, as planned (`localMcpTools`), for 19 tools in all.
- The per-task cap applies in Local mode only (`taskTokenCapFor`): in Tasks a cloud model's 12
  steps over a large context pass 200k easily, and cutting them would break work that runs today.
- Only the context a model is **loaded** with counts (Ollama `/api/ps` `context_length`, LM
  Studio `/api/v0/models` `loaded_context_length`), not its maximum: the server cuts what doesn't
  fit its loaded context, so a model's maximum (often 128k+) would make Bochica overfill it. A
  model not loaded yet gets the 16k default.
- The context ring now takes its compaction threshold from the usage (`compactAt`), since it
  depends on the mode and the window.
- On Linux the 22 Windows-only tests (paths, PowerShell, file tools) fail with or without these
  changes; CI runs them on `windows-latest`.

## Demo

Run Bochica with a ~4B local model served by LM Studio (or Ollama) in **Local** mode:

1. Settings shows the Light / Recommended / Cloud hardware tiers and displays the loaded model's
   detected context window (or 16k default).
2. Asking _"how many parts does the database have?"_ calls `eplan_parts_db_count` and returns the
   count in plain language.
3. Asking _"find -K1"_ calls `eplan_search_devices` and summarises the matches.
4. Long tool output is truncated with a hint, and the usage ring shows context usage alongside the
   200k per-task token cap.
