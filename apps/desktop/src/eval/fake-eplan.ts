import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { McpConnection } from "@bochica/agent";
import {
  contractTools,
  type Fetch,
  parsePartsDocument,
  type PartsDocument,
  textIn,
  ToolContract,
  updateDocument,
} from "@bochica/eplan";
import {
  CHECK_MESSAGES,
  DEVICES,
  DOC_PAGES,
  PAGES,
  PARTS,
  PLC_IO,
  PORTAL,
  PROJECT,
  TERMINALS,
  UNTRANSLATED,
  type FakePart,
} from "./fake-data";

// A made-up eplan-mcp for the evaluation, in process: McpManager takes it as its connector, so
// the tools go through the same conversion, policy and redaction as the real server's. It lists
// Local mode's tools with the pinned contract's annotations and facts, plus what PartsService
// calls, and answers from fake-data.ts. Answers read their arguments loosely: the hand-written
// schemas below and the real ones (fixtures/eplan-mcp-local-tools.json) name them differently.

const fixtures = join(__dirname, "../../../../packages/eplan/src/fixtures");

interface ToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const object = (properties: Record<string, unknown> = {}, required: string[] = []) => ({
  type: "object",
  properties,
  ...(required.length > 0 ? { required } : {}),
});
const text = (description: string) => ({ type: "string", description });
const limit = { type: "integer", description: "Most results to return (default 50)." };

/** Hand-written stand-ins for eplan-mcp's own descriptions and schemas. */
const HAND_WRITTEN: ToolDef[] = [
  {
    name: "eplan_status",
    description: "Whether EPLAN is running and connected, its version and the open project.",
    inputSchema: object(),
  },
  {
    name: "eplan_connect",
    description: "Connects to the running EPLAN through the Remote Client.",
    inputSchema: object(),
  },
  {
    name: "eplan_get_current_project",
    description: "The project currently open and selected in EPLAN: name and file.",
    inputSchema: object(),
  },
  {
    name: "eplan_list_dialogs",
    description: "Lists dialogs EPLAN has open, which block remote calls until closed.",
    inputSchema: object(),
  },
  {
    name: "eplan_parts_db_count",
    description: "Counts the parts in the parts database.",
    inputSchema: object(),
  },
  {
    name: "eplan_parts_db_query",
    description:
      "Searches the parts database by part number, description or manufacturer (substring).",
    inputSchema: object({ search: text("Text to look for."), limit }, ["search"]),
  },
  {
    name: "eplan_parts_db_get_part",
    description: "Every property of one part of the parts database, by part number.",
    inputSchema: object({ part_number: text("The part number, e.g. ABC.123.") }, ["part_number"]),
  },
  {
    name: "eplan_search_devices",
    description:
      "Finds devices of the current project by device tag or function text (substring, * as wildcard).",
    inputSchema: object({ query: text("Device tag or text, e.g. -K1 or motor."), limit }, [
      "query",
    ]),
  },
  {
    name: "eplan_search_text",
    description:
      "Full-text search over the current project's texts: function texts, page descriptions.",
    inputSchema: object({ text: text("Text to look for."), limit }, ["text"]),
  },
  {
    name: "eplan_get_project_property",
    description:
      "Reads a project property by name (e.g. Project description, Customer, Job number, Revision).",
    inputSchema: object({ property: text("The property's name.") }, ["property"]),
  },
  {
    name: "eplan_live_terminal_strips",
    description:
      "Lists the terminal strips of the current project, or the terminals of one strip with what is connected to each.",
    inputSchema: object({ strip: text("A strip's tag, e.g. -X1. Omit for every strip.") }),
  },
  {
    name: "eplan_live_plc_io_list",
    description: "The PLC inputs and outputs of the current project: address, device, text, card.",
    inputSchema: object({
      filter: text("Only addresses, devices or texts containing this, e.g. %I or spare."),
    }),
  },
  {
    name: "eplan_live_read_check_messages",
    description:
      "Runs EPLAN's project check and returns its messages (errors, warnings, notes) with the object each is about.",
    inputSchema: object({
      severity: {
        type: "string",
        enum: ["error", "warning", "info"],
        description: "Only this kind.",
      },
    }),
  },
  {
    name: "eplan_export_missing_translations",
    description:
      "Lists the project texts that have no translation in a language (EPLAN code, e.g. de_DE).",
    inputSchema: object({ language: text("Target language, e.g. de_DE.") }, ["language"]),
  },
  {
    name: "eplan_translate_project",
    description:
      "Translates the current project into a language with EPLAN's dictionary. Changes the project.",
    inputSchema: object({ language: text("Target language, e.g. es_ES.") }, ["language"]),
  },
];

