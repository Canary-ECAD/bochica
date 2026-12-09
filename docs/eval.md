# Evaluating Local mode

`bun run eval` measures how well a model does Bochica's Local mode. It runs a set of tasks (what a
user would ask) against a fake EPLAN with a made-up project and parts database, and scores each
answer. It needs neither EPLAN nor Windows, and no real data leaves the machine.

## Running it

```bash
# a model in LM Studio or Ollama on this computer (no key)
bun run eval --provider lmstudio --model qwen3-4b
bun run eval --provider ollama --model qwen3:8b

# a cloud model, for comparison (the key comes from the provider's environment variable)
ANTHROPIC_API_KEY=… bun run eval --provider anthropic --model claude-sonnet-5-5
```

Options:

| Option         | What it does                                                          |
| -------------- | --------------------------------------------------------------------- |
| `--provider`   | `anthropic`, `openai`, `google`, `openrouter`, `ollama` or `lmstudio` |
| `--model`      | the provider's model id, as its model list shows it                   |
| `--tasks a,b`  | only these tasks (ids from `apps/desktop/src/eval/tasks.ts`)          |
| `--repeat n`   | run every task n times (small models vary from run to run)            |
| `--out f.json` | write every result as JSON                                            |
| `--verbose`    | print each tool call, its result and how the turn ended               |

Load the local model with the context you mean to use (LM Studio: _Context Length_ when loading;
Ollama: `OLLAMA_CONTEXT_LENGTH`). The tools and prompt take about 2,000 tokens before the user's
first word, so 4k is too small; 16k is Bochica's default.

To compare two runs (a model before and after a change, or two models), save both with `--out`:

```bash
bun run eval:compare before.json after.json
```

It prints the totals side by side and every task that went from passing to failing or back.

## What the numbers mean

One row per task: PASS or FAIL, required calls made, model calls, tokens, time, and for a
failure the reasons. Then the totals:

- **passed**: tasks where every required call happened, no forbidden one did, the answer says
  what it should and the fake shows the change (for tasks that write).
- **tool choice**: required calls made, out of all required calls. Low tool choice with a fair
  pass rate means the model answers from memory; S21 (tool retrieval) aims at this number.
- **model calls**, **tokens**, **time**: the cost. A task that needs one tool usually takes two
  model calls (the call, then the answer).

## How it works

`apps/desktop/src/eval/`:

- `fake-data.ts`: the made-up project `DEMO_Conveyor` (devices, terminals, PLC I/O, check
  messages, properties, missing translations), 16 `DEMO` parts with gaps on purpose, a few
  Data Portal entries and documentation pages. Everything is invented.
- `fake-eplan.ts`: an in-process MCP connection that `McpManager` uses instead of starting
  eplan-mcp, so tools go through the same conversion, policy and redaction as in the app. It
  answers from the data and keeps what a task changes. The docs search and the Data Portal are
  fakes too.
- `run.ts`: one task, the way a Local mode chat turn runs: the same tool selection
  (`localModeTools`), prompt, output limit and token cap, the real parts doctor (`PartsService`).
  Approval cards are answered "allow", or "deny" for the tasks that test a refusal.
- `tasks.ts`: the tasks; `score.ts`: the checks and totals.

The fake's tool descriptions and argument schemas are hand-written until
`packages/eplan/src/fixtures/eplan-mcp-local-tools.json` exists. Write it on Windows with the real
ones from the bundled server, and again after every eplan-mcp bump:

```bash
bun run runtime        # once, if apps/desktop/runtime is missing
bun run eval:schemas
```

## Adding a task

Add an entry to `TASKS` in `tasks.ts`: an `id`, the `request` (and `language: "es"` for Spanish),
the `calls` it must make (`tool`, or several names for "any of them", and `args`: text each must
contain), `forbidden` tools, `answer` checks (`includes`, `includesAny`, `excludes`, `matches`),
and `check` for a change the fake must show. Keep checks loose: they should fail a wrong answer,
not a differently worded right one. If the task needs data the fake lacks, add it to
`fake-data.ts` with made-up values. `bun test apps/desktop/src/eval` checks the task list.

## Baselines

`apps/desktop/src/eval/baselines/` keeps one `--out` file per model, named
`<provider>-<model>[-<machine>].json`, with the date inside. Re-run them when the prompt, the tool
list or the tasks change, and compare before and after.
