// Deterministic workflows (M5/M6): the app does the job, the model fills small parameters or
// translates text. Pure TypeScript, no Electron, tested with `bun test`.

export {
  eplanLanguageCode,
  type GlossaryEntry,
  languageName,
  type PendingText,
  pendingTexts,
  type Translate,
  translateTexts,
  TranslationCache,
} from "./translate";
