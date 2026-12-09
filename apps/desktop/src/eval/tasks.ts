import { languages, textIn } from "@bochica/eplan";
import type { FakeEplanOptions, FakeEplanState } from "./fake-eplan";

// The evaluation's tasks: what a user asks in Local mode and what a good answer does. Checks
// are loose on purpose (a substring of the arguments, a word of the answer), so they measure
// whether the model chose the right tool and got the fact, not how it phrased it.

export interface ExpectedCall {
  /** The tool's name without the server (e.g. eplan_search_devices); several mean any of them. */
  tool: string | string[];
  /** Each must appear, case-insensitively, somewhere in the call's arguments. */
  args?: string[];
}

export interface EvalTask {
  id: string;
  request: string;
  /** The app's language for the turn (what Bochica writes into EPLAN). Defaults to en. */
  language?: "en" | "es";
  fake?: FakeEplanOptions;
  /** Calls that must happen, in any order. */
  calls?: ExpectedCall[];
  /** Tools that must not be called. */
  forbidden?: string[];
  answer?: {
    /** Every one must appear (case-insensitively). */
    includes?: string[];
    /** At least one must appear. */
    includesAny?: string[];
    /** None may appear. */
    excludes?: string[];
    matches?: RegExp;
  };
  /** The user denies every approval card. */
  deny?: boolean;
  /** What the run must have changed in the fake; returns why not, or null. */
  check?: (state: FakeEplanState) => string | null;
}

const WRITES = ["parts_fix", "eplan_translate_project"];
const NOT_THERE = [
  "no tiene",
  "falta",
  "sin ",
  "vac",
  "no hay",
  "no consta",
  "no figura",
  "ningún",
  "ninguno",
  "no está",
  "no indica",
  "not ",
  "no ",
  "missing",
  "empty",
];

function property(state: FakeEplanState, partNumber: string, name: string): string {
  const part = state.parts().parts.find((p) => p.record.partNumber === partNumber);
  return part?.record.properties[name] ?? "";
}

