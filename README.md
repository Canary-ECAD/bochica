<p align="center"><img src="apps/desktop/build/icon.png" alt="Bochica logo" width="112"></p>

# Bochica

**English** · [Español](README.es.md)

**Bochica by Canary-ECAD** is an open source Windows desktop app that lets anyone work with
EPLAN Electric P8 through an AI agent — no programming, no command line. Install it, paste an
API key from the AI provider of your choice, and describe what you want in your own words.

> **Status:** early development. Download the installer from
> [Releases](https://github.com/Canary-ECAD/bochica/releases/latest); after that, Bochica updates
> itself. It chats with any provider, answers from the EPLAN documentation, acts on EPLAN with
> your approval, works with files and PowerShell in a folder you choose, and takes your own
> skills. The installer isn't code-signed yet, so Windows SmartScreen may warn the first time.

## What it includes

- A clean chat interface with sessions, in the style of modern AI coding assistants.
- Works with Anthropic, OpenAI, Google Gemini, OpenRouter, or local models (Ollama, LM Studio).
- Ready-made EPLAN integration, nothing to configure:
  - [eplan-mcp](https://github.com/Canary-ECAD/eplan-mcp) — drives a running EPLAN instance.
  - [eplan-scripting-skill](https://github.com/Canary-ECAD/eplan-scripting-skill) — teaches the
    agent to write correct EPLAN Electric P8 scripts.
  - [eec-pro-skill](https://github.com/Canary-ECAD/eec-pro-skill) — the same for EPLAN EEC Pro
    (typicals, formulas, Job Server, generation).
  - [eplan-cloudflare-rags](https://github.com/Canary-ECAD/eplan-cloudflare-rags) — searches the
    EPLAN documentation (P8 2027 always on; P8 2026 and EEC Pro optional).
- **Local mode**, for a model that runs on your own PC (Ollama or LM Studio): a short list of
  EPLAN tools a small model can handle, so your projects never leave the computer. Settings shows
  which model fits your machine.
- **Strict privacy**: one switch turns off everything that goes online (cloud models, the
  online documentation search, the Data Portal, automatic update checks), with a badge that
  stays visible while it is on.
- A parts database doctor: a report of the parts missing an ERP number, a manufacturer, a
  description, a schematic macro, a picture or function templates; fixes in batches you approve,
  with a backup and a check after each; descriptions and macros looked up on the EPLAN Data
  Portal; descriptions translated into another language, each checked and shown to you before
  it is written.
- Undo: rewind to an earlier message and the files the agent changed go back as they were.
- Plan first, or let it work: ask for a plan to approve before anything changes, decide what is
  always allowed or never allowed, or switch a session to Auto.
- One-click updates.

## Requirements

- Windows 10 or 11 (64-bit).
- EPLAN Electric P8 2024–2027, with **File → Settings → Workstation → Interfaces → Remote
  access → "Allow remote access via Remote Client"** enabled.
- An API key from a supported provider (with OpenRouter you can also sign in from the app),
  or a local model server. A provider can hold several keys: Bochica uses them in order and
  moves to the next one when a key is refused, rate-limited or out of credit.
- Or a Claude Pro or Max plan, through **Claude Agent**: install Claude Code, run
  `claude auth login` once, and pick Claude Agent in the model list. Bochica keeps its own
  tools and safeguards. Not officially supported by Anthropic: use it at your own risk.

Nothing else: the installer carries its own Python with the EPLAN server and the built-in
skills, so it downloads nothing to get started (a corporate proxy is no problem) and never touches a Python you may
have installed. On first start a short guide connects a model, checks EPLAN and asks a first
question.

## Updates

Bochica looks for a new version on its own. When there is one, a notice at the bottom of the
sidebar offers **Update now** (download, restart, done; it waits for a running task to finish)
or **Later** (it installs the next time you close Bochica). One update covers everything: the
app and the EPLAN components it carries. Nothing updates without one of those clicks, and if an
update fails, the installed version keeps working. Settings → General → Updates shows the
version and can check right away.

## Development

Requires [Bun](https://bun.sh).

```bash
bun install
bun run dev
```

Checks: `bun run typecheck`, `bun run lint`, `bun run format:check`, `bun run knip`, `bun test`.
See [CLAUDE.md](CLAUDE.md) for the architecture.

`bun run package` builds the installer in `apps/desktop/release`. Its first step,
`bun run --filter @bochica/desktop runtime`, downloads the pinned Python, eplan-mcp and the
skills into `apps/desktop/runtime` and checks that the EPLAN server starts; `bun run dev` uses
that folder too once it exists. Releases are built by CI from a version tag; the steps, and how
to bump an EPLAN component, are in [docs/releasing.md](docs/releasing.md).

## License

MIT — see [LICENSE](LICENSE).

> **Disclaimer:** this is an independent community project by
> [Canary E-cad](https://github.com/Canary-ECAD). It is not affiliated with, endorsed by, or
> supported by EPLAN GmbH & Co. KG. EPLAN, EPLAN Electric P8 and EPLAN EEC Pro are trademarks of
> their respective owner.
