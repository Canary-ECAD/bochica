# S22 — Strict privacy

**Status:** active (the switch is done; the local docs index is not started)
**Goal:** an IT department can check the claim "nothing leaves this PC". A switch in Settings
turns off every call Bochica makes to the internet, with an indicator that stays visible while
it is on; a local index of the P8 2027 documentation keeps the docs search working offline.

## Decisions

- **One switch, `strictPrivacy` in `settings.json`**, read by main at every use, so turning it
  on or off applies at once, without a restart.
- **What it turns off:**
  - cloud models: `models:list` answers nothing for providers that aren't on this computer, so
    the model menu offers only Ollama and LM Studio; `ChatService.send` refuses any other with the
    error `strict_privacy` (Claude Agent included: it runs Claude Code, which calls Anthropic);
  - the remote docs RAGs: `McpService.apply` turns every HTTP server off, required ones too;
  - the Data Portal: `parts_lookup` and eplan-mcp's `eplan_dataportal_*` tools are not offered,
    and the parts doctor's `fetch` refuses as a second line;
  - the automatic update checks (a check by hand in Settings still works: the user clicked).
- **Not affected:** EPLAN itself and what it starts (its own sign-in, its Data Portal add-in);
  Settings says so.
- **Visible:** a "Strict privacy" badge in the sidebar, above the EPLAN indicator, links to
  Settings.

## Tasks

- [x] `Privacy` IPC (`privacy:get` / `privacy:set`), setting, main-process enforcement.
- [x] Settings section and sidebar badge (en, es); `strict_privacy` error message.
- [ ] A local index of the P8 2027 documentation, shipped with the installer or downloaded once,
      searched by a local `eplan2027_search` when strict privacy is on (needs the index from
      Canary-ECAD/eplan-cloudflare-rags).
- [ ] A check, for IT: a log line per outgoing request that strict privacy let through (there
      should be none) and a short page in the docs on how to verify it with a firewall.
