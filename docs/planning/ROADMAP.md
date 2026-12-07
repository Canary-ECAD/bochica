# Roadmap

**Active sprint:** [S18](sprints/S18-local-mode.md), the Local mode.

**Revived on 2026-12-06** with a new direction: **local first**. Bochica was archived because
Claude Cowork covers the same ground with cloud models. What Cowork can't offer is an agent whose
model runs on the engineer's own PC, so no project data leaves it; many companies won't send
their schematics to a cloud model. M5 below comes first. S16 and S17 stay paused and go last
(decided 2026-11-12), as the most complex work. Bochica keeps up with eplan-mcp, pinned to
v2.0.0, the C# script host (Canary-ECAD/eplan-mcp#84).

Each milestone ends with something a non-technical user could try.

## M0 — Ask EPLAN questions

A user installs the dev build, pastes an API key and gets answers grounded in the EPLAN 2027
documentation.

| Sprint                          | Goal                                                                                                                | Status |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------ |
| [S1](sprints/S1-foundations.md) | Quality gate, error handling, API keys stored safely and testable from Settings                                     | Done   |
| [S2](sprints/S2-chat.md)        | Streaming chat with any configured provider; Claude Code-style message view                                         | Done   |
| [S3](sprints/S3-mcp-docs.md)    | MCP client; P8 2027 docs RAG always on, 2026/EEC Pro toggles; tool calls shown in the chat; approval card framework | Done   |

## M1 — Act on EPLAN

The agent drives a running EPLAN safely, and conversations survive a restart.

| Sprint                            | Goal                                                                                                                                                                                                                                              | Status |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| [S4](sprints/S4-eplan-actions.md) | Local EPLAN MCP over stdio (dev Python); connection status; Remote Client check with guided fix; EPLAN write tools behind approval; project backup before the first change                                                                        | Done   |
| [S5](sprints/S5-sessions.md)      | SQLite + Drizzle: sessions and messages persisted; Recent list; resume, rename, delete                                                                                                                                                            | Done   |
| [S6](sprints/S6-modes.md)         | Modes: **Consulta** (docs RAG + script assistance with eplan-scripting-skill, no EPLAN actions), **Tareas** (EPLAN actions over MCP), **Draw** (experimental drawing tools); typed confirmation for destructive actions such as deleting projects | Done   |
| [S7](sprints/S7-builtin-tools.md) | Built-in tools (files, search, PowerShell) in a per-session working folder, shipped together with the guardrails core from [guardrails.md](../design/guardrails.md)                                                                               | Done   |

## M2 — Claude Code parity

| Sprint                                             | Goal                                                                                                                       | Status |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------ |
| [S8](sprints/S8-skills-commands.md)                | Skills beyond the default one, slash commands, `@file` mentions                                                            | Done   |
| [S9](sprints/S9-context-subagents-todos.md)        | Context compaction, subagents, todo list in the UI                                                                         | Done   |
| [S10](sprints/S10-checkpoints-plan-permissions.md) | Checkpoints and rewind; plan mode; guardrails advanced (deny rules, always allow, YOLO, smart approvals, approval history) | Done   |

## M3 — Ship it

| Sprint                                    | Goal                                                                                        | Status |
| ----------------------------------------- | ------------------------------------------------------------------------------------------- | ------ |
| [S11](sprints/S11-installer-first-run.md) | Installer with bundled Python + `uv`; first-run wizard (EPLAN detected? key? test question) | Done   |
| [S12](sprints/S12-updater-release.md)     | One-click updater; release process; components.lock bump procedure                          | Done   |
| [S13](sprints/S13-keys-sign-in.md)        | Several keys per provider with failover; OpenRouter sign-in (OAuth PKCE)                    | Done   |
| [S13b](sprints/S13b-claude-agent.md)      | Claude Agent: a Claude Pro/Max plan through the user's Claude Code                          | Done   |
| [S13c](sprints/S13c-update-window.md)     | An update you can see: update window, install bridge, one instance at a time                | Done   |
| [S14](sprints/S14-eplan-mcp-contract.md)  | eplan-mcp contract: tool annotations upstream, tagged releases, policy from facts, watch    | Done   |

## M4 — EPLAN workflows

