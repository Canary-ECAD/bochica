// The made-up EPLAN the evaluation runs against: one sample project and a parts database of
// DEMO parts. Everything here is invented (this is a public repository); the numbers are chosen
// so that tasks have exact answers to check.

export interface FakeDevice {
  tag: string;
  functionText: string;
  /** Part number, when the device has a part. */
  part?: string;
  page: string;
}

export interface FakeTerminal {
  strip: string;
  terminal: string;
  /** What is wired on each side. */
  from: string;
  to: string;
  connected: boolean;
}

export interface FakeIo {
  address: string;
  device: string;
  text: string;
  card: string;
}

export interface FakeMessage {
  id: string;
  severity: "error" | "warning" | "info";
  text: string;
  object: string;
}

export interface FakePart {
  partNumber: string;
  erp?: string;
  manufacturer?: string;
  /** Description per EPLAN language code. */
  description?: Record<string, string>;
  macro?: string;
  picture?: string;
  productGroup: string;
  discontinued?: boolean;
  functionTemplates: number;
}

export interface FakeDocPage {
  path: string;
  title: string;
  text: string;
}

export const PROJECT = {
  name: "DEMO_Conveyor",
  file: "C:\\EPLAN\\Projects\\Samples\\DEMO_Conveyor.elk",
  eplanVersion: "2026",
  properties: {
    "Project name": "DEMO_Conveyor",
    "Project description": "Sample conveyor line with two belts and a pump (made-up data)",
    Customer: "Sample Customer Ltd",
    "Job number": "J-0042",
    Revision: "B",
    Creator: "Bochica evaluation",
    "Project language": "en_US",
  } as Record<string, string>,
  /** The project's translation languages. */
  languages: ["en_US", "es_ES", "de_DE"],
};

export const PAGES = [
  { page: "=A1+CP1/1", description: "Cover sheet" },
  { page: "=A1+CP1/2", description: "Power supply and main switch" },
  { page: "=A1+CP1/3", description: "Conveyor motors" },
  { page: "=A1+CP1/4", description: "Pump motor" },
  { page: "=A1+CP1/5", description: "24 V DC supply" },
  { page: "=A1+CP1/6", description: "PLC CPU" },
  { page: "=A1+CP1/7", description: "PLC digital inputs" },
  { page: "=A1+CP1/8", description: "PLC digital outputs" },
  { page: "=A1+CP1/9", description: "Terminal diagram -X1" },
];

export const DEVICES: FakeDevice[] = [
  { tag: "-Q1", functionText: "Main switch", part: "DEMO.MB-SW-63", page: "=A1+CP1/2" },
  {
    tag: "-F1",
    functionText: "Motor protection conveyor 1",
    part: "DEMO.MS-16",
    page: "=A1+CP1/3",
  },
  {
    tag: "-F2",
    functionText: "Motor protection conveyor 2",
    part: "DEMO.MS-16",
    page: "=A1+CP1/3",
  },
  { tag: "-F3", functionText: "Motor protection pump", part: "DEMO.MS-25", page: "=A1+CP1/4" },
  {
    tag: "-F10",
    functionText: "Circuit breaker 24 V supply",
    part: "DEMO.CB-C10",
    page: "=A1+CP1/5",
  },
  { tag: "-K1", functionText: "Contactor conveyor 1", part: "DEMO.CT-100", page: "=A1+CP1/3" },
  { tag: "-K2", functionText: "Contactor conveyor 2", part: "DEMO.CT-100", page: "=A1+CP1/3" },
  { tag: "-K3", functionText: "Contactor pump", part: "DEMO.CT-200", page: "=A1+CP1/4" },
  { tag: "-M1", functionText: "Conveyor motor 1", page: "=A1+CP1/3" },
  { tag: "-M2", functionText: "Conveyor motor 2", page: "=A1+CP1/3" },
  { tag: "-M3", functionText: "Pump motor", page: "=A1+CP1/4" },
  { tag: "-T1", functionText: "Power supply 24 V DC", part: "DEMO.PS-24-5", page: "=A1+CP1/5" },
  { tag: "-A1", functionText: "PLC CPU", part: "DEMO.PLC-CPU1", page: "=A1+CP1/6" },
  { tag: "-A2", functionText: "PLC digital inputs", part: "DEMO.PLC-DI16", page: "=A1+CP1/7" },
  { tag: "-A3", functionText: "PLC digital outputs", part: "DEMO.PLC-DO16", page: "=A1+CP1/8" },
  { tag: "-S1", functionText: "Start conveyor", part: "DEMO.PB-GN", page: "=A1+CP1/7" },
  { tag: "-S2", functionText: "Stop conveyor", part: "DEMO.PB-RD", page: "=A1+CP1/7" },
  { tag: "-S3", functionText: "Emergency stop", page: "=A1+CP1/7" },
  { tag: "-H1", functionText: "Conveyor running lamp", part: "DEMO.LMP-WH", page: "=A1+CP1/8" },
];

