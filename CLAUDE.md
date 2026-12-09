# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **Status: S15 done.** Streaming chat with any provider in three modes (Consult: docs, the
> scripting skills and file tools; Tasks: EPLAN over MCP, file tools and PowerShell; Draw:
> experimental drawing tools); a working folder per session; skills added by the user (Settings),
> `/` commands and `@file` mentions in the composer; context compaction with a usage ring;
> read-only helpers (subagents); the agent's task list above the composer; guardrails (hardline
> blocks, the user's deny rules, risky commands that always ask, protected paths, filtered
> terminal environment, injection scan); permission modes per session (Ask, Plan, Auto), "Always
> allow" rules with approval-count suggestions and optional smart approvals; checkpoints and
> rewind for the file tools; visible activity log with file diffs; approval cards plus typed
> confirmation; automatic backups; EPLAN connection indicator; sessions saved in SQLite; an
> installer that carries its own Python, eplan-mcp and built-in skills; a first-run welcome
> guide; one-click updates from GitHub Releases, built by a tag-driven release workflow;
> several keys per provider with failover per model call, and OpenRouter sign-in (S13);
> Claude Agent, a Claude Pro/Max plan through the user's own Claude Code (S13b); an update
> window from Update now until the new version opens, bridged through the install by a
> PowerShell helper, and one Bochica at a time (S13c); eplan-mcp's tools state what they do
> (MCP annotations and EPLAN facts), Bochica pins its release tags, decides policy from those
> facts and watches for new releases (S14); a parts database doctor: a report graded by
> severity, fixes in approved batches with a backup and a smoke test in every mode, the Data
> Portal by part number and macros through EPLAN's download list, guided by a bundled skill,
> with hardline blocks against destroying a parts database (S15). S18 (in progress, code done):
> a fourth mode, Local, for a small model on the user's PC: at most 20 tools, a short prompt,
> earlier compaction, shorter tool output, a 200k token cap per task, the loaded context of
> Ollama and LM Studio models, and hardware tiers in Settings. S19 (in progress): `bun run eval`
> scores a model on Local mode tasks against a fake EPLAN with made-up data. S20 (in progress):
> `parts_translate` translates part descriptions, the model only translating (`packages/workflows`).
> S22 (in progress): a Strict privacy switch turns off every call that leaves the computer.
> eplan-mcp is pinned to v2.0.0, the C# script host (eplan-mcp#84). S16 (macros) and
> S17 (PDF to schematic) are paused and go last, as the most complex work.

**Planning:** work follows [docs/planning/](docs/planning/README.md). Start from the active sprint
in `ROADMAP.md`, tick tasks in the sprint file in the same commit as the work, and put new
requests in `BACKLOG.md`. Anything touching tools, the terminal, MCP or EPLAN writes must follow
[docs/design/guardrails.md](docs/design/guardrails.md).

> **This is a public repository.** Never add local paths, machine names, customer data, real
> EPLAN projects or information about any company using the tool — not in code, tests,
> fixtures or commit messages. Use made-up sample data.

## What Bochica is

**Bochica by Canary-ECAD** is an open source (MIT) Windows desktop app that lets
**non-technical** people work with EPLAN through an AI agent, with a clean UI in the style of
Claude Code Desktop. The user installs it, pastes an API key and types in plain language; the
app handles everything else.

It offers the capabilities of a coding agent (those of Claude Code and Hermes Agent: chat with
sessions, file and terminal tools, skills, subagents, per-action permissions, MCP) **with any
model provider**, plus a preconfigured EPLAN integration:

