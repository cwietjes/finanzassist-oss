/**
 * Umrechnung zwischen gespeicherten Datumswerten und <input type="date">.
 *
 * Problem vorher: `new Date(x).toISOString().split('T')[0]` rechnet in UTC.
 * Ein Beleg von „04.11. 00:30 Uhr“ deutscher Zeit ist in UTC noch der 03.11. –
 * das Feld zeigte dann einen Tag zu früh, und beim Speichern wanderte das Datum.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function pad(n: number): string {
    return String(n).padStart(2, '0');
}

/** Gespeicherter Wert → "JJJJ-MM-TT" im lokalen Kalender ('' wenn leer/ungültig). */
export function toDateInputValue(value: string | Date | null | undefined): string {
    if (!value) return '';
    if (typeof value === 'string' && DATE_ONLY.test(value)) return value;
    const d = value instanceof Date ? value : new Date(value);
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * "JJJJ-MM-TT" aus dem Eingabefeld → ISO-Zeitpunkt 12:00 UTC.
 * Mittag UTC liegt in jeder europäischen Zeitzone auf demselben Kalendertag,
 * so kippt das Datum weder beim Speichern noch beim Anzeigen.
 */
export function fromDateInputValue(value: string): string | undefined {
    if (!value || !DATE_ONLY.test(value)) return undefined;
    return `${value}T12:00:00.000Z`;
}

/** Heutiges Datum als "JJJJ-MM-TT" im lokalen Kalender. */
export function todayDateInputValue(): string {
    return toDateInputValue(new Date());
}