const power = (n: number, phase: string, motor: string): FakeTerminal => ({
  strip: "-X1",
  terminal: String(n),
  from: `${motor === "-M3" ? "-K3" : motor === "-M1" ? "-K1" : "-K2"}:${phase}`,
  to: `${motor}:${phase.replace("T", "U")}`,
  connected: true,
});

export const TERMINALS: FakeTerminal[] = [
  power(1, "T1", "-M1"),
  power(2, "T2", "-M1"),
  power(3, "T3", "-M1"),
  power(4, "T1", "-M2"),
  power(5, "T2", "-M2"),
  power(6, "T3", "-M2"),
  power(7, "T1", "-M3"),
  power(8, "T2", "-M3"),
  power(9, "T3", "-M3"),
  { strip: "-X2", terminal: "1", from: "-T1:+", to: "-S1:13", connected: true },
  { strip: "-X2", terminal: "2", from: "-T1:+", to: "-S2:11", connected: true },
  { strip: "-X2", terminal: "3", from: "-T1:+", to: "-S3:11", connected: true },
  { strip: "-X2", terminal: "4", from: "-A3:Q0.3", to: "-H1:X1", connected: true },
  { strip: "-X2", terminal: "5", from: "-T1:-", to: "-H1:X2", connected: true },
  { strip: "-X2", terminal: "6", from: "-T1:-", to: "", connected: true },
  { strip: "-X2", terminal: "7", from: "", to: "", connected: false },
  { strip: "-X2", terminal: "8", from: "", to: "", connected: false },
];

export const PLC_IO: FakeIo[] = [
  { address: "%I0.0", device: "-S1", text: "Start conveyor", card: "-A2" },
  { address: "%I0.1", device: "-S2", text: "Stop conveyor", card: "-A2" },
  { address: "%I0.2", device: "-S3", text: "Emergency stop", card: "-A2" },
  { address: "%I0.3", device: "-F1", text: "Motor protection conveyor 1 tripped", card: "-A2" },
  { address: "%I0.4", device: "-F2", text: "Motor protection conveyor 2 tripped", card: "-A2" },
  { address: "%I0.5", device: "", text: "Spare", card: "-A2" },
  { address: "%I0.6", device: "", text: "Spare", card: "-A2" },
  { address: "%I0.7", device: "", text: "Spare", card: "-A2" },
  { address: "%Q0.0", device: "-K1", text: "Contactor conveyor 1", card: "-A3" },
  { address: "%Q0.1", device: "-K2", text: "Contactor conveyor 2", card: "-A3" },
  { address: "%Q0.2", device: "-K3", text: "Contactor pump", card: "-A3" },
  { address: "%Q0.3", device: "-H1", text: "Conveyor running lamp", card: "-A3" },
];

export const CHECK_MESSAGES: FakeMessage[] = [
  {
    id: "004005",
    severity: "error",
    text: "The device has no main function.",
    object: "-S3",
  },
  {
    id: "007003",
    severity: "warning",
    text: "The terminal is not connected.",
    object: "-X2:7",
  },
  {
    id: "007003",
    severity: "warning",
    text: "The terminal is not connected.",
    object: "-X2:8",
  },
  {
    id: "022001",
    severity: "info",
    text: "No part is assigned to the device.",
    object: "-M3",
  },
];

/** Texts of the project with no translation yet, by target language. */
export const UNTRANSLATED: Record<string, string[]> = {
  es_ES: ["Conveyor running lamp", "Emergency stop"],
  de_DE: [
    "Conveyor motor 1",
    "Conveyor motor 2",
    "Pump motor",
    "Emergency stop",
    "Conveyor running lamp",
  ],
};

const both = (en: string, es: string) => ({ en_US: en, es_ES: es });

/**
 * The parts database: 16 parts. Missing on purpose: an ERP number on DEMO.CT-200, DEMO.MS-25 and
 * DEMO.PLC-DO16 (DEMO.CT-300 is discontinued, so it needs none), the manufacturer on DEMO.TB-2.5
 * and DEMO.LMP-WH, the description on DEMO.TB-PE and DEMO.LMP-WH, the schematic macro on
 * DEMO.CT-200, the picture on DEMO.PB-RD.
 */
