# S19 — Evaluation

**Status:** active (code done; real schemas and baselines to run on Windows)
**Goal:** measure how well a model does Bochica's Local mode, on any provider, without EPLAN and
without real data: `bun run eval --provider … --model …` runs 30–50 tasks against a fake
eplan-mcp with a made-up project and parts database, and prints the pass rate, tool-choice
accuracy, model calls, tokens and time per task. Baselines for a ~4B, a ~8B and a cloud model are
kept in the repository; they decide S21 (retrieval) and S23 (training).

## Decisions

- **The eval runs what the app runs.** The same `localModeTools` selection (extracted from
  `ChatService.toolsFor`), `systemPrompt("local")`, `toolOutputLimitFor("local")`,
  `taskTokenCapFor("local")` and `runTurn`. The parts tools are the real `PartsService` over the
  fake server. Only EPLAN, the docs RAG and the Data Portal are fakes.
- **The fake eplan-mcp is an in-process MCP connection** handed to `McpManager` as its
  `connector`, so tools go through the same `toAgentTool`, policy (`eplanToolPolicy`, from the
  pinned contract's annotations and facts) and redaction as the real server; only the stdio
  transport is skipped. It is deterministic and needs neither Windows nor Python. The docs search
  is a second fake connection (`eplan-docs-2027`) over a few made-up pages.
- **Made-up data only** (public repository): a sample conveyor project (`DEMO_Conveyor`), a
  parts database of `DEMO` parts, sample documentation pages. No real projects, parts or
  customer names.
- **Descriptions and argument schemas.** The pinned contract (`eplan-mcp-tools.json`) records
  names, annotations and facts, not descriptions or input schemas, so the fake has hand-written
  ones. `bun run eval:schemas` (Windows, after `bun run runtime`) writes the real ones of the
  Local mode tools from the bundled server to `fixtures/eplan-mcp-local-tools.json`; the fake uses
  them whenever that file exists, and its answers read the arguments loosely so either works.
- **Tasks are data** (`apps/desktop/src/eval/tasks.ts`): a request (English or Spanish), the
  tools it must call with a loose check on their arguments, tools it must not call, and checks
  on the final answer. Approvals are granted (and counted), except where a task denies them.
- **Scoring.** A task passes when every required call happened, no forbidden one did and the
  answer checks hold. Tool-choice accuracy is the share of required calls made, over all tasks.
- **Results** are written as JSON (`--out`); `apps/desktop/src/eval/baselines/` keeps one file per
  baseline model.

## Tasks

### S19-01 · Fake eplan-mcp, docs and Data Portal

- [x] `src/eval/fake-data.ts`: the made-up project (pages, devices, terminals, PLC I/O, check
      messages, properties, texts without translation) and parts database.
- [x] `src/eval/fake-eplan.ts`: an `McpConnection` that lists the 15 Local mode tools (contract
      annotations and facts, real schemas when the fixture exists) plus what `PartsService` calls
      (`eplan_partsmanagement_export`/`_import`, `eplan_pathmap_substitute`), and answers them
      from the data; writes change the fake's state, so a later read sees them.
- [x] A fake docs connection (`eplan2027_search`) and a fake Data Portal `fetch`.
- [x] Tests: every Local mode tool is listed and answers; the export writes a file
      `parsePartsDocument` reads.

### S19-02 · One tool selection for the app and the eval

- [x] `main/local-mode.ts`: `localModeTools(mcpTools, partsTools)`, used by `ChatService.toolsFor`.

### S19-03 · Tasks and scoring

- [x] 30–50 tasks over status, parts, devices, terminals, PLC I/O, checks, properties,
      translation, documentation, clarifying questions and refusals, in English and Spanish.
- [x] `src/eval/score.ts`: argument matchers, answer checks, per-task and total metrics.
- [x] Tests: scoring with a scripted model (`MockLanguageModelV4`) that passes and fails tasks.

### S19-04 · `bun run eval`

- [x] `scripts/eval.ts`: `--provider`, `--model`, `--tasks a,b`, `--out`, `--repeat`; keys from
      the provider's environment variables; prints a table and the totals.

### S19-05 · Real schemas

- [x] `scripts/eval-schemas.ts` (`bun run eval:schemas`): starts the bundled server, writes the
      Local mode tools' descriptions and input schemas to the fixture.
- [ ] Run it on Windows and commit the fixture.

### S19-06 · Baselines and docs

- [ ] Baselines for a ~4B and a ~8B local model and a cloud model in `src/eval/baselines/`.
- [x] `docs/eval.md`: how to run it, what the numbers mean, how to add a task; `CLAUDE.md`.

## Notes from the work

- Ollama, LM Studio and OpenRouter (all through the OpenAI-compatible client) reported no token
  usage on a stream until `includeUsage` was set: S18's token cap could never trip and the
  context ring guessed. Fixed in `models.ts`.
- A first run on this Linux PC (CPU only) with qwen3:1.7b in Ollama showed a failure the app
  should handle: the model often only "thinks" and ends its call with no text and no tool call,
  so the user would see an empty answer (9 of the first 14 tasks). Ollama streams tool calls
  correctly (checked on the raw SSE); it is the model. `retryEmptyReplies` (`agent/src/nudge.ts`)
  now asks once more with a one-line reminder when a call comes back empty, in Local mode and in
  the eval; a retried call counts as two model calls and both calls' tokens. A 1.7B model still
  often replies empty twice: below the Light tier, as expected.
- First baseline, `baselines/ollama-qwen3-1.7b-cpu.json` (qwen3:1.7b in Ollama, CPU only, 16k
  context, below the Light tier): 9/46 (20%), tool choice 19%. Its failures were mostly empty
  replies and mixed-up parts tools (the Data Portal lookup for questions about the database). A
  "which tool for what" guide in the Local mode prompt raised it to 17/46 (37%), tool choice 36%,
  for about 12% more tokens per task (one run each; 11 tasks got better, 3 worse). Re-run with
  `eval:compare` after every prompt change.
- With Ollama's default 4,096 context the same model did worse still: the prompt and tools take
  about 2,000 tokens. Settings now warns about it.
- `eval.md` explains loading the local model with a large enough context: the prompt and 19 tools
  take about 2,000 tokens.

## Demo

`bun run eval --provider lmstudio --model <a 4B model>` prints one row per task and the totals;
the same with `--provider anthropic` gives the cloud baseline to compare against.
