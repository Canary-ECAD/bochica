import type { ChatMode } from "@bochica/shared";

// Which eplan-mcp tools the agent gets in each mode. Consult: none (docs and scripting help
// only). Tasks: everything except the experimental placement tools. Draw: the placement tools,
// the data edits that go with them, and what they need to read pages and catalogs. Local: a short
// fixed list a small model on the user's PC can choose from.

/** Experimental drawing: placing and wiring things on pages. Draw mode only. */
const placementTools = new Set([
  "eplan_live_create_page",
  "eplan_live_place_symbol",
  "eplan_live_place_connected",
  "eplan_live_place_connection_symbol",
  "eplan_live_place_corner",
  "eplan_live_place_tnode",
  "eplan_live_connect_pins",
  "eplan_live_connect_pins_routed",
  "eplan_live_remove_placement",
  "eplan_insert_device",
  "eplan_insert_symbol_reference",
  "eplan_start_ged_interaction",
  // eplan-mcp v1.3.0's live object model (eplan-mcp#82).
  "eplan_live_place_device",
  "eplan_live_place_terminal",
  "eplan_live_insert_macro",
  "eplan_live_place_panel_item",
  "eplan_live_place_plc_point",
  "eplan_live_place_cable_definition",
  "eplan_live_update_placement",
  "eplan_live_batch",
]);

/** Edits that drawing needs; Tasks keeps them too. */
const drawingEdits = new Set([
  "eplan_live_set_device_tag",
  "eplan_live_set_function_text",
  "eplan_live_set_connection_designations",
]);

/** What drawing needs to see: connection, pages, catalogs, checks. */
const drawingReads = new Set([
  "eplan_status",
  "eplan_connect",
  "eplan_ping",
  "eplan_get_current_project",
  "eplan_get_selected_pages",
  "eplan_get_system_messages",
  "eplan_edit_open_page",
  "eplan_redraw_ged",
  "eplan_preview_page",
  "eplan_list_layers",
  "eplan_live_symbol_catalog",
  "eplan_live_routing_catalog",
  "eplan_live_read_page",
  "eplan_live_verify_page",
  "eplan_live_read_connections",
  "eplan_live_query_pages",
  "eplan_live_query_functions",
  "eplan_live_read_check_messages",
  "eplan_live_find_placements",
  "eplan_live_render_page",
  "eplan_live_check_page",
  // Pins the project the drawing goes to, so the user can keep working in EPLAN meanwhile.
  "eplan_live_set_target_project",
  // A call blocked by an EPLAN dialog names it; reading it lets the agent show the user.
  "eplan_list_dialogs",
]);

/**
 * Local mode shows a small model at most this many tools in all: eplan-mcp's, the docs search
 * and the parts doctor's, the parts translator (S20) included.
 */
export const LOCAL_MODE_MAX_TOOLS = 20;

/** eplan-mcp's tools in Local mode: connection, parts, reading the project, translation. */
export const localTools: ReadonlySet<string> = new Set([
  "eplan_status",
  "eplan_connect",
  "eplan_get_current_project",
  "eplan_list_dialogs",
  "eplan_parts_db_count",
  "eplan_parts_db_query",
  "eplan_parts_db_get_part",
  "eplan_search_devices",
  "eplan_search_text",
  "eplan_get_project_property",
  "eplan_live_terminal_strips",
  "eplan_live_plc_io_list",
  "eplan_live_read_check_messages",
  "eplan_export_missing_translations",
  "eplan_translate_project",
]);

/**
 * The other MCP tools Local mode keeps, by server: only the P8 2027 docs search. The optional
 * docs servers are left out, so switching them on can't push the count past the cap.
 */
export const localMcpTools: Readonly<Record<string, readonly string[]>> = {
  "eplan-docs-2027": ["eplan2027_search"],
};

/** The parts doctor's tools (server `bochica`) in Local mode, the translator (S20) the 20th. */
export const localPartsTools: readonly string[] = [
  "parts_report",
  "parts_fix",
  "parts_lookup",
  "parts_translate",
];

/**
 * Tools no mode gets, each group with its reason. They are listed by the pinned server but don't
 * fit how Bochica ships and guards EPLAN.
 */
const notOffered = new Set([
  // The C# script host (eplan-mcp#83). On first use it downloads its host from a GitHub release
  // into the user's profile, outside the pinned runtime an update replaces; that release isn't
  // published yet; it needs EPLAN 2027 and the EPLAN API developer license; and its ad-hoc C#
  // would bypass the parts guard, which reads only eplan_execute_*_script. It comes back once the
  // host ships inside the runtime and the guard reads its scripts.
  "eplan_script_hello",
  "eplan_script_run",
  "eplan_script_status",
  "eplan_script_cancel",
  "eplan_script_list",
  "eplan_script_offline_stop",
  "eplan_script_host_install",
  // Clean-up halves of tools eplan-mcp keeps off unless EPLAN_MCP_ENABLE_TOOLS lists them
  // (scratch symbol libraries, the UI dismiss watch). Bochica never enables them, so there is
  // nothing to restore, purge or stop.
  "eplan_scratch_symbols_restore",
  "eplan_scratch_symbols_purge",
  "eplan_scratch_symbols_status",
  "eplan_assert_isolation",
  "eplan_ui_dismiss_watch_stop",
]);

export function eplanToolInMode(tool: string, mode: ChatMode): boolean {
  if (notOffered.has(tool)) return false;
  switch (mode) {
    case "consult":
      return false;
    case "tasks":
      return !placementTools.has(tool);
    case "draw":
      return placementTools.has(tool) || drawingEdits.has(tool) || drawingReads.has(tool);
    case "local":
      return localTools.has(tool);
  }
}

/** For the test that keeps these lists in sync with eplan-mcp. */
export const modeListedTools: ReadonlySet<string> = new Set([
  ...placementTools,
  ...drawingEdits,
  ...drawingReads,
  ...localTools,
  ...notOffered,
]);