| Component                                                             | Repository                                                                                | How it is integrated                                                 |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Local MCP server that drives EPLAN (Python, 276 tools in `full` mode) | [Canary-ECAD/eplan-mcp](https://github.com/Canary-ECAD/eplan-mcp)                         | stdio MCP server launched by Bochica (`python/mcp_server/server.py`) |
| EPLAN P8 scripting skill (router + P8)                                | [Canary-ECAD/eplan-scripting-skill](https://github.com/Canary-ECAD/eplan-scripting-skill) | Loaded by default (agentskills.io format, `SKILL.md`)                |
| EPLAN EEC Pro skill                                                   | [Canary-ECAD/eec-pro-skill](https://github.com/Canary-ECAD/eec-pro-skill)                 | Loaded by default (agentskills.io format, `SKILL.md`)                |
| P8 2027 documentation RAG (required minimum)                          | [Canary-ECAD/eplan-cloudflare-rags](https://github.com/Canary-ECAD/eplan-cloudflare-rags) | Remote HTTPS MCP `https://rag2027.covaga.xyz/mcp`                    |
| Optional RAGs: P8 2026 and EEC Pro 2026                               | same repository                                                                           | `https://rag2026.covaga.xyz/mcp`, `https://rageecpro.covaga.xyz/mcp` |

Before touching the EPLAN integration, read eplan-mcp's `llm.md`: it describes everything the
server can do and configure. Facts about the MCP server that shape Bochica:

- It needs **64-bit Python 3.10+** (matching EPLAN's process) and the dependencies in its
  `requirements.txt` (`mcp`, `pythonnet`, `basyx-python-sdk`).
- It auto-detects the installed EPLAN version (2024–2027) under
  `C:\Program Files\EPLAN\Platform` (overridable with `EPLAN_PLATFORM_ROOT`).
- It is configured through environment variables (`EPLAN_MCP_MODE`, `EPLAN_MCP_LOG_DIR`,
  `EPLAN_MCP_EXTENSIONS`, `MCP_TRANSPORT`…). Bochica sets them; the user never does.
- EPLAN must have **File → Settings → Workstation → Interfaces → Remote access → "Allow remote
  access via Remote Client"** enabled. The app must detect when it is off and walk the user
  through it.

Design reference: [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent)
(MIT), especially its desktop app (`apps/desktop`, Electron), its credential handling and its
update model. Hermes changes fast: check its current code before copying a decision.

## Branding (mandatory)

- Product name: **Bochica** / **Bochica by Canary-ECAD**. Never "EPLAN Electric", "EPLAN AI"
  or anything implying an official EPLAN product, and never "Claude Code" either.
- "EPLAN" may only appear descriptively (e.g. "works with EPLAN Electric P8"). Include the same
  disclaimer as the other Canary-ECAD repositories: independent project, not affiliated with
  EPLAN GmbH & Co. KG; EPLAN and EPLAN Electric P8 are trademarks of their owner.

## Languages

- Code, comments, commit messages, issues and this file: **English**.
- `README.md` is in English and is the source of truth. Translations live next to it as
  `README.<lang>.md` (starting with `README.es.md`), with a language switcher line at the top of
  each, as in eplan-mcp. A change to `README.md` updates every translation in the same commit.
- UI strings never go inline in components: they go through the i18n layer from day one
  (English and Spanish first), so new languages are just new translation files.

## Stack

Priority: strong typing and strict linting to catch mistakes before anything runs.

| Layer                     | Choice                                                      | Notes                                                                         |
| ------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Language                  | TypeScript `strict` everywhere                              | No implicit `any`; `noUncheckedIndexedAccess` on                              |
| Packages / scripts        | Bun (workspaces)                                            | Electron runs on Node; Bun is only the package manager and script/test runner |
| Desktop shell             | Electron                                                    | Same as Hermes and Claude Desktop. `safeStorage` (DPAPI) for secrets          |
| UI                        | React + Vite + Tailwind CSS + shadcn/ui + custom components |                                                                               |
| Routing / server state    | TanStack Router + TanStack Query                            | Zustand only if shared client state is needed                                 |
| Agent engine              | Own loop on top of the Vercel AI SDK (`ai` + `@ai-sdk/*`)   | Provider-agnostic; see "Agent engine"                                         |
| MCP client                | `@modelcontextprotocol/sdk`                                 | stdio for the EPLAN server, streamable HTTP for the RAGs                      |
| Persistence               | SQLite + Drizzle ORM                                        | Sessions, history, settings. No PostgreSQL: this is a local app               |
| Validation                | Zod                                                         | Shared schemas for IPC, config and tool arguments                             |
| Lint / format / dead code | oxlint · oxfmt · knip                                       |                                                                               |

## Architecture

Monorepo (one git repository with several packages, managed with Bun workspaces):

```text
apps/desktop/              Electron app, built with electron-vite
  src/main/                main process: agent, MCP, credentials, DB, updates
  src/preload/             typed IPC bridge (contextBridge), the only thing the UI can see
  src/renderer/            React UI; `@/` aliases src/renderer/src
packages/shared/           Zod schemas and IPC types shared by main and renderer
packages/agent/            agent loop, tools, skills, subagents, permissions (no Electron)
packages/eplan/            default EPLAN MCP/skill config and management of its Python runtime
packages/workflows/        deterministic workflows: the app does the job, the model fills in text
components.lock.json       pinned versions of the EPLAN components (see "Updates")
```

How the pieces fit:

- Workspace packages ship TypeScript source (`exports` points at `src/index.ts`); there is no
  per-package build. Everything in `apps/desktop` is a **devDependency** on purpose:
  electron-vite bundles devDependencies into `out/`, while anything in `dependencies` is left
  external and must exist in `node_modules` at runtime. Only move a package to `dependencies`
  if it cannot be bundled (e.g. native modules).
- `apps/desktop/package.json` has no `"type": "module"`, so main and preload are emitted as
  CommonJS. Keep it that way: the preload runs with `sandbox: true`, which does not support
  ESM preloads. Use `__dirname`, not `import.meta.dirname`, in main.
- **IPC:** every channel is declared once in `packages/shared/src/ipc.ts` (channel name, Zod
  schema, and its method on `BochicaApi`). Main validates what it returns, preload validates
  what it receives and exposes `window.bochica`; the renderer only ever calls `window.bochica`.
  Adding a channel touches those three places plus `src/main/index.ts`.
- **Renderer:** TanStack Router with code-based routes in `router.tsx` and hash history (the
  packaged app loads `index.html` from disk). Server-ish state goes through TanStack Query
  wrapping `window.bochica` calls. Theme follows Windows light/dark via a `.dark` class on
  `<html>`; colors come only from the CSS tokens in `styles.css`.
- **UI components:** shadcn/ui (`components.json`, style new-york). Add components with
  `bunx --bun shadcn@latest add <name> --yes` from `apps/desktop`; they land in
  `src/renderer/src/components/ui`. Afterwards check two known CLI slips: it may write
  `import { cn } from "cn"` (should be `@/lib/utils`) and add packages under `dependencies`
  (move them to `devDependencies` with exact versions; remove a stray `cn` package). Theme tokens
  the components use (`card`, `secondary`, `destructive`, `success`…) are defined in
  `styles.css`; add any new one in both `:root` and `.dark`.
- **Main process:** `index.ts` wires the logger, `CredentialStore` (`credentials.ts`),
  `ChatService` (`chat.ts`) and IPC (`ipc.ts`). Keys are resolved in main only. Everything
  written to the log goes through `redactSecrets`.
- **`@bochica/agent` has two entries.** `@bochica/agent` (main only) exports `runTurn`,
  `createModel`, `listModels`, `testConnection` and the redaction helpers, and pulls in the AI
  SDK provider packages. `@bochica/agent/catalog` is just the provider metadata
  (`providers.ts`); the renderer must import only this one, or the SDKs end up in its bundle.
- **Chat flow:** the renderer picks a `turnId` and calls `chat.send`; `ChatService` resolves the
  key, runs `runTurn` and pushes each `TurnEvent` on `chat:event` tagged with the `turnId`.
  `main.tsx` subscribes once and feeds `useSessions.applyEvent` (zustand, `state/sessions.ts`),
  which routes the event to the session that owns the turn. Both sides build messages with the
  same reducer, `applyTurnEvent` in `@bochica/shared`; `toHistory` drops failed exchanges so
  user/assistant roles keep alternating. Models are listed live from each provider
  (`models:list`); never hard-code model ids.
- **Persistence:** main is the only writer. `ChatService` saves the user message, the
  assistant placeholder, every structural event and streamed text (at most once a second)
  through a strictly ordered queue, so a crash loses at most a second of text; at start,
  turns still `streaming` become `stopped`. The renderer only reads (`sessions:list`,
  `sessions:get`) and asks main to rename or delete. Storage is `userData\bochica.db` through
  `node:sqlite` + Drizzle's `sqlite-proxy` (`main/db/`); tests use the same repository on
  `bun:sqlite` (`bun-driver.ts`, never imported by the app). Schema changes are appended to
  `db/migrations.ts` (never edit a released entry) and mirrored in `db/schema.ts`.
- **Tools:** every tool, MCP or built-in, is an `AgentTool` (`packages/agent/src/tools.ts`) with
  an `approval` of `never`, `ask` or `always` and a `changesProject` flag. `toToolSet` wraps
  them for the AI SDK and is where approval, redaction and truncation happen; don't bypass it.
  `McpManager` (`mcp.ts`) owns HTTP and stdio connections and gives each tool its server's
  `policy`; `McpService` in main (`mcp-service.ts`) builds the server list from
  `@bochica/eplan` (docs RAGs use `readOnlyPolicy`, the local server uses `eplanToolPolicy`).
- **EPLAN tool policy** (`packages/eplan/src/tool-policy.ts`): eplan-mcp states facts, Bochica
  decides policy. Every eplan-mcp tool carries the MCP annotations (`readOnlyHint`,
  `destructiveHint`…) and EPLAN facts in `_meta["canary-ecad/eplan"]` (`changesProject`,
  `runsCode`, `changesEplan`, `projectArgument`); `McpManager` hands them to the server's
  `policy` and `confirm` as an `McpToolInfo`. `policyFromFacts`: read-only → never; destructive,
  runs code or changes EPLAN → always; else ask; `changesProject` → backup. No annotations or
  facts → ask + backup. `eplanOverrides` holds the few tools where Bochica wants something else,
  each with its reason. `fixtures/eplan-mcp-tools.json` is the pinned contract (written by
  `prepare-runtime --lock`, helpers in `contract.ts`); `tool-policy.test.ts` checks every tool
  against `fixtures/eplan-tool-policies.json`, reviewed by hand on each bump.
- **Local EPLAN server:** `eplanServerLaunch` (`packages/eplan/src/runtime.ts`) picks
  `BOCHICA_EPLAN_MCP_DIR` (+ `BOCHICA_PYTHON`) for development, else the bundled runtime
  (`resources\runtime` packaged, `apps\desktop\runtime` in dev once `bun run runtime` made it),
  never a system Python. Without either the indicator says the connection is missing; without
  EPLAN (`eplanInstalled`) it says "not installed". `EplanStatusService` connects on its own and re-checks every 15 s;
  `BackupGuard` (`backup.ts`) backs a project up before its first change in a session, and
  `ChatService.withBackup` applies it to every `changesProject` tool after approval. The project
  is the one the call names, else eplan-mcp's pinned target (learned from
  `eplan_live_set_target_project`'s answer by `ChatService.withTargetTracking`, forgotten when
  the server isn't ready), else EPLAN's current one.
- **Approvals:** a tool with `needsApproval` makes `ApprovalService` (main) send
  `approval:request`; the renderer attaches it to the turn's message and shows `ApprovalCard`;
  the answer comes back on `approval:respond`. No answer in 5 minutes, or Stop, means deny.
  "Allow for this session" is keyed by session id + server + tool. Run the dev build with
  `BOCHICA_DEV_TOOLS=1` to get `dev_echo`, a harmless tool that asks, for testing cards. `always`
  tools send `allowSession: false`: the card hides "Allow for this session" and main ignores it.
  Before a card, `approverFor` checks in order: the session's Auto mode (skips everything but
  typed confirmations and tools whose policy is `always`, which the approver sees as `fixed`),
  the session allowance, the user's "Always allow" rules and smart approval (`judgeCommand`,
  PowerShell only, when switched on). An automatic answer is `{ auto }` and ends up on the tool
  part (`auto`), which the log explains. Rules, deny patterns, the smart switch and approval
  counts live in `PermissionStore` (`main/permissions.ts`, `permissions.json`); `ruleFor` says
  what "Always allow" remembers (the exact command for PowerShell, the tool otherwise). Deny
  rules (layer 3) are matched by `deniedBy` (`agent/src/builtin/deny-rules.ts`) inside the
  PowerShell tool's `assess`, so they block in every mode.
- **Permission modes** (renderer `state/permission.ts`, per session, memory only): Ask, Plan and
  Auto. Auto goes to main with `approvals:set-auto`, and main forgets it when the window reloads.
  Plan sends `plan: true`; `planModeTools` (`agent/src/plan.ts`) keeps what `helperCanUse` allows
  plus the task list, helpers and `propose_plan`, and the prompt gets a plan section. The plan
  shows as `PlanCard`; "Go ahead" switches back to Ask and sends a message.
- **Checkpoints and rewind:** tools with `writes(input)` (the write and edit file tools) are
  wrapped by `ChatService.withCheckpoint`, which saves the file's previous bytes per turn and
  path in the `checkpoints` table (migration 4) before it changes. `CheckpointService`
  (`main/checkpoints.ts`) previews and rewinds to a user message: earliest snapshot per file,
  conversation cut with `deleteMessagesFrom`. Commands and EPLAN changes are not tracked; the
  preview says so. Rewinding is refused while a turn of the session runs (`ChatService.busy`).
- **Modes:** every turn carries a `ChatMode`. `ChatService.toolsFor` filters tools with
  `eplanToolInMode` (`packages/eplan/src/modes.ts`) and `systemPrompt(mode, guides, options)`
  adds the mode's section. In Consult the built-in scripting guides go into the prompt whole.
  `notOffered` there lists the eplan-mcp tools no mode gets, each with its reason: today the C#
  script host (it downloads its host outside the pinned runtime, and its scripts bypass the
  parts guard) and the clean-up halves of the tools eplan-mcp keeps off unless
  `EPLAN_MCP_ENABLE_TOOLS` lists them, which Bochica never sets.
- **Local mode** (S18), for a small model on the user's PC: `toolsFor` returns only `localTools`
  (eplan-mcp), `localMcpTools` (the P8 2027 docs search) and `localPartsTools`, never skills,
  file tools, PowerShell, the task list or helpers; `modes.test.ts` keeps the total at most
  `LOCAL_MODE_MAX_TOOLS` (20). `systemPrompt("local")` is a short prompt of its own. Per mode,
  `@bochica/agent` decides `compactAtFor` (sooner in Local and on windows up to 32k),
  `toolOutputLimitFor` (4,000 characters in Local; the cut tells the model to narrow its query)
  and `taskTokenCapFor` (200k in Local, none elsewhere: `runTurn`'s `maxTaskTokens` ends the turn
  with `token_cap`). Local servers default to a 16k window; `listModels` reads the context each
  model is loaded with (never its maximum, which the server would cut). A Local mode model is
  wrapped by `retryEmptyReplies` (`agent/src/nudge.ts`): a call that ends with neither text nor a
  tool call is asked once more.
- **Evaluation** (S19, `docs/eval.md`): `apps/desktop/src/eval/` runs a task the way a Local
  mode turn runs (`localModeTools` in `main/local-mode.ts` is shared with `ChatService`, the real
  `PartsService`), against `fakeEplan` (an in-process `McpConnection` given to `McpManager`, over
  the made-up data in `fake-data.ts`), a fake docs search and a fake Data Portal. Tasks and their
  loose checks are in `tasks.ts`, scoring in `score.ts`, the CLI in `scripts/eval.ts`. A task
  that needs data the fake lacks adds made-up data; never real projects or parts. The fake's tool
  schemas are hand-written until `bun run eval:schemas` (Windows) writes the real ones.
- **Skills:** format, loading, injection scan and the tools `use_skill` / `read_skill_file` are
  in `packages/agent/src/skills.ts` (`SkillSet` reads only inside a skill's folder).
  `SkillService` (`main/skills.ts`) has two sources: built in (eplan-scripting-skill and
  eec-pro-skill, `BUILTIN_SKILLS`, each downloaded at the commit pinned in `components.lock.json`
  into `userData\skills\<commit>`, or read from checkouts side by side in `BOCHICA_SKILLS_DIR`) and added by the user (copied into `userData\skills\user\<name>`, on/off
  in `settings.json`). Skills that name Bochica's own tools ship inside the app
  (`BUNDLED_SKILLS`, `apps/desktop/resources/skills`, packaged as `resources\skills`): listed
  with the built-in ones, never put whole into Consult's prompt. Added skills are listed by name and description in every mode; a
  `/skill …` message is expanded by `expandSkillCommands` in main. The composer's app commands
  (`/new`, `/tasks`…) are reserved names, listed in `composer.tsx` and `APP_COMMANDS`.
- **Context and compaction:** `ChatService` estimates each turn (`estimateContext`, window from
  `contextWindowFor`) and, above `COMPACT_AT`, runs `compactConversation` first; the summary is
  a `compacted` event on the answer (`meta` column) and `toHistory` starts from the latest one,
  so main and the renderer agree. After the turn it emits `context` (real tokens of the last
  model call, split by estimate) for the ring. `/compact` is sent to main, which summarises
  everything and skips the model.
- **Task list and helpers:** `todo_write` (`agent/src/todos.ts`) is read back by the renderer
  from the session's latest call (`lib/todos.ts`). `bochica__task` (`agent/src/subagent.ts`)
  runs a fresh `runTurn` with only the tools `helperCanUse` allows (never ask, never change a
  project, no `task` / `todo_write`); keep that filter when adding tools.
- **`@file` mentions:** `parseMentions` (shared) finds them; main's `attachMentions` reads each
  one of the new message through the `read_file` tool (same checks) and appends it for the model
  only; `files:search` (`findFiles`) feeds the composer's menu.
- **Built-in tools** (`packages/agent/src/builtin/`): `read_file`, `list_files`, `search_files`,
  `write_file`, `edit_file` and `powershell`, server `bochica`. `AgentTool.assess(input)` runs
  first in `toToolSet`: it can block a call (status `blocked`, the model is told not to retry) or
  attach `risks`, which make it ask every time. Paths go through `checkPath` (layers 1 and 4,
  policy from `defaultPathPolicy`); commands through `assessCommand` (layers 1, 2 and 5). Add a
  new hardline or risk pattern there with a row in its table test, and its sentence in en/es
  (`blocked.*` / `approval.risk.*`). PowerShell gets only `safeEnv` (layer 7). Each session has
  a working folder (`FolderService`, saved in `sessions.folder`); `builtinTools(mode, …)` picks
  the tools per mode.
- **Typed confirmation** (guardrails layer 6): `eplanConfirmation` (`packages/eplan/src/confirmation.ts`)
  decides which calls are destructive and what to type (project name, or DELETE / ELIMINAR).
  Such calls always ask; main re-checks the text with `confirmationMatches`, so the renderer's
  button state is never trusted. Add new destructive cases there, with a test. A server's
  `block` (`eplanBlock`, `packages/eplan/src/parts-guard.ts`) refuses calls outright, e.g. EPLAN
  scripts that remove parts.
- **Parts database doctor** (S15): the logic is in `packages/eplan/src/parts/` (a streaming
  reader of EPLAN's `XPamExportXml` export, `rules.ts` with one row per rule and its property
  number, the report, the import file that rewrites whole parts, and the Data Portal's public
  API client); the tools are in `main/parts.ts` (`PartsService`, Tasks mode only):
  `bochica__parts_report` (export, rules, CSV in the working folder, a `PartsReport` card),
  `bochica__parts_fix` (batches of at most 100 parts; `preview` reads the current values for the
  card's table; a full export to `userData\backups\parts` before a session's first batch; a mode
  1 import, then a smoke test that stops the session's batches on any difference) and
  `bochica__parts_lookup` (the portal by part number, macros found under `$(MD_MACROS)`). The
  workflow is the bundled `parts-doctor` skill. `bochica__parts_translate` (S20, Tasks and Local)
  translates descriptions missing in a language: `@bochica/workflows` gathers, batches, checks and
  caches (`userData\parts\translations.json`), the turn's model translates (`completeText`),
  and `PartsService.applyChanges` writes, the same batch writer as `parts_fix`. A tool result can carry a `card` (`ToolCard`,
  shown after its call) and an approval a `preview` (`ApprovalPreview`, from
  `AgentTool.preview`). `ChatSendRequest.language` is the app's language, for what Bochica
  writes into EPLAN. Only the Data Portal's documented API and the add-in's actions are used,
  never the webview's internal calls.
- **Activity log:** assistant messages are ordered `parts` (text and tool calls).
  `message-list.tsx` groups consecutive tool calls into one `ActivityGroup`; labels come from
  `lib/activity.ts` (add a sentence there for each new kind of tool, in en and es: past tense under
  `activity.*` for the log, request form under `activity.eplanRequest.*` for approval cards).
- **First-run guide:** `components/welcome.tsx`, rendered by `AppShell` instead of the app while
  `onboarding:get` says not done (`settings.json` `onboarded`, or unset and no key yet). It reuses
  `ProviderCard` and `EplanStatusDetails`; Settings → General shows it again.
- **Strict privacy** (S22): `settings.json` `strictPrivacy`, IPC `privacy:get|set`. Main
  enforces it at each use: `models:list` is empty for providers not on this computer and
  `ChatService.send` refuses them (`strict_privacy`); `McpService.apply` turns the HTTP servers
  off; `ChatService.offline` drops tools that go online (`parts_lookup`, `eplan_dataportal_*`);
  the parts doctor's `fetch` refuses; automatic update checks stop. A new feature that calls the
  internet must check it too. The renderer shows `PrivacySettings` and the sidebar `PrivacyBadge`.
- **i18n:** strings live in `src/renderer/src/i18n/<lang>.json`; `en.json` is the reference and
  a test fails if another language has different keys. New language = new JSON + an entry in
  `supportedLanguages`.

`packages/agent` does not depend on Electron, so it can be tested with `bun test` and reused by
a future CLI.

### Agent engine

Provider-agnostic, like Hermes. The loop (message → tool calls → results → …) is our own; the
Vercel AI SDK is used only as the provider and streaming layer. Everything Claude Code ships out
of the box is implemented in `packages/agent`:

- **Providers:** Anthropic, OpenAI, Google, OpenRouter, Claude Agent, and local
  OpenAI-compatible servers (Ollama, LM Studio). Adding a provider must not touch the loop.
- **Claude Agent** (`claude-agent`, `auth: "claude_code"`): the user's own Claude Code,
  signed in to their Claude plan, run through `@anthropic-ai/claude-agent-sdk` (not MIT; its
  platform binaries are not shipped). `claude-code.ts` finds `claude.exe`, reads
  `claude auth status`, lists models and runs Claude Code isolated (`tools: []`,
  `settingSources: []`, `skills: []`, `strictMcpConfig`, `persistSession: false`, no auto
  memory, `safeEnv`). `claude-agent.ts` makes one model call out of one Claude Code run:
  Bochica's tools go through an in-process MCP server (`mcp__b__…`) and run through `runTool`
  with the approver of the `runTurn` that made the call, found through `turn-tools.ts` (an id
  in `providerOptions`); they come back as provider-executed tool calls with results, matched
  to approval cards by `claudecode/toolUseId`. History goes as a transcript in the prompt.
  `ClaudeCodeService` (main) backs `credentials:test`, `models:list` and `ChatService`.
- **Built-in tools:** read/write/edit files, search (glob/grep), PowerShell terminal, plus the
  tools of every connected MCP server.
- **Skills:** folders with a `SKILL.md`; only name and description go into the prompt, the body
  is loaded on demand.
- **Subagents, context compaction and per-tool permissions** (ask / allow for this session /
  always allow). Actions that modify the EPLAN project ask by default.

### Credentials

Provider-agnostic, following Hermes's design:

- **The main process alone owns credentials and child processes.** The renderer requests,
  displays status and starts flows over IPC; it never sees a token in clear text.
  `contextIsolation: true`, `nodeIntegration: false`.
- **API keys**, several per provider: each with a label, a masked preview, its status and a
  **Test** button, in the order the user sets; keys from environment variables follow,
  read-only. Stored with `safeStorage`/DPAPI by `CredentialStore` (`main/credentials.ts`).
- **Failover per model call:** `createModel(provider, pool, model)` returns `pooledModel`
  (`agent/src/pool.ts`), which sends each call to the first usable key and, on 401/403
  (marked invalid, saved), 429 (paused 60 s) or 402 (paused 1 h), sends the same call to the
  next key. Other errors go to the loop. Pauses live in memory; with every key paused the
  first one is tried alone. Compaction, helpers and smart approval use the same model.
- **OAuth only where a provider offers it to third-party apps without a secret:** today only
  OpenRouter (`login` in `providers.ts`, `pkceLogin` in `agent/src/oauth.ts`, `LoginService`
  in main): PKCE with a loopback redirect (`127.0.0.1`, ephemeral port, nonce in the path,
  system browser), and the key it gives is stored like a pasted one. No device code yet (no
  provider offers one that fits). Never a `client_secret` or another tool's client id.
- **Anthropic:** API keys, plus Claude Agent for a Pro/Max plan, decided by the maintainer in
  S13b knowing Anthropic's Agent SDK page asks third-party apps not to offer claude.ai login
  without its approval (the card says so). Bochica never reads, stores or refreshes that
  login: the user signs in to Claude Code, which reads it itself. Never another tool's
  credential files or client id (`~/.claude`, `~/.codex`).
- Secrets never reach prompts, logs, generated scripts or child-process environments (terminal,
  MCP) beyond what that specific process needs.

### Python runtime

Users never install Python, Node or MCP servers by hand. The installer bundles a **standalone
64-bit Python 3** (python-build-standalone) with the MCP server's dependencies preinstalled, so
it works offline and behind corporate proxies.

- `apps/desktop/scripts/prepare-runtime.ts` (first step of `bun run package` and `release`) fills
  `apps/desktop/runtime` (not in Git): `python\`, `eplan-mcp\` (only its `python` folder),
  `skills\<repo>\skills\…` and `manifest.json`, written last. It skips the work when the
  manifest matches the pins (and `RUNTIME_LAYOUT`, raised when the folder's contents change), and
  ends by starting the bundled server and checking that it lists its tools. electron-builder
  ships the folder as `resources\runtime`.
- Python and `uv` are pinned by URL and SHA-256 in `packages/eplan/src/runtime.ts`. `uv` only
  builds the runtime (from `apps/desktop/.cache`) and doesn't ship. eplan-mcp's dependencies come
  from `packages/eplan/requirements.lock.txt` (hashes, wheels only), made from its
  `requirements.txt` plus `requirements.constraints.txt` (`mcp<2`: 2.x dropped FastMCP).
- **Bumping a component:** `bun run components:bump eplan-mcp vX.Y.Z` pins eplan-mcp's release
  tag and its commit in `components.lock.json` (no tag: its latest release; the skills are pinned
  by commit) and runs `prepare-runtime --lock`, which regenerates the requirements lock and
  `fixtures/eplan-mcp-tools.json`; it prints the release notes link, the tools added, removed or
  re-annotated, and a warning for any that became read-only. Review `eplan-tool-policies.json`
  and commit everything together. `components-watch.yml` (weekly) opens an issue when eplan-mcp
  has a newer release than the pin. Full procedure: `docs/releasing.md`.
- Dependencies are installed into the bundled Python itself (a venv stores absolute paths) and
  bytecode is compiled with unchecked hashes, so nothing is written next to the app. The server
  gets `PYTHONNOUSERSITE=1`, `PYTHONUTF8=1` and `EPLAN_MCP_LOG_DIR` (logs\eplan-mcp).
- A new version of any component reaches users only as a full app update, which replaces the
  whole runtime; the app never installs Python packages and never uses or modifies a system
  Python. Failures (EPLAN not installed, Remote Client disabled, proxy blocking a download…) are
  turned into messages that tell the user exactly what to do.

### Updates

Unlike Hermes, where backend and frontend are updated separately, the user sees **a single
update** covering everything:

- 30 s after start and every 4 h the app checks GitHub Releases (`electron-updater`, published
  releases only). A new version shows a notice at the bottom of the sidebar (`UpdateNotice`,
  `components/update-notice.tsx`) with **Update now** and **Later**; Settings → General →
  Updates (`UpdateSettings`) shows the state and can check by hand. Nothing downloads or
  installs without one of those clicks. Update now downloads and restarts, waiting for a running
  task (`ChatService.busy()` / `onIdle`; `waiting` is set from the click on). Later downloads
  quietly and installs on quit (`autoInstallOnAppQuit`, silent).
- `UpdateService` (`main/updates.ts`) holds the state machine (`off` in development builds,
  `idle`, `checking`, `available`, `downloading`, `ready`, `installing`, `error`) behind an
  `Updater` interface; `main/updater.ts` adapts electron-updater. IPC: `updates:get|check|
  install|later` and the push `updates:changed`. A background check that fails is only logged.
- **The update window** (`main/update-window.ts`, page `renderer/update.html` →
  `src/update.tsx`, a renderer entry of its own) stands in for the main window while
  `showsUpdateWindow(status)`: from Update now (unless a task holds it back) through the download
  and `installing`. The main window hides behind it and comes back on an error. `installing`
  lasts at least 2.5 s (`HANDOFF_DWELL_MS`, as in Hermes) so the window can be read.
- **The helper** (`resources/update-helper/update-helper.ps1`, started by
  `main/update-helper.ts`) draws the same window in WinForms while the app is gone: copied to
  `%TEMP%\bochica-update-*`, run as `cmd.exe /d /s /c powershell.exe -File …` (hidden, not
  detached, working folder `%TEMP%`: PowerShell 5.1 dies when spawned detached, and a working
  folder would pin the app's), config in `config.json` (strings from `en.json`/`es.json`
  `updates.window`), handshake through a `ready.txt` it writes once its window shows (10 s),
  log in `%TEMP%\bochica-update-helper.log`. With the window up the install is silent
  (`quitAndInstall(true, true)`); otherwise the NSIS window shows. It waits for Bochica's pid, then
  for the installer's process, then (Update now) for the new version to remove the marker.
- **One instance and the update marker** (`main/update-marker.ts`):
  `userData\update-marker.json` (helper's pid, start time, version) is written by the helper.
  Before `requestSingleInstanceLock`, a launch reads it: another version with a live helper
  (pid + start time) creates `update-marker.json.poke`, which brings the helper's window to the
  front, and exits; the new version removes it once its window shows; a dead helper's marker is
  dropped. A second launch otherwise focuses the running window (`second-instance`).
- Before installing, and on every quit, main stops the turns and waits for the MCP servers'
  processes to exit (`McpManager.stop()`, at most 6 s): the installer can't replace
  `resources\runtime` while the bundled `python.exe` runs. If the installer can't start, the
  helper is stopped and the servers come back.
- `BOCHICA_UPDATE_URL` (only `http://127.0.0.1` or `http://localhost`) points the updater at a
  local generic feed (a folder with `latest.yml` and the installer), for testing an update.
- **Releases:** `bun run package` never publishes. A tag `vX.Y.Z` matching
  `apps/desktop/package.json` runs `.github/workflows/release.yml`, which runs `bun run check`
  and `bun run release` and uploads the installer, its blockmap and `latest.yml` to a draft
  release; a maintainer writes the notes and publishes it. Steps in `docs/releasing.md`. The
  installer isn't code-signed yet, so the updater checks only the SHA-512 in `latest.yml`.
- One click updates the UI, the agent and the EPLAN components together. The user never has to
  know there are separate parts.
- **The EPLAN components** (MCP server and skills) are **pinned** to exact commits in
  `components.lock.json` (eplan-mcp also by its release tag). Each Bochica release ships versions tested together; bumping one
  means editing the lock, testing and publishing a release, so a change on another repository's
  `main` can never break a user's app.
- If an update fails, the previous version keeps working and the user gets a plain message with
  a retry button.
- **The RAGs** are remote services: always the latest version, never pinned.

## Commands

Run from the repository root:

```bash
bun install                 # install dependencies for the whole monorepo
bun run check               # every check below, in order; must pass before a change is done
bun run dev                 # Electron + Vite with hot reload
bun run build               # production build into apps/desktop/out
bun run package             # bundled runtime, then the Windows installer into apps/desktop/release
bun run release             # the same, uploaded to a draft GitHub release (CI does this on a tag)
bun run components:bump eplan-mcp   # pin a component to its latest commit (docs/releasing.md)
bun run eval --provider lmstudio --model <id>   # score a model on Local mode (docs/eval.md)
bun run eval:compare a.json b.json             # two eval runs side by side
bun run eval:schemas        # Windows: real schemas of the Local mode tools for the eval's fake
bun run typecheck           # tsc --noEmit in every workspace (desktop: node + web configs)
bun run lint                # oxlint (.oxlintrc.json)
bun run format              # oxfmt, also formats Markdown and JSON
bun run format:check
bun run knip                # unused files, exports and dependencies (knip.json)
bun test                    # all tests (Bun test runner, *.test.ts next to the code)
bun test packages/eplan     # tests under a path
bun test -t "ids are unique"    # tests whose name matches
```

Before calling a change done, `bun run check` must pass (typecheck, lint, format check, knip,
tests). CI (`.github/workflows/check.yml`) runs the same command on `windows-latest` for every
push to `main` and every PR.

Notes:

- TypeScript is 7.x (the native compiler). Settings are in `tsconfig.base.json`
  (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`).
  With `exactOptionalPropertyTypes`, passing `undefined` to an optional property is an error:
  omit the property instead.
- Test files are excluded from `tsconfig.web.json`; tests in the renderer must not touch the DOM.
- Electron downloads its binary on first launch, not during `bun install`.
- Pin exact dependency versions (no `^`), as the existing `package.json` files do.

## Platform

Windows only (EPLAN only exists on Windows). Paths, the installer and the secret store assume
Windows; do not add macOS/Linux code unless that decision changes.