export const PARTS: FakePart[] = [
  {
    partNumber: "DEMO.CT-100",
    erp: "100001",
    manufacturer: "DEMO",
    description: both("Contactor 3 kW, 1 NO, coil 24 V DC", "Contactor 3 kW, 1 NA, bobina 24 V CC"),
    macro: "$(MD_MACROS)\\Demo\\CT-100.ema",
    picture: "$(MD_IMG)\\Demo\\CT-100.jpg",
    productGroup: "2",
    functionTemplates: 2,
  },
  {
    partNumber: "DEMO.CT-200",
    manufacturer: "DEMO",
    description: both("Contactor 7.5 kW, coil 24 V DC", "Contactor 7,5 kW, bobina 24 V CC"),
    picture: "$(MD_IMG)\\Demo\\CT-200.jpg",
    productGroup: "2",
    functionTemplates: 1,
  },
  {
    partNumber: "DEMO.CT-300",
    manufacturer: "DEMO",
    description: both("Old contactor", "Contactor antiguo"),
    macro: "$(MD_MACROS)\\Demo\\CT-300.ema",
    picture: "$(MD_IMG)\\Demo\\CT-300.jpg",
    productGroup: "2",
    discontinued: true,
    functionTemplates: 1,
  },
  {
    partNumber: "DEMO.MS-16",
    erp: "100016",
    manufacturer: "DEMO",
    description: both("Motor protection switch 10–16 A", "Guardamotor 10–16 A"),
    macro: "$(MD_MACROS)\\Demo\\MS-16.ema",
    picture: "$(MD_IMG)\\Demo\\MS-16.jpg",
    productGroup: "3",
    functionTemplates: 2,
  },
  {
    partNumber: "DEMO.MS-25",
    manufacturer: "DEMO",
    description: both("Motor protection switch 20–25 A", "Guardamotor 20–25 A"),
    macro: "$(MD_MACROS)\\Demo\\MS-25.ema",
    picture: "$(MD_IMG)\\Demo\\MS-25.jpg",
    productGroup: "3",
    functionTemplates: 2,
  },
  {
    partNumber: "DEMO.PS-24-5",
    erp: "100245",
    manufacturer: "DEMO",
    description: both("Power supply 24 V DC, 5 A", "Fuente de alimentación 24 V CC, 5 A"),
    macro: "$(MD_MACROS)\\Demo\\PS-24-5.ema",
    picture: "$(MD_IMG)\\Demo\\PS-24-5.jpg",
    productGroup: "11",
    functionTemplates: 1,
  },
  {
    partNumber: "DEMO.PLC-CPU1",
    erp: "100301",
    manufacturer: "DEMO",
    description: both("PLC CPU, 24 V DC", "CPU de PLC, 24 V CC"),
    macro: "$(MD_MACROS)\\Demo\\PLC-CPU1.ema",
    picture: "$(MD_IMG)\\Demo\\PLC-CPU1.jpg",
    productGroup: "21",
    functionTemplates: 1,
  },
  {
    partNumber: "DEMO.PLC-DI16",
    erp: "100302",
    manufacturer: "DEMO",
    description: both("PLC digital input card, 16 DI", "Tarjeta de entradas digitales, 16 ED"),
    macro: "$(MD_MACROS)\\Demo\\PLC-DI16.ema",
    picture: "$(MD_IMG)\\Demo\\PLC-DI16.jpg",
    productGroup: "21",
    functionTemplates: 16,
  },
  {
    partNumber: "DEMO.PLC-DO16",
    manufacturer: "DEMO",
    description: both("PLC digital output card, 16 DO", "Tarjeta de salidas digitales, 16 SD"),
    macro: "$(MD_MACROS)\\Demo\\PLC-DO16.ema",
    picture: "$(MD_IMG)\\Demo\\PLC-DO16.jpg",
    productGroup: "21",
    functionTemplates: 16,
  },
  {
    partNumber: "DEMO.TB-2.5",
    erp: "200025",
    description: both("Terminal 2.5 mm², grey", "Borna 2,5 mm², gris"),
    picture: "$(MD_IMG)\\Demo\\TB-2.5.jpg",
    productGroup: "7",
    functionTemplates: 1,
  },
  {
    partNumber: "DEMO.TB-PE",
    erp: "200026",
    manufacturer: "DEMO",
    picture: "$(MD_IMG)\\Demo\\TB-PE.jpg",
    productGroup: "7",
    functionTemplates: 1,
  },
  {
    partNumber: "DEMO.PB-GN",
    erp: "300001",
    manufacturer: "DEMO",
    description: both("Push button, green, 1 NO", "Pulsador verde, 1 NA"),
    macro: "$(MD_MACROS)\\Demo\\PB-GN.ema",
    picture: "$(MD_IMG)\\Demo\\PB-GN.jpg",
    productGroup: "14",
    functionTemplates: 1,
  },
  {
    partNumber: "DEMO.PB-RD",
    erp: "300002",
    manufacturer: "DEMO",
    description: both("Push button, red, 1 NC", "Pulsador rojo, 1 NC"),
    macro: "$(MD_MACROS)\\Demo\\PB-RD.ema",
    productGroup: "14",
    functionTemplates: 1,
  },
  {
    partNumber: "DEMO.LMP-WH",
    erp: "300010",
    picture: "$(MD_IMG)\\Demo\\LMP-WH.jpg",
    productGroup: "14",
    functionTemplates: 1,
  },
  {
    partNumber: "DEMO.MB-SW-63",
    erp: "100063",
    manufacturer: "DEMO",
    description: both("Main switch 63 A, 3 poles", "Interruptor general 63 A, 3 polos"),
    macro: "$(MD_MACROS)\\Demo\\MB-SW-63.ema",
    picture: "$(MD_IMG)\\Demo\\MB-SW-63.jpg",
    productGroup: "3",
    functionTemplates: 1,
  },
  {
    partNumber: "DEMO.CB-C10",
    erp: "100110",
    manufacturer: "DEMO",
    description: both("Circuit breaker C10, 1 pole", "Interruptor automático C10, 1 polo"),
    macro: "$(MD_MACROS)\\Demo\\CB-C10.ema",
    picture: "$(MD_IMG)\\Demo\\CB-C10.jpg",
    productGroup: "3",
    functionTemplates: 1,
  },
];

