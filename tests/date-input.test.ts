import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toDateInputValue, fromDateInputValue } from '@/app/lib/date-input';

// Tests laufen in deutscher Zeit, dort trat der Fehler auf
const originalTz = process.env.TZ;
beforeAll(() => { process.env.TZ = 'Europe/Berlin'; });
afterAll(() => { process.env.TZ = originalTz; });

describe('Datumsfelder (K4)', () => {
    it('zeigt einen Beleg kurz nach Mitternacht am richtigen Tag', () => {
        // 04.11.2026 00:30 Uhr in Berlin = 03.11.2026 23:30 UTC
        expect(toDateInputValue('2026-11-03T23:30:00.000Z')).toBe('2026-11-04');
    });
    it('auch im Sommer (Sommerzeit, UTC+2)', () => {
        expect(toDateInputValue('2026-07-14T22:15:00.000Z')).toBe('2026-07-15');
    });
    it('reines Datum bleibt unverändert', () => {
        expect(toDateInputValue('2026-11-04')).toBe('2026-11-04');
    });
    it('leer oder ungültig → leeres Feld', () => {
        expect(toDateInputValue(undefined)).toBe('');
        expect(toDateInputValue('')).toBe('');
        expect(toDateInputValue('kein datum')).toBe('');
    });
    it('Speichern und erneutes Anzeigen ergibt denselben Tag', () => {
        const saved = fromDateInputValue('2026-11-04')!;
        expect(saved).toBe('2026-11-04T12:00:00.000Z');
        expect(toDateInputValue(saved)).toBe('2026-11-04');
        expect(new Date(saved).toLocaleDateString('de-DE')).toBe('4.11.2026');
    });
    it('leere Eingabe → undefined', () => {
        expect(fromDateInputValue('')).toBeUndefined();
        expect(fromDateInputValue('04.11.2026')).toBeUndefined();
    });
});