Bochica does whole EPLAN jobs, not only single actions. Each sprint starts by pinning down the
scope (the issues are short), then adds what is missing to eplan-mcp, a built-in skill that
knows the workflow, and the app pieces it needs. Details in [BACKLOG.md](BACKLOG.md#eplan-workflows).

| Sprint                               | Goal                                                                                                                                | Status  |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ------- |
| [S15](sprints/S15-parts-doctor.md)   | Parts database doctor (Canary-ECAD/bochica#1): health report, fixes in approved batches, Data Portal search and download            | Done    |
| [S16](sprints/S16-product-macros.md) | Macros by product number (Canary-ECAD/bochica#2): rules from a macro project, a linter, fixes, generation per product number        | Paused  |
| S17                                  | Eyes and PDF to schematic (Canary-ECAD/bochica#3): images for the model, texts and lines with positions (PDF, OCR), redraw in EPLAN | Outline |

Requests from [BACKLOG.md](BACKLOG.md) are slotted into these sprints when each one is planned.

## M5 — Local first

Bochica works with a small model on an ordinary engineering PC (4 GB of GPU, 16 GB of RAM,
EPLAN open alongside), with nothing leaving the machine. A small model can't choose among
276 tools or hold a long conversation, so the Local mode offers **at most 20 tools**, keeps each
step short and lets the app, not the model, carry the state of a long job.

Hardware it is built for, as tiers the app recommends:

| Tier        | Model (example)                         | Machine             | Context       |
| ----------- | --------------------------------------- | ------------------- | ------------- |
| Light       | ~4B dense, Q4 (~2.5 GB), all on the GPU | 4 GB GPU, 16 GB RAM | 8k–16k tokens |
| Recommended | Qwen4-35B-A3B GGUF Q4, experts in RAM   | 4 GB GPU, 32 GB RAM | 64k and more  |
| Cloud       | Any provider Bochica already supports   | Any                 | The model's   |

Training comes last and only where the evaluation (S19) shows a gap: the bet is that a short
tool list, tool retrieval and good prompts are enough.

| Sprint                           | Goal                                                                                                                                                                                         | Status  |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| [S18](sprints/S18-local-mode.md) | Local mode: at most 20 tools, a short prompt, a context budget per model, a token cap per task, hardware tiers in Settings                                                                   | Active  |
| S19                              | Evaluation: 30–50 tasks against a fake eplan-mcp with made-up data, run on any provider; baselines for a ~4B, a ~8B and a cloud model                                                        | Next    |
| S20                              | Parts translator & `packages/workflows`: extract the shared deterministic workflow engine (preview + approval + backup + smoke check) and ship batch parts translation with glossary & cache | Outline |
| S21                              | Tool retrieval: tool descriptions and usage examples indexed locally, a fixed core plus the tools each step needs, a `find_tools` tool                                                       | Outline |
| S22                              | Strict privacy: a local docs index bundled with the installer; a switch that turns off every network call (remote RAG, Data Portal) and shows it                                             | Outline |
| S23                              | Fine-tuning, only if S19 shows gaps: LoRA on tool-call traces recorded from Bochica sessions on made-up projects                                                                             | Outline |

### S18 — Local mode

Detailed in [sprints/S18-local-mode.md](sprints/S18-local-mode.md).

### S19 — Evaluation (outline)

- A fake eplan-mcp over stdio that answers with made-up data (this is a public repository: no
  real projects or parts databases).
- 30–50 tasks, each with a request, the tools it should call with their key arguments, and
  checks on the final answer.
- `bun run eval --provider … --model …` prints the pass rate, tool-choice accuracy, turns,
  tokens and time per task.
- Baselines for a ~4B local model, a ~8B local model and a cloud model, kept in the repository.
  They decide S21 (does retrieval beat the fixed list?) and S23 (is training needed?).

### S20 — Parts translator & `packages/workflows` (outline)

The app runs the deterministic job; the model only fills small parameters or translates text.
S20 extracts that shared pipeline into a pure TypeScript workspace package, `packages/workflows`
(no Electron, 100% testable with `bun test`, calling `packages/eplan` / `eplan-mcp` underneath
for EPLAN 2024–2027):

1. **`prepare(input)`**: validates parameters with Zod, reads state from EPLAN or local files,
   and builds a structured `Preview` (change table, audit findings, or SVG).
2. **Guardrails & approval**: read-only jobs and new files written in the session working folder
   follow Bochica's normal permissions without redundant prompts; any write to EPLAN or the parts
   database goes through an approval card plus automatic backup.
3. **`execute(plan)`**: runs the deterministic batch and finishes with a post-execution smoke
   check.

Parts translator is the first workflow on this engine: export parts (`eplan_partsmanagement_export`),
extract each multilingual property, deduplicate, send batches of 30–50 entries with the user's
glossary and ask for JSON (`id → text`). Each answer is checked before keeping (numbers, units,
codes preserved; glossary terms applied; sane length). The user reviews a table (source next to
translation) and the batch writes through `parts_fix` with its backup and smoke test. A cache
keeps every translation so repeated text is never sent twice and a stopped job resumes; EPLAN's
dictionary can seed the glossary. Adds `bochica__parts_translate`, the 20th tool of Local mode.

### S21 — Tool retrieval (outline)

Lets the Local mode reach more of eplan-mcp and the M6 workflow catalog without showing the model
more than 20 tools at a time. A small embedding model indexes each tool's description plus a few
example requests written by hand. Retrieval runs at every step, not only on the first message,
because the tool a third step needs rarely looks like the request. A fixed core stays visible; the
model can call `find_tools` when what it needs isn't there. S19 decides whether it beats the fixed
list.

### S22 — Strict privacy (outline)

The docs RAG runs on Cloudflare today: no project goes there, but each question does. A local
index of the P8 2027 documentation ships with the installer (or downloads once), and a "strict"
switch turns off every call that leaves the machine, remote RAGs and Data Portal included, with a
visible indicator, so an IT department can check the claim.

## M6 — Deterministic local workflows ("junior engineer" workflows)

Generalizes S20's principle across everyday EPLAN tasks inside Local mode (≤ 20 tools visible at
a time, EPLAN 2024–2027 only, no C# scripting or screen capture): **the app runs the deterministic
engineering job in `packages/workflows`; the local model only picks a workflow, fills compact JSON
parameters, or validates text.** Delivery order after S18–S20:

| Sprint | Goal                                                                                                                                                             | Status  |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| S24    | Project audit & Export/Import bundle: `project_audit` (grouped by severity), one-step `export_bundle`, and guided `import_data` with diff preview + backup       | Outline |
| S25    | Offline `.edz` creator: local datasheet PDF or pasted text → strict JSON + deterministic validation → reviewable table → valid `.edz` (compatible with S22)      | Outline |
| S26    | Simple schematics: parametric IEC patterns (`motor_starter_dol`, `control_24v_supply`, `terminal_strip_page`) → neutral IR + ERC + SVG preview → EPLAN 2024–2027 | Outline |

### S24 — Project audit & Export/Import bundle (outline)

Low-risk, immediate-value workflows on `packages/workflows`:

- **`bochica__project_audit`**: reads EPLAN check messages (`eplan_live_read_check_messages`) plus
  fast deterministic rules over devices, terminals and PLC I/O; groups findings by severity
  (_blocking / warning / cosmetic_) in plain language with a proposed action per group (never
  modifies the project until approved).
- **`bochica__export_bundle`**: one parameterized tool (`kind: "pdf" | "bom" | "terminals" |
  "cables" | "missing_translations"`), writing clean output filenames into the session working
  folder and verifying that the generated file exists and is non-empty.
- **`bochica__import_data`**: guided import of translations, external lists or parts with a diff
  preview table, approval card and automatic backup before writing.

### S25 — Offline `.edz` creator (outline)

100% offline and compatible with S22 Strict privacy:

- **`bochica__edz_create`**: takes a local datasheet PDF (attached via `@file`) or technical text
  pasted in chat.
- The app extracts PDF text locally; the model fills a strict JSON schema (`number`,
  `manufacturer`, `type_number`, `order_number`, `description`, `width`/`height`/`depth`,
  `function_templates`, `connection_points`); a deterministic validator checks units, required
  fields and terminal formatting.
- Bochica shows an editable/reviewable table before packaging.
- **v1 output**: a valid `.edz` archive (ZIP with EPLAN `P_ARTICLE_*` XML) ready to import into
  EPLAN. Optional 2D/3D macros stay for v2 (tracked in [BACKLOG.md](BACKLOG.md)).

### S26 — Simple schematics (outline)

Parametric IEC patterns compiled through an internal IR + ERC + SVG pipeline in
`packages/workflows/src/schematic/`:

- **`bochica__schematic_pattern` + `bochica__schematic_apply`**:
  - **v1 interface (sized for 4B–8B local models, <300 tokens of parameters)**: closed parametric
    patterns: `motor_starter_dol` (three-phase DOL starter: supply + motor protection + contactor
    - terminals + motor + 24V start/stop control with latching), `control_24v_supply` (24VDC
      supply + protections + distribution), and `terminal_strip_page` (terminal strip sheet).
  - **Internal engine**: each pattern compiles to a neutral semantic IR (`chain` for power +
    `rungs` `series`/`parallel` for control), passes a deterministic ERC validator (`ERC001–ERC006`:
    tags, pins, contact capacity, potential shorts, PE, cross-references), and runs an IEC layout
    engine (4 mm grid, paths 1..8) that renders an interactive SVG preview in the chat plus an
    ASCII summary.
  - Only after user approval does `packages/eplan` translate the resolved layout into an
    `eplan-mcp` batch for EPLAN 2024–2027 (with automatic project backup).
  - **v2 follow-ups** (in [BACKLOG.md](BACKLOG.md)): open the raw IR (`chain`/`rungs`) for larger
    or cloud models, and optionally support a second backend.