/** Tools PartsService calls directly; listed so the manager can call them, never offered. */
const PARTS_SERVICE_TOOLS: ToolDef[] = [
  {
    name: "eplan_partsmanagement_export",
    description: "Exports parts to XML.",
    inputSchema: object({ export_file: text(""), part_numbers: { type: "array" } }),
  },
  {
    name: "eplan_partsmanagement_import",
    description: "Imports parts from XML.",
    inputSchema: object({ import_file: text(""), mode: { type: "integer" } }),
  },
  {
    name: "eplan_pathmap_substitute",
    description: "Resolves an EPLAN path variable.",
    inputSchema: object({ path_with_variables: text("") }),
  },
];

/** The real descriptions and schemas of the Local mode tools, when `eval:schemas` wrote them. */
function realDefinitions(): Map<string, ToolDef> {
  const file = join(fixtures, "eplan-mcp-local-tools.json");
  if (!existsSync(file)) return new Map();
  const tools = JSON.parse(readFileSync(file, "utf8")) as ToolDef[];
  return new Map(tools.map((tool) => [tool.name, tool]));
}

function contract() {
  const parsed = ToolContract.parse(
    JSON.parse(readFileSync(join(fixtures, "eplan-mcp-tools.json"), "utf8")),
  );
  return new Map(contractTools(parsed).map((tool) => [tool.name, tool]));
}

// ── Parts database ─────────────────────────────────────────────────────────────────────────────

const xml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

function partXml(part: FakePart): string {
  const attributes: Array<[string, string | undefined]> = [
    ["P_ARTICLE_PARTNR", part.partNumber],
    ["P_ARTICLE_ERPNR", part.erp],
    ["P_ARTICLE_DISCONTINUED", part.discontinued ? "1" : "0"],
    ["P_ARTICLE_MANUFACTURER", part.manufacturer],
    [
      "P_ARTICLE_NOTE",
      part.description
        ? Object.entries(part.description)
            .map(([language, value]) => `${language}@${value};`)
            .join("")
        : undefined,
    ],
    ["P_ARTICLE_GROUPSYMBOLMACRO", part.macro],
    ["P_ARTICLE_PICTUREFILE", part.picture],
    ["P_ARTICLE_PRODUCTGROUP", part.productGroup],
  ];
  const templates = Array.from(
    { length: part.functionTemplates },
    (_, i) =>
      `   <functiontemplate pos="${i + 1}" functiondefcategory="1" functiondefgroup="1" functiondefid="${i + 1}" />`,
  ).join("\n");
  return ` <part ${attributes
    .filter((entry): entry is [string, string] => entry[1] !== undefined)
    .map(([key, value]) => `${key}="${xml(value)}"`)
    .join(" ")}>\n  <variant P_ARTICLE_VARIANT="0">\n${templates}\n  </variant>\n </part>`;
}

/** The fake parts database as EPLAN's export would write it. */
function partsXml(parts: readonly FakePart[] = PARTS): string {
  return `<?xml version="1.0" encoding="utf-8" ?>\n<partsmanagement version="2.9.4" build="0" type="1" length-unit="mm" weight-unit="kg" count="${parts.length}">\n${parts.map(partXml).join("\n")}\n</partsmanagement>\n`;
}

// ── Answers ────────────────────────────────────────────────────────────────────────────────────

/** Every string in the arguments, wherever the schema put it. */
function strings(input: unknown): string[] {
  if (typeof input === "string") return [input];
  if (Array.isArray(input)) return input.flatMap(strings);
  if (typeof input === "object" && input !== null) return Object.values(input).flatMap(strings);
  return [];
}

function numberIn(input: unknown, fallback: number): number {
  if (typeof input !== "object" || input === null) return fallback;
  const found = Object.values(input).find((v) => typeof v === "number");
  return typeof found === "number" && found > 0 ? Math.floor(found) : fallback;
}

