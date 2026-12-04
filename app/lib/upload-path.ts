import path from 'path';

/**
 * Schutz vor Pfad-Traversal bei Beleg-Dateien.
 *
 * In der Datenbank steht pro Beleg eine `fileUrl` wie `/uploads/123-abc.jpg`.
 * Bevor daraus ein Pfad auf der Festplatte wird (lesen, löschen, exportieren),
 * muss sie durch diese Funktionen – sonst könnte ein manipulierter Wert wie
 * `/uploads/../../prisma/dev.db` beliebige Dateien treffen.
 */

export const PLACEHOLDER_FILE_URL = '/placeholder-receipt.svg';

const UPLOAD_PREFIX = '/uploads/';
// Nur einfache Dateinamen: Buchstaben, Ziffern, Punkt, Unterstrich, Minus. Keine Unterordner.
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/;

function uploadDir(): string {
    return path.join(process.cwd(), 'public', 'uploads');
}

/** true, wenn die URL auf genau eine Datei direkt in /uploads zeigt. */
export function isSafeUploadUrl(fileUrl: unknown): fileUrl is string {
    if (typeof fileUrl !== 'string' || !fileUrl.startsWith(UPLOAD_PREFIX)) return false;
    const name = fileUrl.slice(UPLOAD_PREFIX.length);
    return SAFE_NAME.test(name) && !name.includes('..');
}

/** Absoluter Pfad der Upload-Datei oder null, wenn die URL nicht sicher ist. */
export function resolveUploadPath(fileUrl: unknown): string | null {
    if (!isSafeUploadUrl(fileUrl)) return null;
    const dir = uploadDir();
    const resolved = path.resolve(dir, fileUrl.slice(UPLOAD_PREFIX.length));
    // Doppelte Absicherung: Ergebnis muss direkt im Upload-Ordner liegen.
    if (path.dirname(resolved) !== path.resolve(dir)) return null;
    return resolved;
}

/**
 * Für Werte, die vom Client kommen und gespeichert werden sollen:
 * erlaubt nur sichere Upload-URLs oder den Platzhalter.
 * Gibt `undefined` zurück, wenn der Wert verworfen werden muss.
 */
export function sanitizeFileUrl(fileUrl: unknown): string | undefined {
    if (fileUrl === PLACEHOLDER_FILE_URL) return PLACEHOLDER_FILE_URL;
    if (isSafeUploadUrl(fileUrl)) return fileUrl;
    return undefined;
}

/**
 * Soll die Beleg-Datei beim Löschen des Eintrags auf der Festplatte bleiben?
 * Ja, sobald ein Garantiedatum hinterlegt ist: Die Kopie wird im Garantiefall gebraucht,
 * und ein versehentliches Löschen des Eintrags soll sie nicht mitnehmen.
 */
export function keepFileOnDelete(doc: { warrantyEndDate?: string | Date | null }): boolean {
    return Boolean(doc.warrantyEndDate);
}
