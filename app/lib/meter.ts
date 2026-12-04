import type { MeterReading } from './document-model';

export type MeterKind = MeterReading['type'];

type WithMeter = { title?: string | null; meterReading?: Partial<MeterReading> | null };

/** Vereinheitlicht Einheiten: "m3", "M3", "qm3" usw. → "m³". */
export function normalizeMeterUnit(unit: string | null | undefined): string {
    const u = String(unit || '').trim();
    if (/^m\s*(3|³)$/i.test(u)) return 'm³';
    if (/^kwh$/i.test(u)) return 'kWh';
    return u;
}

/**
 * Welche Art Zählerstand ist das? Vorrang hat das Feld `type`
 * (Eingabemaske und KI setzen es); ältere Einträge ohne `type`
 * werden über Einheit und Titel eingeordnet.
 */
export function meterKind(doc: WithMeter): MeterKind | null {
    const mr = doc.meterReading;
    if (!mr) return null;
    if (mr.type === 'electricity' || mr.type === 'water' || mr.type === 'gas') return mr.type;

    const isGasTitle = String(doc.title || '').toLowerCase().includes('gas');
    const unit = normalizeMeterUnit(mr.unit);
    if (unit === 'kWh') return isGasTitle ? 'gas' : 'electricity';
    if (unit === 'm³') return isGasTitle ? 'gas' : 'water';
    return null;
}

/** "1.234,5 m³" – Wert mit deutscher Formatierung und vereinheitlichter Einheit. */
export function formatMeterValue(mr: Partial<MeterReading> | null | undefined, fallbackUnit: string): string {
    const value = Number(mr?.value) || 0;
    const unit = normalizeMeterUnit(mr?.unit) || fallbackUnit;
    return `${value.toLocaleString('de-DE')} ${unit}`;
}
