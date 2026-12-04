/**
 * Rohes JSON aus KI-Antworten (Ollama/Gemini). Die Struktur ist nicht garantiert –
 * jedes Feld wird beim Einlesen in document-processor/pdf-processor einzeln geprüft
 * und in typisierte Document/LineItem-Objekte überführt. Nur hier ist `any` erlaubt.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RawAiJson = Record<string, any>;