/** The made-up Data Portal: what it has for some DEMO parts. */
export const PORTAL: Record<string, { id: number; macro: string; description: string }> = {
  "DEMO.CT-200": { id: 501, macro: "Demo\\CT-200.ema", description: "Contactor 7.5 kW" },
  "DEMO.MS-25": { id: 502, macro: "Demo\\MS-25.ema", description: "Motor protection switch" },
};

/** Sample documentation pages for the fake docs search; written for the evaluation. */
export const DOC_PAGES: FakeDocPage[] = [
  {
    path: "user-guide/remote-access.md",
    title: "Allowing remote access",
    text: "Other programs can control EPLAN only when remote access is on: File > Settings > Workstation > Interfaces > Remote access, then tick 'Allow remote access via Remote Client'. Restart EPLAN afterwards.",
  },
  {
    path: "user-guide/insert-macro.md",
    title: "Inserting a window macro",
    text: "To insert a macro on a page, use Insert > Window macro / symbol macro, pick the .ema file and place it. Macros are stored in the macros folder, $(MD_MACROS).",
  },
  {
    path: "user-guide/translate-project.md",
    title: "Translating a project",
    text: "Utilities > Translation > Translate project fills in the project languages from the dictionary. Texts that are not in the dictionary can be exported with Utilities > Translation > Export missing words, translated and imported back.",
  },
  {
    path: "user-guide/terminal-strips.md",
    title: "Terminal strips",
    text: "The terminal strip navigator (Project data > Terminal strips > Navigator) lists every strip and terminal. Terminal diagrams are generated with Utilities > Reports > Generate.",
  },
  {
    path: "user-guide/parts-import.md",
    title: "Importing parts",
    text: "In parts management, Extras > Import reads an XML or EDZ file. 'Update existing records' changes only the parts already in the database; 'Add new records only' never changes existing ones.",
  },
  {
    path: "user-guide/check-run.md",
    title: "Check runs and message management",
    text: "Project data > Messages > Check project runs the checks of the selected scheme. Message management lists every error, warning and note, with the object it is about.",
  },
  {
    path: "user-guide/plc-overview.md",
    title: "PLC overview",
    text: "The PLC navigator lists the PLC connection points with their addresses. Addresses can be assigned with Project data > PLC > Address / assignment list.",
  },
  {
    path: "user-guide/project-properties.md",
    title: "Project properties",
    text: "Project > Properties shows the project properties, such as the project description, the customer and the job number. They fill the title block.",
  },
];