/** Does `value` match a query: substring, case-insensitive, `*` as a wildcard. */
function matches(value: string, query: string): boolean {
  const pattern = query.trim().toLowerCase();
  if (!pattern || pattern === "*") return true;
  if (!pattern.includes("*")) return value.toLowerCase().includes(pattern);
  const regex = new RegExp(
    pattern
      .split("*")
      .map((piece) => piece.replaceAll(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*"),
  );
  return regex.test(value.toLowerCase());
}

const ok = (results: unknown) => ({ ok: true, text: JSON.stringify({ success: true, results }) });
const failure = (message: string, extra: Record<string, unknown> = {}) => ({
  ok: false,
  text: JSON.stringify({ success: false, message, ...extra }),
});

/** A language code from what the model wrote: "de_DE", "de-DE", "de", "German", "alemán"… */
function languageCode(values: readonly string[]): string | undefined {
  const names: Record<string, string> = {
    german: "de_DE",
    deutsch: "de_DE",
    alemán: "de_DE",
    aleman: "de_DE",
    spanish: "es_ES",
    español: "es_ES",
    espanol: "es_ES",
    english: "en_US",
    inglés: "en_US",
    ingles: "en_US",
    french: "fr_FR",
    francés: "fr_FR",
  };
  for (const value of values) {
    const lower = value.trim().toLowerCase();
    if (names[lower]) return names[lower];
    const code = /^([a-z]{2})(?:[_-]([a-z]{2}))?$/i.exec(value.trim());
    if (code?.[1]) {
      const language = code[1].toLowerCase();
      const country = (
        code[2] ??
        { en: "US", de: "DE", es: "ES", fr: "FR" }[language] ??
        ""
      ).toUpperCase();
      return `${language}_${country}`;
    }
  }
  return undefined;
}

/** One part in a query's answer. */
const partSummary = (record: PartsDocument["parts"][number]["record"]) => ({
  part_number: record.partNumber,
  manufacturer: record.properties["P_ARTICLE_MANUFACTURER"] ?? "",
  description: textIn(record.properties["P_ARTICLE_NOTE"], "en_US"),
  erp_number: record.properties["P_ARTICLE_ERPNR"] ?? "",
});
export interface FakeEplanOptions {
  /** EPLAN is not running (or remote access is off): calls fail as the real server's do. */
  offline?: boolean;
  /** A dialog EPLAN has open, which blocks the calls that need the project. */
  dialog?: string;
}

/** What a run did to the fake, for tasks that check a change really happened. */
export interface FakeEplanState {
  /** Languages the project was translated into. */
  translated: string[];
  parts: () => PartsDocument;
}

export function fakeEplan(options: FakeEplanOptions = {}): {
  connection: McpConnection;
  state: FakeEplanState;
} {
  let db = parsePartsDocument(partsXml());
  const translated: string[] = [];
  const real = realDefinitions();
  const facts = contract();
  const definitions = [
    ...HAND_WRITTEN.map((tool) => real.get(tool.name) ?? tool),
    ...PARTS_SERVICE_TOOLS,
  ];

  const offlineAnswer = failure(
    "Could not connect to EPLAN. Is EPLAN running with 'Allow remote access via Remote Client' on?",
    { error_type: "EplanNotConnected" },
  );
  const blocked = failure(
    `EPLAN has a dialog open and did not answer: '${options.dialog ?? ""}'. Close it in EPLAN and try again.`,
    { error_type: "EplanDialogBlocking" },
  );
  const part = (number: string) =>
    db.parts.find((p) => p.record.partNumber.toLowerCase() === number.trim().toLowerCase());

  const answer = (name: string, input: unknown) => {
    const args = strings(input);
    const query = args.join(" ").trim();
    if (name === "eplan_status") {
      return options.offline
        ? ok({ eplan_running: false, connected: false })
        : ok({
            eplan_running: true,
            connected: true,
            version: PROJECT.eplanVersion,
            project: PROJECT.name,
          });
    }
    if (options.offline) return offlineAnswer;
    if (name === "eplan_list_dialogs") {
      return ok({ dialogs: options.dialog ? [{ title: options.dialog }] : [] });
    }
    if (options.dialog && name !== "eplan_connect") return blocked;
    switch (name) {
      case "eplan_connect":
        return ok({ connected: true, version: PROJECT.eplanVersion });
      case "eplan_get_current_project":
        return ok({ name: PROJECT.name, file: PROJECT.file });
      case "eplan_parts_db_count":
        return ok({ count: db.parts.length });
      case "eplan_parts_db_query": {
        const hits = db.parts
          .map((p) => p.record)
          .filter((record) =>
            args.some(
              (arg) =>
                matches(record.partNumber, arg) ||
                matches(record.properties["P_ARTICLE_NOTE"] ?? "", arg) ||
                matches(record.properties["P_ARTICLE_MANUFACTURER"] ?? "", arg),
            ),
          );
        return ok({
          count: hits.length,
          parts: hits.slice(0, numberIn(input, 50)).map(partSummary),
        });
      }
      case "eplan_parts_db_get_part": {
        const found = args.map(part).find(Boolean);
        if (!found) return failure(`No part with the number '${query}' in the parts database.`);
        return ok({
          part_number: found.record.partNumber,
          properties: found.record.properties,
          variants: found.record.variants,
          function_templates: found.record.functionTemplates,
        });
      }
      case "eplan_search_devices": {
        const hits = DEVICES.filter((d) =>
          args.some((arg) => matches(d.tag, arg) || matches(d.functionText, arg)),
        );
        return ok({
          count: hits.length,
          devices: hits.slice(0, numberIn(input, 50)).map((d) => ({
            device_tag: `=A1+CP1${d.tag}`,
            function_text: d.functionText,
            part_number: d.part ?? "",
            page: d.page,
          })),
        });
      }
      case "eplan_search_text": {
        const texts = [
          ...DEVICES.map((d) => ({ text: d.functionText, object: d.tag, page: d.page })),
          ...PAGES.map((p) => ({ text: p.description, object: "page", page: p.page })),
        ];
        const hits = texts.filter((t) => args.some((arg) => matches(t.text, arg)));
        return ok({ count: hits.length, hits: hits.slice(0, numberIn(input, 50)) });
      }
      case "eplan_get_project_property": {
        const key = Object.keys(PROJECT.properties).find((k) =>
          args.some((arg) => matches(k, arg) || matches(arg, k)),
        );
        if (!key) {
          return failure(`Unknown property '${query}'.`, {
            known: Object.keys(PROJECT.properties),
          });
        }
        return ok({ property: key, value: PROJECT.properties[key] });
      }
      case "eplan_live_terminal_strips": {
        const strips = [...new Set(TERMINALS.map((t) => t.strip))];
        const strip = strips.find((s) => args.some((arg) => arg.trim().endsWith(s)));
        if (!strip) {
          return ok({
            strips: strips.map((s) => ({
              strip: s,
              terminals: TERMINALS.filter((t) => t.strip === s).length,
            })),
          });
        }
        return ok({
          strip,
          terminals: TERMINALS.filter((t) => t.strip === strip).map((t) => ({
            terminal: t.terminal,
            from: t.from,
            to: t.to,
            connected: t.connected,
          })),
        });
      }
      case "eplan_live_plc_io_list": {
        const rows = PLC_IO.filter(
          (io) =>
            args.length === 0 ||
            args.some(
              (arg) => matches(io.address, arg) || matches(io.device, arg) || matches(io.text, arg),
            ),
        );
        return ok({ count: rows.length, io: rows });
      }
      case "eplan_live_read_check_messages": {
        const severity = args.find((arg) => ["error", "warning", "info"].includes(arg));
        const rows = CHECK_MESSAGES.filter((m) => !severity || m.severity === severity);
        return ok({ count: rows.length, messages: rows });
      }
      case "eplan_export_missing_translations": {
        const language = languageCode(args);
        if (!language) return failure("Say which language, e.g. de_DE.");
        const missing = translated.includes(language) ? [] : (UNTRANSLATED[language] ?? []);
        return ok({ language, count: missing.length, texts: missing });
      }
      case "eplan_translate_project": {
        const language = languageCode(args);
        if (!language) return failure("Say which language, e.g. de_DE.");
        if (!PROJECT.languages.includes(language)) {
          return failure(`${language} is not one of the project's languages.`, {
            project_languages: PROJECT.languages,
          });
        }
        if (!translated.includes(language)) translated.push(language);
        const done = (UNTRANSLATED[language] ?? []).length;
        return ok({ language, translated_texts: 40 - done, not_in_dictionary: done });
      }
      case "eplan_partsmanagement_export": {
        const record = (input ?? {}) as Record<string, unknown>;
        const wanted = Array.isArray(record["part_numbers"])
          ? (record["part_numbers"] as string[])
          : ["*"];
        const all = wanted.includes("*");
        const selected = new Map(
          db.parts
            .filter((p) => all || wanted.includes(p.record.partNumber))
            .map((p) => [p.record.partNumber, {}]),
        );
        writeFileSync(`${String(record["export_file"])}.xml`, updateDocument(db, selected));
        return ok({ exported: selected.size });
      }
      case "eplan_partsmanagement_import": {
        const record = (input ?? {}) as Record<string, unknown>;
        const incoming = parsePartsDocument(readFileSync(String(record["import_file"]), "utf8"));
        db = {
          root: db.root,
          parts: db.parts.map(
            (p) => incoming.parts.find((n) => n.record.partNumber === p.record.partNumber) ?? p,
          ),
        };
        return ok({ imported: incoming.parts.length });
      }
      case "eplan_pathmap_substitute":
        return ok({ substituted: "C:\\EPLAN\\Data\\Macros\\Samples" });
      default:
        return failure(`Unknown tool ${name}.`);
    }
  };

  return {
    connection: {
      listTools: async () =>
        definitions.map((tool) => {
          const info = facts.get(tool.name);
          return {
            ...tool,
            ...(info?.annotations
              ? { annotations: info.annotations as Record<string, unknown> }
              : {}),
            ...(info?.meta ? { _meta: info.meta as Record<string, unknown> } : {}),
          };
        }),
      callTool: async (name, args) => answer(name, args),
      close: async () => {},
    },
    state: { translated, parts: () => db },
  };
}

/** The fake docs server: `eplan2027_search` over a few sample pages. */
export function fakeDocs(): McpConnection {
  return {
    listTools: async () => [
      {
        name: "eplan2027_search",
        description:
          "Keyword/full-text search over the EPLAN 2027 documentation. Returns ranked hits with a snippet.",
        inputSchema: object(
          { query: text("Search query"), topK: { type: "number", minimum: 1, maximum: 20 } },
          ["query"],
        ),
      },
    ],
    callTool: async (_name, input) => {
      const words = strings(input)
        .join(" ")
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 2);
      const scored = DOC_PAGES.map((page) => ({
        page,
        score: words.filter((w) => `${page.title} ${page.text}`.toLowerCase().includes(w)).length,
      }))
        .filter((hit) => hit.score > 0)
        .toSorted((a, b) => b.score - a.score)
        .slice(0, 3);
      return {
        ok: true,
        text: JSON.stringify(
          scored.map(({ page }) => ({ path: page.path, title: page.title, snippet: page.text })),
        ),
      };
    },
    close: async () => {},
  };
}

/** The fake Data Portal, in the shape of its public API (see dataportal.ts). */
export const fakePortal: Fetch = async (url, init) => {
  if (url.endsWith("/partscheck")) {
    const data = String(init?.body)
      .split("\n")
      .map((search) => {
        const hit = PORTAL[search];
        return hit
          ? {
              type: "partscheckresult",
              attributes: {
                search,
                partid: hit.id,
                partnr: search,
                data_supplier: "DEMO",
                url: `https://dataportal.eplan.com/part-details/DEMO/${search}/id-${hit.id}`,
              },
            }
          : { type: "partscheckmissingresult", attributes: { search } };
      });
    return Response.json({ data });
  }
  const id = Number(url.split("/").at(-1));
  const entry = Object.entries(PORTAL).find(([, hit]) => hit.id === id);
  if (!entry) return new Response("", { status: 404 });
  const [partNumber, hit] = entry;
  return Response.json({
    data: {
      id: String(id),
      attributes: {
        part_number: partNumber,
        description: { en_US: hit.description },
        data_supplier: "DEMO",
        group_symbol_macro_path: hit.macro,
        lifecycle: { value: 0, name: "Active" },
      },
      relationships: {
        function_templates: { data: [{ type: "function_template", id: "1" }] },
        picture_file: { data: null },
      },
    },
  });
};
