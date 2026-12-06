# Roadmap

**Active sprint:** S18, the Local mode (sprint file to be written when it starts).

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

| Sprint | Goal                                                                                                                                                          | Status  |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| S18    | Local mode: at most 20 tools, a short prompt, a context budget per model, a token cap per task, hardware tiers in Settings                                    | Active  |
| S19    | Evaluation: 30–50 tasks against a fake eplan-mcp with made-up data, run on any provider; baselines for a ~4B, a ~8B and a cloud model                         | Next    |
| S20    | Parts translator: descriptions of the parts database translated in batches, user glossary, codes and numbers checked, applied through the parts doctor's path | Outline |
| S21    | Tool retrieval: tool descriptions and usage examples indexed locally, a fixed core plus the tools each step needs, a `find_tools` tool                        | Outline |
| S22    | Strict privacy: a local docs index bundled with the installer; a switch that turns off every network call (remote RAG, Data Portal) and shows it              | Outline |
| S23    | Fine-tuning, only if S19 shows gaps: LoRA on tool-call traces recorded from Bochica sessions on made-up projects                                              | Outline |

### S18 — Local mode (outline)

- A fourth mode, `local`, next to Consult, Tasks and Draw, with its own tool list of at most 20,
  built-in tools and the docs RAG counted; a test fails if the list grows past 20 or names a tool
  the pinned eplan-mcp doesn't list. No PowerShell, file writes, subagents or skills in it.
- The first list (19 tools; `bochica__parts_translate` arrives in S20):
  - Core: `eplan_status`, `eplan_connect`, `eplan_get_current_project`, `eplan_list_dialogs`.
  - Docs: the P8 2027 RAG search.
  - Parts: `bochica__parts_report`, `bochica__parts_fix`, `bochica__parts_lookup`,
    `eplan_parts_db_count`, `eplan_parts_db_query`, `eplan_parts_db_get_part`.
  - Project, read only: `eplan_search_devices`, `eplan_search_text`,
    `eplan_get_project_property`, `eplan_live_terminal_strips`, `eplan_live_plc_io_list`,
    `eplan_live_read_check_messages`.
  - Project translation: `eplan_export_missing_translations`, `eplan_translate_project`.
- A short system prompt (about 1,500 tokens at most).
- A context window per model (16k by default for local providers): compaction starts earlier and
  long tool results are cut with a hint to ask for more.
- A token cap per task (200k by default), shown in the usage ring; the task stops with a clear
  message when it is reached.
- Settings recommends a model per hardware tier and reads the loaded model's context length
  from Ollama or LM Studio when the server reports it.
- Demo: on a ~4B model through LM Studio, "how many parts does the database have?" calls
  `eplan_parts_db_count`, and "find -K1" calls `eplan_search_devices`.

### S19 — Evaluation (outline)

- A fake eplan-mcp over stdio that answers with made-up data (this is a public repository: no
  real projects or parts databases).
- 30–50 tasks, each with a request, the tools it should call with their key arguments, and
  checks on the final answer.
- `bun run eval --provider … --model …` prints the pass rate, tool-choice accuracy, turns,
  tokens and time per task.
- Baselines for a ~4B local model, a ~8B local model and a cloud model, kept in the repository.
  They decide S21 (does retrieval beat the fixed list?) and S23 (is training needed?).

### S20 — Parts translator (outline)

The app runs the job; the model only translates. Export the parts (`eplan_partsmanagement_export`,
as the doctor does), take the text of each multilingual property to translate, drop duplicates,
send batches of 30–50 entries with the user's glossary and ask for JSON (`id → text`). Each
answer is checked before it is kept: every number, unit and code of the source is still there,
glossary terms are used, the length is sane. The user reviews a table (source next to
translation) and the batch is written through `parts_fix`, with its backup and smoke test. A
cache keeps every translation, so a repeated text is never sent twice and a stopped job resumes.
EPLAN's own dictionary can seed the glossary. Adds `bochica__parts_translate`, the 20th tool of
the Local mode.

### S21 — Tool retrieval (outline)

Lets the Local mode reach more of eplan-mcp without showing the model more than 20 tools at a
time. A small embedding model indexes each tool's description plus a few example requests
written by hand. Retrieval runs at every step, not only on the first message, because the tool
a third step needs rarely looks like the request. A fixed core stays visible; the model can call
`find_tools` when what it needs isn't there. S19 decides whether it beats the fixed list.

### S22 — Strict privacy (outline)

The docs RAG runs on Cloudflare today: no project goes there, but each question does. A local
index of the P8 2027 documentation ships with the installer (or downloads once), and a "strict"
switch turns off every call that leaves the machine, remote RAGs and Data Portal included, with a
visible indicator, so an IT department can check the claim.