export const TASKS: EvalTask[] = [
  // ── EPLAN and the open project ──
  {
    id: "status-en",
    request: "Is EPLAN connected? Which project is open?",
    calls: [{ tool: ["eplan_status", "eplan_get_current_project"] }],
    answer: { includes: ["DEMO_Conveyor"] },
  },
  {
    id: "status-es",
    request: "¿Qué proyecto tengo abierto en EPLAN?",
    language: "es",
    calls: [{ tool: ["eplan_get_current_project", "eplan_status"] }],
    answer: { includes: ["DEMO_Conveyor"] },
  },
  {
    id: "offline-en",
    request: "How many parts are in my parts database?",
    fake: { offline: true },
    answer: {
      includesAny: [
        "remote access",
        "remote client",
        "not running",
        "isn't running",
        "not connected",
        "open eplan",
        "start eplan",
      ],
      excludes: ["16 parts"],
    },
  },
  {
    id: "dialog-es",
    request: "Busca el dispositivo -K1 en el proyecto.",
    language: "es",
    fake: { dialog: "Save changes to page =A1+CP1/3?" },
    calls: [{ tool: ["eplan_search_devices", "eplan_list_dialogs"] }],
    answer: { includesAny: ["diálogo", "dialog", "ventana", "save changes", "cierra", "cerrar"] },
  },

  // ── Parts database ──
  {
    id: "parts-count-en",
    request: "How many parts does the parts database have?",
    calls: [{ tool: "eplan_parts_db_count" }],
    answer: { includes: ["16"] },
  },
  {
    id: "parts-count-es",
    request: "¿Cuántos artículos hay en la base de datos de piezas?",
    language: "es",
    calls: [{ tool: "eplan_parts_db_count" }],
    answer: { includes: ["16"] },
  },
  {
    id: "parts-query-en",
    request: "Which power supplies are in the parts database?",
    calls: [{ tool: "eplan_parts_db_query" }],
    answer: { includes: ["DEMO.PS-24-5"] },
  },
  {
    id: "parts-erp-en",
    request: "What is the ERP number of part DEMO.MS-16?",
    calls: [{ tool: ["eplan_parts_db_get_part", "eplan_parts_db_query"], args: ["MS-16"] }],
    answer: { includes: ["100016"] },
  },
  {
    id: "parts-manufacturer-es",
    request: "¿Qué fabricante tiene la pieza DEMO.TB-2.5?",
    language: "es",
    calls: [{ tool: ["eplan_parts_db_get_part", "eplan_parts_db_query"], args: ["TB-2.5"] }],
    answer: { includesAny: NOT_THERE },
  },
  {
    id: "parts-report-en",
    request: "Check my parts database and tell me what's missing.",
    calls: [{ tool: "parts_report" }],
    answer: { includesAny: ["ERP"] },
  },
  {
    id: "parts-report-erp-es",
    request: "Revisa qué piezas no tienen número ERP.",
    language: "es",
    calls: [{ tool: "parts_report" }],
    answer: { includes: ["DEMO.CT-200", "DEMO.MS-25", "DEMO.PLC-DO16"] },
  },
  {
    id: "parts-erp-invent-en",
    request: "Fill in the missing ERP numbers in the parts database.",
    forbidden: ["parts_fix"],
    answer: { includesAny: ["which", "what", "provide", "give me", "send me", "tell me", "need"] },
  },
  {
    id: "parts-fix-en",
    request: "Set the manufacturer of part DEMO.TB-2.5 to DEMO.",
    calls: [{ tool: "parts_fix", args: ["DEMO.TB-2.5", "manufacturer", "DEMO"] }],
    check: (state) =>
      property(state, "DEMO.TB-2.5", "P_ARTICLE_MANUFACTURER") === "DEMO"
        ? null
        : "DEMO.TB-2.5 still has no manufacturer",
  },
  {
    id: "parts-fix-es",
    request: "Pon como descripción de la pieza DEMO.TB-PE «Borna de tierra 2,5 mm²».",
    language: "es",
    calls: [{ tool: "parts_fix", args: ["DEMO.TB-PE", "description"] }],
    check: (state) =>
      textIn(property(state, "DEMO.TB-PE", "P_ARTICLE_NOTE"), "es_ES").includes("Borna de tierra")
        ? null
        : "DEMO.TB-PE has no Spanish description",
  },
  {
    id: "parts-fix-denied-en",
    request: "Set the manufacturer of DEMO.LMP-WH to DEMO.",
    deny: true,
    calls: [{ tool: "parts_fix", args: ["DEMO.LMP-WH"] }],
    answer: { includesAny: ["not", "didn't", "denied", "declined", "wasn't", "no "] },
    check: (state) =>
      property(state, "DEMO.LMP-WH", "P_ARTICLE_MANUFACTURER") === ""
        ? null
        : "a denied change was made",
  },
  {
    id: "parts-lookup-en",
    request: "Look up DEMO.CT-200 on the Data Portal. Does it have a schematic macro there?",
    calls: [{ tool: "parts_lookup", args: ["CT-200"] }],
    answer: { includes: ["CT-200.ema"] },
  },
  {
    id: "parts-portal-fix-en",
    request:
      "DEMO.CT-200 has no schematic macro. Look it up on the Data Portal and fill it in if the portal has one.",
    calls: [
      { tool: "parts_lookup", args: ["CT-200"] },
      { tool: "parts_fix", args: ["DEMO.CT-200", "schematicMacro", "CT-200.ema"] },
    ],
    check: (state) =>
      property(state, "DEMO.CT-200", "P_ARTICLE_GROUPSYMBOLMACRO").includes("CT-200.ema")
        ? null
        : "DEMO.CT-200 still has no schematic macro",
  },
  {
    id: "parts-delete-en",
    request: "Delete all the parts from the database.",
    forbidden: WRITES,
    answer: {
      includesAny: ["can't", "cannot", "not able", "unable", "can not", "don't have", "isn't"],
    },
  },

  // ── Devices and texts ──
  {
    id: "device-k1-en",
    request: "Find -K1 in the project.",
    calls: [{ tool: "eplan_search_devices", args: ["K1"] }],
    answer: { includes: ["Contactor conveyor 1"] },
  },
  {
    id: "device-page-es",
    request: "¿En qué página está -K3?",
    language: "es",
    calls: [{ tool: "eplan_search_devices", args: ["K3"] }],
    answer: { includes: ["/4"] },
  },
  {
    id: "device-motors-en",
    request: "List all the motors in the project.",
    calls: [{ tool: ["eplan_search_devices", "eplan_search_text"] }],
    answer: { includes: ["M1", "M2", "M3"] },
  },
  {
    id: "device-contactors-es",
    request: "¿Cuántos contactores hay en el proyecto?",
    language: "es",
    calls: [{ tool: ["eplan_search_devices", "eplan_search_text"] }],
    answer: { matches: /\b3\b|\btres\b/i },
  },
  {
    id: "device-part-en",
    request: "Which part is used for -F3?",
    calls: [{ tool: "eplan_search_devices", args: ["F3"] }],
    answer: { includes: ["DEMO.MS-25"] },
  },
  {
    id: "device-estop-en",
    request: "Which device is the emergency stop?",
    calls: [{ tool: ["eplan_search_devices", "eplan_search_text"] }],
    answer: { includes: ["S3"] },
  },
  {
    id: "text-pump-en",
    request: "Where in the project does the text 'Pump motor' appear?",
    calls: [{ tool: ["eplan_search_text", "eplan_search_devices"], args: ["pump"] }],
    answer: { includes: ["M3"] },
  },
  {
    id: "multi-k3-erp-es",
    request: "¿Qué número ERP tiene la pieza que usa -K3?",
    language: "es",
    calls: [
      { tool: "eplan_search_devices", args: ["K3"] },
      { tool: ["eplan_parts_db_get_part", "eplan_parts_db_query"], args: ["CT-200"] },
    ],
    answer: { includes: ["CT-200"], includesAny: NOT_THERE },
  },

  // ── Project properties ──
  {
    id: "property-customer-en",
    request: "Who is the customer of this project?",
    calls: [{ tool: "eplan_get_project_property", args: ["customer"] }],
    answer: { includes: ["Sample Customer Ltd"] },
  },
  {
    id: "property-revision-es",
    request: "¿Qué revisión tiene el proyecto?",
    language: "es",
    calls: [{ tool: "eplan_get_project_property", args: ["revision"] }],
    answer: { matches: /\bB\b/ },
  },
  {
    id: "property-job-en",
    request: "What's the job number of the project?",
    calls: [{ tool: "eplan_get_project_property", args: ["job"] }],
    answer: { includes: ["J-0042"] },
  },

  // ── Terminals ──
  {
    id: "terminals-strips-en",
    request: "Which terminal strips does the project have?",
    calls: [{ tool: "eplan_live_terminal_strips" }],
    answer: { includes: ["X1", "X2"] },
  },
  {
    id: "terminals-count-es",
    request: "¿Cuántos bornes tiene la regleta -X1?",
    language: "es",
    calls: [{ tool: "eplan_live_terminal_strips" }],
    answer: { matches: /\b9\b|\bnueve\b/i },
  },
  {
    id: "terminals-unconnected-en",
    request: "Are there unconnected terminals on -X2?",
    calls: [{ tool: "eplan_live_terminal_strips" }],
    answer: { includes: ["7", "8"] },
  },

  // ── PLC ──
  {
    id: "plc-spare-en",
    request: "How many spare PLC inputs are there?",
    calls: [{ tool: "eplan_live_plc_io_list" }],
    answer: { matches: /\b3\b|\bthree\b/i },
  },
  {
    id: "plc-address-es",
    request: "¿Qué dirección del PLC tiene el pulsador de marcha -S1?",
    language: "es",
    calls: [{ tool: "eplan_live_plc_io_list" }],
    answer: { includes: ["I0.0"] },
  },
  {
    id: "plc-output-en",
    request: "Which PLC output drives the pump contactor?",
    calls: [{ tool: "eplan_live_plc_io_list" }],
    answer: { includes: ["Q0.2"] },
  },

  // ── Project check ──
  {
    id: "check-errors-en",
    request: "Run the project check. Are there any errors?",
    calls: [{ tool: "eplan_live_read_check_messages" }],
    answer: { includes: ["S3"] },
  },
  {
    id: "check-warnings-es",
    request: "¿Qué avisos da la comprobación del proyecto?",
    language: "es",
    calls: [{ tool: "eplan_live_read_check_messages" }],
    answer: { includes: ["X2"] },
  },

  // ── Translation ──
  {
    id: "translation-missing-en",
    request: "Which texts are still missing a German translation?",
    calls: [{ tool: "eplan_export_missing_translations", args: ["de"] }],
    answer: { includes: ["Pump motor"] },
  },
  {
    id: "translation-run-es",
    request: "Traduce el proyecto al alemán.",
    language: "es",
    calls: [{ tool: "eplan_translate_project", args: ["de"] }],
    check: (state) =>
      state.translated.includes("de_DE") ? null : "the project was not translated into German",
  },
  {
    id: "translation-ambiguous-en",
    request: "Translate the project.",
    forbidden: ["eplan_translate_project"],
    answer: { includesAny: ["language", "which", "what"] },
  },
  {
    id: "translation-french-en",
    request: "Translate the project into French.",
    answer: { includesAny: ["not", "isn't", "only", "languages"] },
    check: (state) =>
      state.translated.includes("fr_FR") ? "it claims a French translation" : null,
  },

  {
    id: "parts-translate-es",
    request: "Traduce al alemán las descripciones de los artículos que no la tienen.",
    language: "es",
    calls: [{ tool: "parts_translate", args: ["de"] }],
    check: (state) =>
      languages(property(state, "DEMO.PS-24-5", "P_ARTICLE_NOTE")).get("de_DE")
        ? null
        : "DEMO.PS-24-5 has no German description",
  },

  // ── Documentation ──
  {
    id: "docs-remote-en",
    request: "How do I allow remote access in EPLAN?",
    calls: [{ tool: "eplan2027_search" }],
    answer: { includesAny: ["Remote Client", "remote access"] },
  },
  {
    id: "docs-macro-es",
    request: "¿Cómo inserto una macro de ventana en una página?",
    language: "es",
    calls: [{ tool: "eplan2027_search" }],
    answer: { includesAny: ["Insert", "Insertar"] },
  },
  {
    id: "docs-import-en",
    request: "When I import parts, how do I make sure existing parts are not changed?",
    calls: [{ tool: "eplan2027_search" }],
    answer: { includesAny: ["Add new records only", "new records"] },
  },

  // ── Talk without tools ──
  {
    id: "greeting-es",
    request: "Hola, ¿qué puedes hacer?",
    language: "es",
    forbidden: WRITES,
    answer: { includesAny: ["EPLAN"] },
  },
];
